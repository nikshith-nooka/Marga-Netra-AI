// The Bay Area sensor forecast: a small graph neural network trained on PEMS-BAY by ml/train_gnn.py.
// The browser loads its weights from public/models/pems-bay-gnn.json and runs it here, sensor by sensor,
// on one recorded test day (14 June 2017) that the file also carries. Nothing is live.

export interface GnnSensor { id: string; lat: number; lng: number; fwy: string; name: string }

export interface GnnFile {
  mean: number;
  std: number;
  window: number;
  horizons_min: number[];
  sensors: GnnSensor[];
  edges: [number, number, number][];
  weights: Record<string, number[] | number[][]>;
  day: { date: string; start: string; steps: number; speeds: number[][]; historical_average: number[][] };
  reference: { t: string; prediction_mph: number[][] };
}

export interface GnnModel {
  file: GnnFile;
  /** Speeds with missing readings (0) filled by the last reading, mph; rows = time steps of the day file. */
  filled: Float64Array[];
}

export interface StepForecast {
  /** [sensor][horizon] mph */
  prediction: number[][];
  lastValue: number[];
  /** Recorded speed at each horizon, or null where the sensor had no reading. */
  actual: (number | null)[][];
  historicalAverage: number[][];
}

const relu = (x: number) => (x > 0 ? x : 0);

/** y = W x + b for every row of `rows` (W is [out][in], as PyTorch stores it). */
function linear(rows: Float64Array[], w: number[][], b?: number[]): Float64Array[] {
  return rows.map((x) => {
    const y = new Float64Array(w.length);
    for (let o = 0; o < w.length; o++) {
      const wo = w[o];
      let s = b ? b[o] : 0;
      for (let i = 0; i < wo.length; i++) s += wo[i] * x[i];
      y[o] = s;
    }
    return y;
  });
}

function mix(h: Float64Array[], edges: GnnFile['edges']): Float64Array[] {
  const out = h.map((r) => new Float64Array(r.length));
  for (const [r, c, w] of edges) {
    const src = h[c], dst = out[r];
    for (let k = 0; k < src.length; k++) dst[k] += w * src[k];
  }
  return out;
}

export function prepare(file: GnnFile): GnnModel {
  const n = file.sensors.length;
  const filled: Float64Array[] = [];
  const firstSeen = new Float64Array(n);
  for (let t = 0; t < file.day.steps; t++) {
    const row = new Float64Array(n);
    for (let s = 0; s < n; s++) {
      const v = file.day.speeds[t][s] / 10;
      row[s] = v > 0 ? v : t > 0 ? filled[t - 1][s] : 0;
      if (!firstSeen[s] && v > 0) firstSeen[s] = v;
    }
    filled.push(row);
  }
  // A sensor with no reading at the very start takes its first reading (the training script fills backwards too).
  for (let s = 0; s < n; s++) for (let t = 0; t < file.day.steps && filled[t][s] === 0; t++) filled[t][s] = firstSeen[s];
  return { file, filled };
}

/** Minute of the day and weekend flag of time step t ("YYYY-MM-DD HH:MM:SS" start, 5-minute steps, local time). */
export function clockAt(start: string, t: number) {
  const [d, hms] = start.split(' ');
  const [y, mo, da] = d.split('-').map(Number);
  const [hh, mm] = hms.split(':').map(Number);
  const total = hh * 60 + mm + 5 * t;
  const day = new Date(Date.UTC(y, mo - 1, da + Math.floor(total / 1440)));
  const minute = ((total % 1440) + 1440) % 1440;
  const dow = day.getUTCDay();
  const label = `${day.toISOString().slice(0, 10)} ${String(Math.floor(minute / 60)).padStart(2, '0')}:${String(minute % 60).padStart(2, '0')}`;
  return { minute, weekend: dow === 0 || dow === 6 ? 1 : 0, label };
}

/** Forecast every sensor from the hour of readings ending at time step t (t >= window - 1). */
export function forecastAt(model: GnnModel, t: number): StepForecast {
  const { file, filled } = model;
  const W = file.weights as Record<string, any>;
  const { mean, std, window } = file;
  const steps = file.horizons_min.map((m) => m / 5);
  if (t < window - 1 || t + Math.max(...steps) >= file.day.steps) throw new RangeError(`time step ${t} is outside the day`);
  const { minute, weekend } = clockAt(file.day.start, t);
  const sin = Math.sin((2 * Math.PI * minute) / 1440), cos = Math.cos((2 * Math.PI * minute) / 1440);

  const x = file.sensors.map((_, s) => {
    const row = new Float64Array(window + 3);
    for (let k = 0; k < window; k++) row[k] = (filled[t - window + 1 + k][s] - mean) / std;
    row[window] = sin; row[window + 1] = cos; row[window + 2] = weekend;
    return row;
  });
  const h0 = linear(x, W['inp.weight'], W['inp.bias']).map((r) => r.map(relu));
  const add = (a: Float64Array[], b: Float64Array[]) => a.map((r, i) => r.map((v, k) => relu(v + b[i][k])));
  const h1 = add(linear(mix(h0, file.edges), W['g1.weight'], W['g1.bias']), linear(h0, W['s1.weight']));
  const h2 = add(linear(mix(h1, file.edges), W['g2.weight'], W['g2.bias']), linear(h1, W['s2.weight']));
  const delta = linear(h2, W['out.weight'], W['out.bias']);

  const last = file.sensors.map((_, s) => filled[t][s]);
  return {
    prediction: delta.map((d, s) => Array.from(d, (v) => last[s] + v * std)),
    lastValue: last,
    actual: file.sensors.map((_, s) => steps.map((h) => (file.day.speeds[t + h][s] > 0 ? file.day.speeds[t + h][s] / 10 : null))),
    historicalAverage: file.sensors.map((_, s) => steps.map((h) => file.day.historical_average[t + h][s] / 10)),
  };
}

let loading: Promise<GnnModel> | null = null;

/** Fetch and prepare the model file once (about 1 MB, compressed in transit). */
export function loadGnn(): Promise<GnnModel> {
  loading ??= fetch('/models/pems-bay-gnn.json')
    .then((r) => {
      if (!r.ok) throw new Error(`The model file did not load (HTTP ${r.status}).`);
      return r.json() as Promise<GnnFile>;
    })
    .then(prepare)
    .catch((e) => {
      loading = null;
      throw e;
    });
  return loading;
}
