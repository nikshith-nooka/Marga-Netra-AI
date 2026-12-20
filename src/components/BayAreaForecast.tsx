import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as maplibregl from 'maplibre-gl';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';
import 'maplibre-gl/dist/maplibre-gl.css';
import { loadStyle } from '../services/mapStyle';
import { clockAt, forecastAt, GnnModel, loadGnn } from '../services/graphModel';
import GNN from '../../ml/reports/pems_bay_metrics.json';
import { SiteHeader } from './SitePages';
import { ErrorText, SourceBadge } from './ui';

maplibregl.setWorkerUrl(workerUrl);

const BANDS = [
  { min: 55, label: '55 mph or more', color: '#2E7D32' },
  { min: 35, label: '35 to 55 mph', color: '#A88A00' },
  { min: 0, label: 'under 35 mph', color: '#B42318' },
];
const colorOf = (mph: number) => BANDS.find((b) => mph >= b.min)!.color;
const sensorBounds = (m: GnnModel): [[number, number], [number, number]] => {
  const lng = m.file.sensors.map((s) => s.lng), lat = m.file.sensors.map((s) => s.lat);
  return [[Math.min(...lng), Math.min(...lat)], [Math.max(...lng), Math.max(...lat)]];
};
const f1 = (v: number | null) => (v == null ? 'no reading' : v.toFixed(1));

