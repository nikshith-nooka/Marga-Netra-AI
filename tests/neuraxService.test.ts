import { describe, expect, it } from 'vitest';
import { neuraxEngine } from '../src/services/neuraxService';

describe('Neura-X engine', () => {
  it('forecast keeps its shape and uses the tested model', () => {
    const f = neuraxEngine.getSegmentForecast('R0435');
    expect(f.horizons.map((h) => h.horizon_min)).toEqual([15, 30, 45, 60]);
    for (const h of f.horizons) {
      expect(h.speed_lower_kmh).toBeLessThanOrEqual(h.predicted_speed_kmh);
      expect(h.speed_upper_kmh).toBeGreaterThanOrEqual(h.predicted_speed_kmh);
      expect(['deteriorating', 'improving', 'stable']).toContain(h.trend);
    }
    expect(Object.keys(f.model_info).sort()).toEqual(['architecture', 'congestion_mae', 'feature_count', 'flow_mae', 'speed_mae']);
    expect(f.model_info.speed_mae).toBeGreaterThan(0);
  });

  it('try-it panel returns the same fields as before', () => {
    const r = neuraxEngine.runPretrainedInference({
      current_speed_kmh: 24, free_flow_speed_kmh: 60, flow_vph: 1850, capacity_vph: 2200,
      queue_length_veh: 14, occupancy_pct: 68, hour_of_day: 8, rain_intensity: 0.2
    });
    expect(Object.keys(r).sort()).toEqual([
      'incident_probability_pct', 'is_incident_predicted', 'predicted_15m_speed_kmh', 'predicted_30m_speed_kmh',
      'predicted_60m_speed_kmh', 'predicted_congestion_index', 'predicted_state', 'recommended_action'
    ]);
    expect(r.incident_probability_pct).toBeGreaterThanOrEqual(0);
    expect(r.incident_probability_pct).toBeLessThanOrEqual(100);
  });

  it('benchmarks are the measured numbers, in the old shape', () => {
    const b = neuraxEngine.getPretrainedBenchmarks();
    expect(b.forecasting.horizons).toHaveLength(4);
    expect(b.training_records).toBeGreaterThan(100000);
    expect(b.incident_detection.feature_importance.length).toBe(5);
    expect(b.spillback_wave.shockwave_speed_kmh).toBe(12);
  });

  it('regime switch changes the forecast clock without errors', () => {
    for (const r of ['PEAK_AM', 'MIDDAY', 'PEAK_PM', 'LATE_NIGHT'] as const) {
      neuraxEngine.setRegime(r);
      expect(neuraxEngine.getSegmentForecast('R0001').horizons).toHaveLength(4);
    }
    neuraxEngine.setRegime('PEAK_AM');
  });

  it('a green wave to an unknown junction is an error, not a made-up route', () => {
    expect(neuraxEngine.dispatchGreenWave('N001', 'N085').corridor_segments.length).toBeGreaterThan(0);
    expect(() => neuraxEngine.dispatchGreenWave('N999', 'N085')).toThrow(/No route/);
  });
});
