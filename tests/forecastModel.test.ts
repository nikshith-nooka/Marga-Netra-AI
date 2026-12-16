import { describe, expect, it } from 'vitest';
import {
  FORECAST,
  HORIZONS,
  conditionFromRatio,
  forecastRatio,
  localClock,
  offsetFromLongitude,
  slowdownAlert,
  typicalRatio
} from '../src/services/forecastModel';

describe('forecast model file', () => {
  it('has a profile for every 15-minute slot and all four horizons', () => {
    expect(FORECAST.profile.weekday).toHaveLength(96);
    expect(FORECAST.profile.weekend).toHaveLength(96);
    for (const h of HORIZONS) expect(FORECAST.horizons[String(h)]).toBeDefined();
  });

  it('matches the answers the Python training script computed', () => {
    const checks = (FORECAST as any).checks as any[];
    expect(checks.length).toBeGreaterThan(0);
    for (const c of checks) {
      for (const h of HORIZONS) {
        const got = forecastRatio({ ratio: c.ratio, dayOfWeek: c.dayOfWeek, minuteOfDay: c.minuteOfDay, rainMm: c.rainMm }, h);
        expect(got.ratio).toBeCloseTo(c.expected[String(h)], 5);
      }
    }
  });

  it('keeps forecasts and ranges inside sane bounds', () => {
    for (const ratio of [0, 0.2, 0.7, 1.4, 5]) {
      for (const h of HORIZONS) {
        const f = forecastRatio({ ratio, dayOfWeek: 2, minuteOfDay: 600 }, h);
        expect(f.ratio).toBeGreaterThanOrEqual(0.03);
        expect(f.ratio).toBeLessThanOrEqual(1.5);
        expect(f.lower).toBeLessThanOrEqual(f.ratio);
        expect(f.upper).toBeGreaterThanOrEqual(f.ratio);
        expect(f.coverage).toBeGreaterThan(0.5);
        expect(f.coverage).toBeLessThanOrEqual(1);
      }
    }
  });

  it('a slower road now stays slower in 15 minutes', () => {
    const slow = forecastRatio({ ratio: 0.3, dayOfWeek: 2, minuteOfDay: 600 }, 15).ratio;
    const fast = forecastRatio({ ratio: 0.95, dayOfWeek: 2, minuteOfDay: 600 }, 15).ratio;
    expect(slow).toBeLessThan(fast);
  });

  it('wraps the typical profile around midnight and weekends', () => {
    expect(typicalRatio(1, 1440 + 30)).toBe(typicalRatio(1, 30));
    expect(typicalRatio(0, 600)).toBe(typicalRatio(6, 600));
    expect(() => forecastRatio({ ratio: 0.8, dayOfWeek: 6, minuteOfDay: 1435 }, 60)).not.toThrow();
  });

  it('gives a probability between 0 and 1 for the slowdown alert', () => {
    for (const ratio of [0.05, 0.5, 1]) {
      const a = slowdownAlert({ ratio, dayOfWeek: 1, minuteOfDay: 8 * 60 });
      expect(a.probability).toBeGreaterThanOrEqual(0);
      expect(a.probability).toBeLessThanOrEqual(1);
      expect(a.alert).toBe(a.probability >= FORECAST.alert.threshold);
    }
  });
});

describe('helpers', () => {
  it('maps ratios to plain conditions', () => {
    expect(conditionFromRatio(0.9)).toBe('flowing');
    expect(conditionFromRatio(0.6)).toBe('moderate');
    expect(conditionFromRatio(0.35)).toBe('heavy');
    expect(conditionFromRatio(0.1)).toBe('gridlock');
  });

  it('computes a local clock from a UTC offset', () => {
    const c = localClock(new Date('2026-12-14T23:30:00Z'), 5.5 * 3600); // Monday 23:30 UTC = Tuesday 05:00 IST
    expect(c.dayOfWeek).toBe(2);
    expect(c.minuteOfDay).toBe(5 * 60);
    expect(c.label).toBe('Tuesday 05:00');
  });

  it('estimates an offset from longitude', () => {
    expect(offsetFromLongitude(78.5)).toBe(5 * 3600);
    expect(offsetFromLongitude(-74)).toBe(-5 * 3600);
  });
});
