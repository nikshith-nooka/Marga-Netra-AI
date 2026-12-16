// Keyless base maps for the Live Radar.
// Vector tiles: OpenFreeMap (free, no key, no usage limits) with OpenStreetMap data.
// Satellite: EOX Sentinel-2 cloudless 2016 (CC BY 4.0), labels from OpenFreeMap on top.

export type MapLook = 'dark' | 'roadmap' | 'hybrid';

export const OFM_STYLE = {
  dark: 'https://tiles.openfreemap.org/styles/dark',
  roadmap: 'https://tiles.openfreemap.org/styles/liberty'
} as const;

export const SATELLITE_TILES =
  'https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless_3857/default/g/{z}/{y}/{x}.jpg';

export const SATELLITE_ATTRIBUTION =
  '<a href="https://s2maps.eu" target="_blank" rel="noopener">Sentinel-2 cloudless 2016</a> by EOX IT Services GmbH (contains modified Copernicus Sentinel data 2016, CC BY 4.0)';

type Layer = { id: string; type: string; paint?: Record<string, unknown>; layout?: Record<string, unknown>; [k: string]: unknown };
type Style = { layers: Layer[]; sources: Record<string, any>; [k: string]: unknown };

// The original Google "Night Radar" palette, applied to the OpenFreeMap dark style.
export const NIGHT = {
  land: '#0f172a',
  park: '#132035',
  water: '#060913',
  road: '#1e293b',
  roadCasing: '#0a0f1d',
  highway: '#334155',
  highwayCasing: '#020617',
  label: '#94a3b8',
  labelStrong: '#cbd5e1',
  highwayLabel: '#e2e8f0',
  waterLabel: '#38bdf8',
  transit: '#172235'
};

function colorFor(id: string): Record<string, string> | null {
  if (id === 'background') return { 'background-color': NIGHT.land };
  if (id === 'water' || id === 'waterway') return { [id === 'water' ? 'fill-color' : 'line-color']: NIGHT.water };
  if (id === 'landuse_park' || id === 'landcover_wood') return { 'fill-color': NIGHT.park };
  if (id === 'landuse_residential' || id === 'building' || id.startsWith('landcover_')) return { 'fill-color': NIGHT.land };
  if (id === 'water_name') return { 'text-color': NIGHT.waterLabel, 'text-halo-color': NIGHT.land };
  if (id.includes('motorway') && id.endsWith('casing')) return { 'line-color': NIGHT.highwayCasing };
  if (id.includes('motorway') && !id.startsWith('highway_name')) return { 'line-color': NIGHT.highway };
  if (id.startsWith('highway_major') && id.endsWith('casing')) return { 'line-color': NIGHT.roadCasing };
  if (id.startsWith('highway_major') || id === 'highway_minor') return { 'line-color': NIGHT.road };
  if (id === 'highway_name_motorway') return { 'text-color': NIGHT.highwayLabel, 'text-halo-color': NIGHT.land };
  if (id === 'highway_name_other') return { 'text-color': NIGHT.label, 'text-halo-color': NIGHT.land };
  if (/^aeroway-(runway|taxiway)/.test(id)) return { 'line-color': NIGHT.transit };
  if (id.startsWith('railway')) return { 'line-color': NIGHT.transit };
  if (id === 'place_city' || id === 'place_city_large' || id === 'place_town')
    return { 'text-color': NIGHT.labelStrong, 'text-halo-color': NIGHT.land };
  if (id.startsWith('place_')) return { 'text-color': NIGHT.label, 'text-halo-color': NIGHT.land };
  return null;
}

/** Recolour the OpenFreeMap dark style to the original slate "Night Radar" look. */
export function toNightRadar<T extends Style>(style: T): T {
  return {
    ...style,
    layers: style.layers.map((l) => {
      const c = colorFor(l.id);
      return c ? { ...l, paint: { ...(l.paint || {}), ...c } } : l;
    })
  };
}

/** Satellite photo underneath, with the road lines and labels of a vector style on top. */
export function toHybrid<T extends Style>(labels: T): T {
  const keep = labels.layers.filter(
    (l) => l.type === 'symbol' || (l.type === 'line' && /^(highway|road|bridge|tunnel|boundary)/.test(l.id))
  );
  return {
    ...labels,
    sources: {
      ...labels.sources,
      satellite: { type: 'raster', tiles: [SATELLITE_TILES], tileSize: 256, maxzoom: 15, attribution: SATELLITE_ATTRIBUTION }
    },
    layers: [
      { id: 'satellite', type: 'raster', source: 'satellite' },
      ...keep.map((l) =>
        l.type === 'line' ? { ...l, paint: { ...(l.paint || {}), 'line-opacity': 0.55 } } : l
      )
    ]
  };
}

const cache = new Map<string, Promise<Style>>();

export async function loadStyle(look: MapLook): Promise<Style> {
  const url = look === 'dark' ? OFM_STYLE.dark : OFM_STYLE.roadmap;
  if (!cache.has(url)) {
    cache.set(
      url,
      fetch(url).then((r) => {
        if (!r.ok) throw new Error(`map style ${r.status}`);
        return r.json();
      })
    );
  }
  const base = await cache.get(url)!.catch((e) => {
    cache.delete(url);
    throw e;
  });
  if (look === 'dark') return toNightRadar(base);
  if (look === 'hybrid') return toHybrid(base);
  return base;
}