export const BayAreaForecast: React.FC = () => {
  const [model, setModel] = useState<GnnModel | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [mapError, setMapError] = useState(false);
  const [t, setT] = useState(11 + 8 * 12); // 08:00
  const [h, setH] = useState(1); // index into horizons: 30 min
  const [sensor, setSensor] = useState(0);
  const mapBox = useRef<HTMLDivElement>(null);
  const map = useRef<maplibregl.Map | null>(null);

  useEffect(() => {
    loadGnn().then(setModel, (e) => setError(String(e.message || e)));
  }, []);

  const result = useMemo(() => (model ? forecastAt(model, t) : null), [model, t]);
  const tMax = model ? model.file.day.steps - 1 - Math.max(...model.file.horizons_min) / 5 : t;
  const horizons = model?.file.horizons_min ?? [15, 30, 60];

  const geo = useMemo(() => {
    if (!model || !result) return null;
    return {
      type: 'FeatureCollection' as const,
      features: model.file.sensors.map((s, i) => ({
        type: 'Feature' as const,
        id: i,
        properties: { i, color: colorOf(result.prediction[i][h]) },
        geometry: { type: 'Point' as const, coordinates: [s.lng, s.lat] },
      })),
    };
  }, [model, result, h]);

  // Map: drawn once the model is in, then only its colours change.
  useEffect(() => {
    if (!geo || map.current || !mapBox.current) return;
    const dark = document.documentElement.classList.contains('dark');
    let cancelled = false;
    loadStyle(dark ? 'dark' : 'roadmap')
      .then((style) => {
        if (cancelled || !mapBox.current) return;
        const m = new maplibregl.Map({ container: mapBox.current, style: style as any, bounds: sensorBounds(model!), fitBoundsOptions: { padding: 24 }, attributionControl: { compact: true } });
        m.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right');
        m.on('load', () => {
          m.addSource('sensors', { type: 'geojson', data: geo as any });
          m.addLayer({ id: 'sensors', type: 'circle', source: 'sensors', paint: {
            'circle-radius': ['interpolate', ['linear'], ['zoom'], 9, 3.5, 13, 7],
            'circle-color': ['get', 'color'], 'circle-stroke-color': '#fff', 'circle-stroke-width': 1,
          } });
          m.on('click', 'sensors', (e) => e.features?.[0] && setSensor(Number(e.features[0].properties!.i)));
          m.on('mouseenter', 'sensors', () => (m.getCanvas().style.cursor = 'pointer'));
          m.on('mouseleave', 'sensors', () => (m.getCanvas().style.cursor = ''));
        });
        map.current = m;
      })
      .catch(() => setMapError(true));
    return () => { cancelled = true; };
  }, [geo]);

  useEffect(() => {
    const src = map.current?.getSource('sensors') as maplibregl.GeoJSONSource | undefined;
    if (src && geo) src.setData(geo as any);
  }, [geo]);
  useEffect(() => () => { map.current?.remove(); map.current = null; }, []);

  // How the three methods did on this day, at this time and horizon, over all sensors with a reading.
  const today = useMemo(() => {
    if (!result) return null;
    const errs = { model: 0, last: 0, usual: 0, n: 0 };
    result.actual.forEach((a, i) => {
      const y = a[h];
      if (y == null) return;
      errs.model += Math.abs(result.prediction[i][h] - y);
      errs.last += Math.abs(result.lastValue[i] - y);
      errs.usual += Math.abs(result.historicalAverage[i][h] - y);
      errs.n++;
    });
    return errs.n ? { model: errs.model / errs.n, last: errs.last / errs.n, usual: errs.usual / errs.n, n: errs.n } : null;
  }, [result, h]);

  const s = model?.file.sensors[sensor];
  const clock = model ? clockAt(model.file.day.start, t) : null;
  const test = GNN.test;
  const hk = (['15min', '30min', '60min'] as const)[h];

  return (
    <div className="min-h-screen select-text bg-slate-50 text-slate-900">
      <SiteHeader />
      <main className="mx-auto max-w-6xl px-4 py-6">
        <h1 className="text-2xl font-bold tracking-tight">Bay Area sensor forecast</h1>
        <div className="mt-2 flex flex-wrap gap-2">
          <SourceBadge kind="trained" detail="graph neural network, PEMS-BAY" />
          <SourceBadge kind="recorded" detail="replays 14 June 2017" />
        </div>
        <p className="mt-3 max-w-3xl text-[15px] text-slate-700">
          A small graph neural network forecasts the speed at {GNN.dataset.sensors} freeway sensors 15, 30 and 60 minutes ahead, from the last hour of
          readings at each sensor and its 8 nearest neighbours. It runs in your browser. It replays a recorded day from the test part of the data,
          which it never trained on, so you can compare each forecast with what really happened. It is not live.
        </p>

        {error && <ErrorText className="mt-4" title="The forecast could not start">{error} Check your connection and reload the page.</ErrorText>}
        {!model && !error && <p role="status" className="mt-6 text-slate-600">Loading the model and the recorded day…</p>}

        {model && result && clock && (
          <>
            <div className="mt-5 flex flex-wrap items-end gap-x-6 gap-y-3">
              <label className="flex min-w-[260px] flex-1 flex-col text-sm font-semibold text-slate-700">
                <span>Forecast made at <span className="font-mono">{clock.label}</span></span>
                <input type="range" min={model.file.window - 1} max={tMax} value={t} onChange={(e) => setT(Number(e.target.value))} className="mt-1 accent-blue-600" />
              </label>
              <div role="radiogroup" aria-label="How far ahead" className="flex gap-1">
                {horizons.map((m, i) => (
                  <button key={m} type="button" role="radio" aria-checked={h === i} onClick={() => setH(i)}
                    className={`rounded-md border px-3 py-1.5 text-sm font-semibold ${h === i ? 'border-blue-600 bg-blue-600 text-white' : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100'}`}>
                    {m} min
                  </button>
                ))}
              </div>
            </div>

            <div className="mt-4 grid gap-4 lg:grid-cols-[1fr_340px]">
              <section aria-label="Map of sensors" className="relative min-h-[360px] overflow-hidden rounded-lg border border-slate-200 bg-white lg:min-h-[480px]">
                <div className="absolute inset-0"><div ref={mapBox} className="h-full w-full" /></div>
                {mapError && <ErrorText className="absolute inset-x-3 top-3 rounded-md bg-white p-3">The map did not load. The forecasts on the right still work.</ErrorText>}
                <div className="absolute bottom-2 left-2 rounded-md bg-white/95 p-2 text-xs text-slate-800 shadow">
                  <p className="font-semibold">Forecast speed in {horizons[h]} min</p>
                  {BANDS.map((b) => (
                    <p key={b.label} className="flex items-center gap-1.5"><span className="inline-block h-2.5 w-2.5 rounded-full" style={{ background: b.color }} />{b.label}</p>
                  ))}
                </div>
              </section>

              <div className="space-y-4">
                <section className="rounded-lg border border-slate-200 bg-white p-4">
                  <label className="block text-sm font-semibold text-slate-700" htmlFor="sensor-pick">Sensor (or click one on the map)</label>
                  <select id="sensor-pick" value={sensor} onChange={(e) => setSensor(Number(e.target.value))}
                    className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2 py-1.5 text-sm text-slate-900">
                    {model.file.sensors.map((x, i) => <option key={x.id} value={i}>{x.id} · {x.fwy} · {x.name}</option>)}
                  </select>
                  {s && (
                    <table className="mt-3 w-full text-sm">
                      <thead><tr className="text-left text-slate-600"><th className="font-medium">mph</th>{horizons.map((m) => <th key={m} className="font-medium">{m} min</th>)}</tr></thead>
                      <tbody className="font-mono">
                        <tr><td className="font-sans font-semibold text-slate-900">Forecast</td>{result.prediction[sensor].map((v, i) => <td key={i} className="font-semibold text-slate-900">{v.toFixed(1)}</td>)}</tr>
                        <tr><td className="font-sans text-slate-700">Last reading</td>{horizons.map((m) => <td key={m}>{result.lastValue[sensor].toFixed(1)}</td>)}</tr>
                        <tr><td className="font-sans text-slate-700">Usual for the time</td>{result.historicalAverage[sensor].map((v, i) => <td key={i}>{v.toFixed(1)}</td>)}</tr>
                        <tr><td className="font-sans text-slate-700">What happened</td>{result.actual[sensor].map((v, i) => <td key={i}>{f1(v)}</td>)}</tr>
                      </tbody>
                    </table>
                  )}
                </section>

                {today && (
                  <section className="rounded-lg border border-slate-200 bg-white p-4 text-sm">
                    <h2 className="font-semibold text-slate-900">At this moment, {horizons[h]} min ahead</h2>
                    <p className="text-slate-600">Average miss over {today.n} sensors, this day only (mph):</p>
                    <dl className="mt-2 grid grid-cols-3 gap-2 text-center">
                      <div><dt className="text-xs text-slate-600">Model</dt><dd className="font-mono text-lg text-slate-900">{today.model.toFixed(2)}</dd></div>
                      <div><dt className="text-xs text-slate-600">Last reading</dt><dd className="font-mono text-lg text-slate-900">{today.last.toFixed(2)}</dd></div>
                      <div><dt className="text-xs text-slate-600">Usual</dt><dd className="font-mono text-lg text-slate-900">{today.usual.toFixed(2)}</dd></div>
                    </dl>
                  </section>
                )}

                <section className="rounded-lg border border-slate-200 bg-white p-4 text-sm">
                  <h2 className="font-semibold text-slate-900">Whole test part ({GNN.dataset.split.test[0].slice(0, 10)} to {GNN.dataset.split.test[1].slice(0, 10)})</h2>
                  <p className="text-slate-600">Average error, {horizons[h]} min ahead (mph):</p>
                  <ul className="mt-1 space-y-0.5">
                    <li className="flex justify-between"><span>Graph neural network</span><span className="font-mono font-semibold">{test.graph_network[hk].mae_mph.toFixed(2)}</span></li>
                    <li className="flex justify-between"><span>Same model, no graph</span><span className="font-mono">{test.no_graph[hk].mae_mph.toFixed(2)}</span></li>
                    <li className="flex justify-between"><span>Last reading stays</span><span className="font-mono">{test.last_value[hk].mae_mph.toFixed(2)}</span></li>
                    <li className="flex justify-between"><span>Usual for the time</span><span className="font-mono">{test.historical_average[hk].mae_mph.toFixed(2)}</span></li>
                  </ul>
                </section>
              </div>
            </div>
            <p className="mt-4 text-xs text-slate-600">
              Data: PEMS-BAY (Caltrans PeMS, prepared by Li et al., 2018), Zenodo record 4264005, CC BY 4.0. Map © OpenStreetMap contributors, OpenFreeMap.
            </p>
          </>
        )}
      </main>
    </div>
  );
};
