import { describe, expect, it } from 'vitest';
import { bandFor, isInNyc, isStale, parseLinkPoints, parseSpeeds, toGeoJson } from '../src/services/liveSpeeds';

const row = (id: string, mph: string, asOf: string) => ({
  link_id: id,
  link_name: `Road ${id}`,
  speed: mph,
  data_as_of: asOf,
  link_points: '40.73744,-73.85188 40.737015,-73.85373 40.73673,-73.8554 40.7'
});

describe('NYC live speeds', () => {
  it('parses link points and drops a truncated last pair', () => {
    const pts = parseLinkPoints('40.73744,-73.85188 40.737015,-73.85373 40.7');
    expect(pts).toEqual([
      [-73.85188, 40.73744],
      [-73.85373, 40.737015]
    ]);
  });

  it('drops a last pair cut in the middle of a number', () => {
    expect(parseLinkPoints('40.73744,-73.85188 40.737015,-73.85373 40.73673,-73.8')).toHaveLength(2);
  });

  it('keeps the newest reading per link and converts mph to km/h', () => {
    const d = parseSpeeds([
      row('1', '30', '2026-12-11T13:13:17.000'),
      row('1', '5', '2026-12-11T13:08:00.000'),
      row('2', '8', '2026-12-11T13:10:00.000')
    ]);
    expect(d.links).toHaveLength(2);
    expect(d.links[0].speedKmh).toBe(48);
    expect(d.links[0].band).toBe('fast');
    expect(d.links[1].band).toBe('stop');
    expect(d.asOf).toBe('2026-12-11T13:13:17.000');
  });

  it('treats 0 as no reading and uses the last real one', () => {
    const d = parseSpeeds([row('1', '0', '2026-12-11T13:13:17.000'), row('1', '20', '2026-12-11T13:08:00.000')]);
    expect(d.links.map((l) => l.speedKmh)).toEqual([32]);
  });

  it('skips bad rows', () => {
    const d = parseSpeeds([{ link_id: '3', speed: 'x', link_points: '' }, null, {}]);
    expect(d.links).toHaveLength(0);
    expect(d.asOf).toBeNull();
  });

  it('bands speeds and knows the NYC box', () => {
    expect(bandFor(60)).toBe('fast');
    expect(bandFor(30)).toBe('slow');
    expect(bandFor(10)).toBe('stop');
    expect(isInNyc(40.758, -73.985)).toBe(true);
    expect(isInNyc(17.38, 78.48)).toBe(false);
  });

  it('builds GeoJSON lines', () => {
    const g = toGeoJson(parseSpeeds([row('9', '20', '2026-12-11T13:00:00')]));
    expect(g.features[0].geometry.type).toBe('LineString');
    expect(g.features[0].properties.band).toBe('slow');
  });
});

describe('age of the newest reading', () => {
  it('compares New York wall-clock times', () => {
    const now = new Date('2026-12-16T19:42:00Z'); // 14:42 in New York
    expect(isStale('2026-12-16T14:20:00.000', now)).toBe(false);
    expect(isStale('2026-12-16T13:20:00.000', now)).toBe(true);
    expect(isStale('2026-12-11T13:13:17.000', now)).toBe(true);
    expect(isStale(null, now)).toBe(false);
  });
});
