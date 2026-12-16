import { describe, expect, it, vi } from 'vitest';
import { fetchRoads, describeWeather, overpassQuery, parseMaxspeed, parseOverpass } from '../src/services/placeData';

describe('place data', () => {
  it('reads OSM speed limits', () => {
    expect(parseMaxspeed('50')).toBe(50);
    expect(parseMaxspeed('30 mph')).toBe(48);
    expect(parseMaxspeed('50;70')).toBe(50);
    expect(parseMaxspeed('IN:urban')).toBeNull();
    expect(parseMaxspeed(undefined)).toBeNull();
  });

  it('describes weather codes in plain words', () => {
    expect(describeWeather(0)).toBe('clear sky');
    expect(describeWeather(63)).toBe('rain');
    expect(describeWeather(95)).toBe('thunderstorm');
  });

  it('builds an Overpass query with radius and classes', () => {
    const q = overpassQuery(17.385, 78.4867, 4000, 'motorway|trunk');
    expect(q).toContain('around:4000,17.38500,78.48670');
    expect(q).toContain('^(motorway|trunk)$');
    expect(q).toContain('out count;');
  });

  it('sorts roads nearest first, merges duplicates and counts cameras', () => {
    const data = {
      elements: [
        { type: 'way', tags: { name: 'Far Road', highway: 'primary' }, center: { lat: 17.39, lon: 78.4867 } },
        { type: 'way', tags: { name: 'Near Street', highway: 'residential', maxspeed: '30' }, center: { lat: 17.3851, lon: 78.4867 } },
        { type: 'way', tags: { name: 'Far Road', highway: 'primary', maxspeed: '60' }, center: { lat: 17.3855, lon: 78.4867 } },
        { type: 'count', tags: { nodes: '4', total: '4' } }
      ]
    };
    const r = parseOverpass(data, 17.385, 78.4867);
    expect(r.cameras).toBe(4);
    expect(r.roads.map((x) => x.name)).toEqual(['Near Street', 'Far Road']);
    expect(r.roads[1].maxspeedKmh).toBe(60);
    expect(r.roads[0].distanceM).toBeLessThan(20);
  });

  it('copes with an empty answer', () => {
    expect(parseOverpass({}, 0, 0)).toEqual({ roads: [], cameras: 0 });
  });
});

describe('road lookup', () => {
  it('tries the second public server when the first is full', async () => {
    const urls: string[] = [];
    vi.stubGlobal('fetch', async (u: string) => {
      urls.push(String(u));
      return urls.length === 1 ? new Response('busy', { status: 502 }) : Response.json({ elements: [] });
    });
    const r = await fetchRoads(51.5, -0.12);
    vi.unstubAllGlobals();
    expect(urls).toHaveLength(2);
    expect(r.roads).toEqual([]);
  });
});
