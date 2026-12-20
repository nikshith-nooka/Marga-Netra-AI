import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { clockAt, forecastAt, prepare, type GnnFile } from '../src/services/graphModel';

// The browser runs the same network the training script exported: its prediction for the reference moment must
// match the one PyTorch wrote into the file.
const file: GnnFile = JSON.parse(readFileSync(new URL('../public/models/pems-bay-gnn.json', import.meta.url), 'utf8'));
const model = prepare(file);

describe('graph network in the browser', () => {
  it('matches the PyTorch prediction at the reference moment', () => {
    const t = Array.from({ length: file.day.steps }, (_, i) => i).find((i) => clockAt(file.day.start, i).label === file.reference.t.slice(0, 16))!;
    expect(t).toBeGreaterThan(0);
    const got = forecastAt(model, t).prediction;
    let worst = 0;
    got.forEach((row, s) => row.forEach((v, h) => (worst = Math.max(worst, Math.abs(v - file.reference.prediction_mph[s][h])))));
    expect(worst).toBeLessThan(0.01);
  });
  it('covers every sensor and horizon, and refuses moments outside the day', () => {
    const r = forecastAt(model, file.window - 1);
    expect(r.prediction).toHaveLength(file.sensors.length);
    expect(r.prediction[0]).toHaveLength(file.horizons_min.length);
    expect(() => forecastAt(model, 0)).toThrow(RangeError);
  });
  it('reads the clock of the replayed day', () => {
    expect(clockAt('2017-06-13 23:05:00', 11).label).toBe('2017-06-14 00:00');
    expect(clockAt('2017-06-13 23:05:00', 11).weekend).toBe(0);
  });
});
