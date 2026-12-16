// Real road speeds from NYC DOT (NYC Open Data "DOT Traffic Speeds NBE", keyless, CORS enabled).
// This is the only live speed feed the app uses; other cities have no free keyless feed.

export const NYC_SPEEDS_URL =
  'https://data.cityofnewyork.us/resource/i4gi-tjb9.json?$select=link_id,link_name,speed,data_as_of,link_points&$order=data_as_of%20DESC&$limit=600';

// Rough box around the five boroughs.
export const NYC_BOUNDS = { south: 40.47, north: 40.93, west: -74.27, east: -73.68 };

export type SpeedBand = 'fast' | 'slow' | 'stop';

export interface LiveLink {
  id: string;
  name: string;
  speedKmh: number;
  band: SpeedBand;
  asOf: string; // ISO time of the reading (New York local time as published)
  coords: [number, number][]; // [lng, lat]
}

export interface LiveSpeeds {
  asOf: string | null;
  links: LiveLink[];
}

const MPH_TO_KMH = 1.609344;

// Fixed thresholds (the feed has no per-road limit): 48 km/h (30 mph) and 24 km/h (15 mph).
export function bandFor(speedKmh: number): SpeedBand {
  if (speedKmh >= 48) return 'fast';
  if (speedKmh >= 24) return 'slow';
  return 'stop';
}

export function isInNyc(lat: number, lng: number): boolean {
  const b = NYC_BOUNDS;
  return lat >= b.south && lat <= b.north && lng >= b.west && lng <= b.east;
}

export function parseLinkPoints(raw: string): [number, number][] {
  const out: [number, number][] = [];
  for (const pair of raw.trim().split(/\s+/)) {
    // The feed cuts long lists mid-number ("40.73,-73.8"), which would draw a line across the city:
    // keep only pairs with at least 4 decimals (about 10 m) that lie inside the city.
    if (!/^-?\d+\.\d{4,},-?\d+\.\d{4,}$/.test(pair)) continue;
    const [la, lo] = pair.split(',').map(Number);
    if (Number.isFinite(la) && Number.isFinite(lo) && isInNyc(la, lo)) out.push([lo, la]);
  }
  return out;
}

/** Keep the newest reading per link and convert to km/h. The feed writes 0 for "no reading", so 0 is skipped. */
export function parseSpeeds(rows: any[]): LiveSpeeds {
  const seen = new Map<string, LiveLink>();
  for (const r of rows) {
    if (!r?.link_id || seen.has(r.link_id)) continue;
    const mph = Number(r.speed);
    const coords = parseLinkPoints(String(r.link_points || ''));
    if (!Number.isFinite(mph) || mph <= 0 || coords.length < 2) continue;
    const speedKmh = Math.round(mph * MPH_TO_KMH);
    seen.set(r.link_id, {
      id: String(r.link_id),
      name: String(r.link_name || 'Road link'),
      speedKmh,
      band: bandFor(speedKmh),
      asOf: String(r.data_as_of || ''),
      coords
    });
  }
  const links = [...seen.values()];
  const asOf = links.reduce<string | null>((m, l) => (!m || l.asOf > m ? l.asOf : m), null);
  return { asOf, links };
}

export async function fetchNycSpeeds(signal?: AbortSignal): Promise<LiveSpeeds> {
  const res = await fetch(NYC_SPEEDS_URL, { signal });
  if (!res.ok) throw new Error(`speeds ${res.status}`);
  return parseSpeeds(await res.json());
}

/** True when the newest reading is over an hour old: the feed can stop for days. Feed times are New York wall-clock times. */
export function isStale(asOf: string | null, now: Date): boolean {
  if (!asOf) return false;
  const nyNow = Date.parse(`${now.toLocaleString('sv-SE', { timeZone: 'America/New_York' }).replace(' ', 'T')}Z`);
  return nyNow - Date.parse(`${asOf.slice(0, 19)}Z`) > 60 * 60 * 1000;
}

export function toGeoJson(data: LiveSpeeds) {
  return {
    type: 'FeatureCollection' as const,
    features: data.links.map((l) => ({
      type: 'Feature' as const,
      properties: { id: l.id, name: l.name, speed: l.speedKmh, band: l.band },
      geometry: { type: 'LineString' as const, coordinates: l.coords }
    }))
  };
}
