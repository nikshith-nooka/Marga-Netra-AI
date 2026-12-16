// Road speed forecaster and slowdown alert, fitted on real NYC DOT speeds (see ml/train.py).
// Everything runs in the browser from the small committed file src/data/forecastModel.json.

import model from '../data/forecastModel.json';

export type Horizon = 15 | 30 | 45 | 60;
export const HORIZONS: Horizon[] = [15, 30, 45, 60];

type HorizonModel = {
  intercept: number;
  weights: { ratio: number; p_now: number; p_fut: number; rain_mm: number };
  q10: number;
  q90: number;
  val_mae_kmh: number;
  val_rmse_kmh: number;
  test_mae_kmh: number;
  test_rmse_kmh: number;
  train_mae_kmh: number;
  test_mae_kmh_persistence: number;
  test_interval_coverage: number;
  test_mae_ratio: number;
};

type AlertScores = { precision: number; recall: number; f1: number; pr_auc: number; base_rate: number; accuracy: number };

export const FORECAST = model as unknown as {
  horizons: Record<string, HorizonModel>;
  profile: { weekday: number[]; weekend: number[] };
  data: { rows: number; links: number; split_rows: Record<string, number>; train: string; val: string; test: string; step_min: number };
  alert: {
    intercept: number;
    weights: number[];
    threshold: number;
    test: AlertScores;
    val_f1: number;
    importance: { feature: string; importance_pct: number }[];
    original_rule_test: AlertScores;
    positives: Record<string, number>;
    rows: Record<string, number>;
    label: string;
    app_test: AlertScores; // scored the way the app calls it (no reading from 15 minutes ago)
    app_onset_test: AlertScores; // same, only roads that were not slow yet
    onset_test: AlertScores; // only roads that were not slow yet
    slow_now_rule_test: AlertScores; // baseline: slow now means slow later
  };
  rain_effect: { light: { factor: number; readings: number }; heavy: { factor: number; readings: number } };
};

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** Typical speed ratio (speed / usual free-flow speed) for a local weekday and minute of day. */
export function typicalRatio(dayOfWeek: number, minuteOfDay: number): number {
  const m = ((Math.round(minuteOfDay) % 1440) + 1440) % 1440;
  const table = dayOfWeek === 0 || dayOfWeek === 6 ? FORECAST.profile.weekend : FORECAST.profile.weekday;
  return table[Math.floor(m / 15)];
}

export interface ForecastInput {
  ratio: number; // current speed / free-flow speed
  dayOfWeek: number; // 0 = Sunday
  minuteOfDay: number; // local time
  rainMm?: number; // rain in the last hour
}

export interface HorizonForecast {
  horizon: Horizon;
  ratio: number;
  lower: number; // 10th percentile
  upper: number; // 90th percentile
  coverage: number; // share of test cases that fell inside lower..upper
}

/** Forecast the speed ratio at +15/30/45/60 minutes. */
export function forecastRatio(input: ForecastInput, horizon: Horizon): HorizonForecast {
  const h = FORECAST.horizons[String(horizon)];
  const pNow = typicalRatio(input.dayOfWeek, input.minuteOfDay);
  // Crossing midnight changes the day.
  const fm = input.minuteOfDay + horizon;
  const fDay = fm >= 1440 ? (input.dayOfWeek + 1) % 7 : input.dayOfWeek;
  const pFut = typicalRatio(fDay, fm);
  const w = h.weights;
  const r = clamp(
    h.intercept + w.ratio * input.ratio + w.p_now * pNow + w.p_fut * pFut + w.rain_mm * (input.rainMm || 0),
    0.03,
    1.5
  );
  return {
    horizon,
    ratio: r,
    lower: clamp(r + h.q10, 0.02, 1.5),
    upper: clamp(r + h.q90, 0.02, 1.5),
    coverage: h.test_interval_coverage
  };
}

export interface AlertInput {
  ratio: number;
  dayOfWeek: number;
  minuteOfDay: number;
  change15?: number; // ratio now minus ratio 15 minutes ago (0 if unknown)
}

/** Chance (0..1) that the road is below half its free-flow speed 30 minutes from now, and the yes/no call. */
export function slowdownAlert(input: AlertInput): { probability: number; alert: boolean } {
  const a = FORECAST.alert;
  const hour = input.minuteOfDay / 60;
  const x = [
    input.ratio,
    typicalRatio(input.dayOfWeek, input.minuteOfDay) - input.ratio,
    input.change15 || 0,
    Math.sin((2 * Math.PI * Math.floor(hour)) / 24),
    Math.cos((2 * Math.PI * Math.floor(hour)) / 24)
  ];
  const z = a.intercept + a.weights.reduce((s, wi, i) => s + wi * x[i], 0);
  const p = 1 / (1 + Math.exp(-z));
  return { probability: p, alert: p >= a.threshold };
}

/** Plain condition words used across the app. */
export function conditionFromRatio(r: number): 'flowing' | 'moderate' | 'heavy' | 'gridlock' {
  if (r >= 0.8) return 'flowing';
  if (r >= 0.5) return 'moderate';
  if (r >= 0.3) return 'heavy';
  return 'gridlock';
}

/** Local weekday and minute of day at a UTC offset (seconds). */
export function localClock(now: Date, utcOffsetSeconds: number): { dayOfWeek: number; minuteOfDay: number; label: string } {
  const t = new Date(now.getTime() + utcOffsetSeconds * 1000);
  const dayOfWeek = t.getUTCDay();
  const minuteOfDay = t.getUTCHours() * 60 + t.getUTCMinutes();
  const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const hh = String(t.getUTCHours()).padStart(2, '0');
  const mm = String(t.getUTCMinutes()).padStart(2, '0');
  return { dayOfWeek, minuteOfDay, label: `${days[dayOfWeek]} ${hh}:${mm}` };
}

/** Rough UTC offset from longitude when no time zone lookup is available. */
export const offsetFromLongitude = (lng: number) => Math.round(lng / 15) * 3600;
