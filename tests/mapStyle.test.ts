import { describe, expect, it } from 'vitest';
import { NIGHT, SATELLITE_TILES, toHybrid, toNightRadar } from '../src/services/mapStyle';

const base = {
  version: 8,
  sources: { openmaptiles: { type: 'vector', url: 'https://tiles.openfreemap.org/planet' } },
  layers: [
    { id: 'background', type: 'background', paint: { 'background-color': '#000' } },
    { id: 'water', type: 'fill', paint: { 'fill-color': '#111' } },
    { id: 'highway_motorway_inner', type: 'line', paint: { 'line-color': '#222', 'line-width': 2 } },
    { id: 'highway_major_casing', type: 'line', paint: { 'line-color': '#333' } },
    { id: 'place_city', type: 'symbol', paint: { 'text-color': '#444' } },
    { id: 'building', type: 'fill', paint: { 'fill-color': '#555' } }
  ]
};

describe('night radar style', () => {
  it('recolours land, water, roads and labels to the original palette', () => {
    const s = toNightRadar(base);
    const byId = Object.fromEntries(s.layers.map((l) => [l.id, l.paint as any]));
    expect(byId.background['background-color']).toBe(NIGHT.land);
    expect(byId.water['fill-color']).toBe(NIGHT.water);
    expect(byId.highway_motorway_inner['line-color']).toBe(NIGHT.highway);
    expect(byId.highway_motorway_inner['line-width']).toBe(2);
    expect(byId.highway_major_casing['line-color']).toBe(NIGHT.roadCasing);
    expect(byId.place_city['text-color']).toBe(NIGHT.labelStrong);
  });

  it('does not change the input', () => {
    toNightRadar(base);
    expect((base.layers[0].paint as any)['background-color']).toBe('#000');
  });
});

describe('hybrid style', () => {
  it('puts satellite under road lines and labels only', () => {
    const s = toHybrid(base);
    expect(s.layers[0].id).toBe('satellite');
    expect((s.sources as any).satellite.tiles[0]).toBe(SATELLITE_TILES);
    expect((s.sources as any).satellite.attribution).toMatch(/CC BY 4\.0/);
    const ids = s.layers.map((l) => l.id);
    expect(ids).toContain('place_city');
    expect(ids).toContain('highway_motorway_inner');
    expect(ids).not.toContain('water');
    expect(ids).not.toContain('building');
  });
});
