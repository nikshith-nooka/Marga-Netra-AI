// Real, keyless facts about a place:
//  * Weather now: Open-Meteo forecast API (CC BY 4.0).
//  * Nearby roads, speed limits and mapped CCTV cameras: OpenStreetMap via the Overpass API (ODbL).

export interface WeatherNow {
  precipitationMm: number;
  weatherCode: number;
  visibilityM: number | null;
  temperatureC: number | null;
  utcOffsetSeconds: number;
  timeZone: string;
}

export interface NearbyRoad {
  name: string;
  ref?: string;
  highway: string;
  maxspeedKmh: number | null;
  distanceM: number;
}

export interface RoadsNearby {
  roads: NearbyRoad[]; // nearest first, one entry per distinct name
  cameras: number; // OSM surveillance cameras within 1 km
}

const OPEN_METEO = 'https://api.open-meteo.com/v1/forecast';
// Public servers, tried in order: they are often full.
const OVERPASS = ['https://overpass-api.de/api/interpreter', 'https://overpass.kumi.systems/api/interpreter'];

async function getJson(url: string, init: RequestInit = {}, timeoutMs = 6000): Promise<any> {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, { ...init, signal: ctrl.signal });
    if (!res.ok) throw new Error(`${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(t);
  }
}

export async function fetchWeather(lat: number, lng: number): Promise<WeatherNow> {
  const q = new URLSearchParams({
    latitude: lat.toFixed(4),
    longitude: lng.toFixed(4),
    current: 'precipitation,weather_code,visibility,temperature_2m',
    timezone: 'auto'
  });
  const d = await getJson(`${OPEN_METEO}?${q}`);
  return {
    precipitationMm: Number(d?.current?.precipitation ?? 0),
    weatherCode: Number(d?.current?.weather_code ?? 0),
    visibilityM: d?.current?.visibility != null ? Number(d.current.visibility) : null,
    temperatureC: d?.current?.temperature_2m != null ? Number(d.current.temperature_2m) : null,
    utcOffsetSeconds: Number(d?.utc_offset_seconds ?? 0),
    timeZone: String(d?.timezone || 'UTC')
  };
}

/** WMO weather code to plain words. */
export function describeWeather(code: number): string {
  if (code === 0) return 'clear sky';
  if (code <= 3) return 'partly cloudy';
  if (code === 45 || code === 48) return 'fog';
  if (code >= 51 && code <= 57) return 'drizzle';
  if (code >= 61 && code <= 67) return 'rain';
  if (code >= 71 && code <= 77) return 'snow';
  if (code >= 80 && code <= 82) return 'rain showers';
  if (code >= 85 && code <= 86) return 'snow showers';
  if (code >= 95) return 'thunderstorm';
  return 'mixed weather';
}

/** OSM maxspeed tag to km/h ("50", "30 mph", "50;70" -> first value). Unknown -> null. */
export function parseMaxspeed(tag?: string): number | null {
  if (!tag) return null;
  const m = String(tag).match(/(\d+(?:\.\d+)?)\s*(mph)?/i);
  if (!m) return null;
  const v = parseFloat(m[1]);
  return Math.round(m[2] ? v * 1.609344 : v);
}

// Usual limits when a road has no maxspeed tag.
export const DEFAULT_LIMIT_KMH: Record<string, number> = {
  motorway: 100,
  trunk: 80,
  primary: 60,
  secondary: 50,
  tertiary: 40,
  unclassified: 40,
  residential: 30
};

const RANK: Record<string, number> = { motorway: 0, trunk: 1, primary: 2, secondary: 3, tertiary: 4, unclassified: 5, residential: 6 };

function metres(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371000;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

const ALL_CLASSES = 'motorway|trunk|primary|secondary|tertiary|unclassified|residential';
export const MAJOR_CLASSES = 'motorway|trunk|primary';

export function overpassQuery(lat: number, lng: number, radiusM = 400, classes = ALL_CLASSES): string {
  const p = `${lat.toFixed(5)},${lng.toFixed(5)}`;
  return `[out:json][timeout:10];
way(around:${radiusM},${p})[highway~"^(${classes})$"][name];
out tags center;
node(around:1000,${p})["man_made"="surveillance"];
out count;`;
}

/** Turn an Overpass answer into nearest-first roads and a camera count. */
export function parseOverpass(data: any, lat: number, lng: number): RoadsNearby {
  const byName = new Map<string, NearbyRoad>();
  let cameras = 0;
  for (const el of data?.elements || []) {
    if (el.type === 'count') {
      cameras = Number(el.tags?.nodes ?? el.tags?.total ?? 0);
      continue;
    }
    if (el.type !== 'way' || !el.tags?.name || !el.center) continue;
    const road: NearbyRoad = {
      name: String(el.tags.name),
      ref: el.tags.ref ? String(el.tags.ref) : undefined,
      highway: String(el.tags.highway),
      maxspeedKmh: parseMaxspeed(el.tags.maxspeed),
      distanceM: Math.round(metres(lat, lng, el.center.lat, el.center.lon))
    };
    const prev = byName.get(road.name);
    if (!prev || road.distanceM < prev.distanceM) {
      byName.set(road.name, { ...road, maxspeedKmh: road.maxspeedKmh ?? prev?.maxspeedKmh ?? null });
    }
  }
  const roads = [...byName.values()].sort(
    (a, b) => a.distanceM - b.distanceM || (RANK[a.highway] ?? 9) - (RANK[b.highway] ?? 9)
  );
  return { roads, cameras };
}

export async function fetchRoads(lat: number, lng: number, radiusM = 400, classes = ALL_CLASSES): Promise<RoadsNearby> {
  let lastError: unknown;
  for (const url of OVERPASS) {
    try {
      const body = new URLSearchParams({ data: overpassQuery(lat, lng, radiusM, classes) });
      return parseOverpass(await getJson(url, { method: 'POST', body }, 7000), lat, lng);
    } catch (e) {
      lastError = e;
    }
  }
  throw lastError;
}
