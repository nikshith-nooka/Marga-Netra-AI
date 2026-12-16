import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { addFeedback, exportAll, listFeedback, listReports, reportsNear, saveReport } from '../src/services/localStore';
import type { TrafficIncident } from '../src/types';

const make = (id: string, lat: number, lng: number, at: string): TrafficIncident => ({
  id, type: 'hazard', title: id, description: '', locationName: '', lat, lng, severity: 'minor',
  reportedAt: at, reportedBy: 'You', upvotes: 1, verified: false
});

describe('local store', () => {
  it('saves reports and returns them newest first', async () => {
    await saveReport(make('a', 17.38, 78.48, '2026-12-15T10:00:00Z'));
    await saveReport(make('b', 40.75, -73.98, '2026-12-15T11:00:00Z'));
    const all = await listReports();
    expect(all.map((r) => r.id)).toEqual(['b', 'a']);
  });

  it('stores feedback with a timestamp', async () => {
    await addFeedback({ kind: 'forecast', target: 'R0435', value: 'too_fast' });
    const f = await listFeedback();
    expect(f.at(-1)?.value).toBe('too_fast');
    expect(f.at(-1)?.at).toMatch(/^\d{4}-/);
  });

  it('exports everything as JSON', async () => {
    const out = JSON.parse(await exportAll());
    expect(out.reports.length).toBeGreaterThanOrEqual(2);
    expect(out.feedback.length).toBeGreaterThanOrEqual(1);
  });

  it('filters reports by distance', () => {
    const rs = [make('x', 17.385, 78.4867, ''), make('y', 17.6, 78.4867, '')];
    expect(reportsNear(rs, 17.39, 78.49, 5).map((r) => r.id)).toEqual(['x']);
  });
});
