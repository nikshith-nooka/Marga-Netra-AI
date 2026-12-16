import { majorCities } from '../data/cities';
import type { TrafficIncident } from '../types';
import { conditionFromRatio, FORECAST, localClock, offsetFromLongitude, typicalRatio } from './forecastModel';
import {
  DEFAULT_LIMIT_KMH,
  describeWeather,
  fetchRoads,
  fetchWeather,
  MAJOR_CLASSES,
  NearbyRoad,
  RoadsNearby,
  WeatherNow
} from './placeData';
import { listReports, reportsNear } from './localStore';

export interface TrafficIncidentItem {
  id: string;
  lat: number;
  lon: number;
  type: string;
  severity: 'Critical' | 'Major' | 'Moderate' | 'Minor';
  locationName: string;
  description: string;
  clearanceTime?: string;
  laneBlocked?: string;
}

export interface PinpointGeoInfo {
  pinpointTitle: string;
  formattedAddress: string;
  locality: string;
  countyOrDistrict: string;
  stateOrProvince: string;
  country: string;
  countryCode: string;
  continent?: string;
  roadOrCorridor?: string;
  timeZone?: string;
  plusCode?: string;
  terrainType: string;
  source: 'reverse_osm' | 'reverse_bdc' | 'coordinate_pinpoint';
}

export interface LocationTrafficAnalysis {
  locationName: string;
  condition: 'gridlock' | 'heavy' | 'moderate' | 'flowing';
  speedKmh: number;
  speedLimitKmh: number;
  congestionPercentage: number;
  delayMinutes: number;
  summary: string;
  incidents: TrafficIncidentItem[];
  bypassRoute?: string;
  cctvCount: number;
  opticalSensorHealth: number;
  telemetryLatencyMs: number;
  recommendations: string[];
  pinpointGeo: PinpointGeoInfo;
}

export interface CityTrafficSnapshot {
  cityName: string;
  country: string;
  congestionIndex: number;
  trafficStatus: string;
  avgSpeedKmh: number;
  activeAlertsCount: number;
  summary: string;
  recentIncidents: TrafficIncidentItem[];
  keyCorridors: { name: string; status: string; delay: string }[];
}

export async function geocodeLocation(
  query: string
): Promise<{ lat: number; lng: number; foundLocationName: string }> {
  const clean = query.trim().toLowerCase();

  // 1. Direct match with major cities
  const matched = majorCities.find(
    (c) => c.name.toLowerCase().includes(clean) || c.country.toLowerCase().includes(clean)
  );
  if (matched) {
    return {
      lat: matched.lat,
      lng: matched.lng,
      foundLocationName: `${matched.name}, ${matched.country}`
    };
  }

  // 2. Coordinate parsing e.g. "17.38, 78.48" or "25.20, 55.27"
  const coordsMatch = query.match(/([-+]?\d+\.?\d*)[,\s]+([-+]?\d+\.?\d*)/);
  if (coordsMatch) {
    const lat = parseFloat(coordsMatch[1]);
    const lng = parseFloat(coordsMatch[2]);
    if (!isNaN(lat) && !isNaN(lng) && lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180) {
      return {
        lat,
        lng,
        foundLocationName: `Coordinates (${lat.toFixed(3)}°, ${lng.toFixed(3)}°)`
      };
    }
  }

  // 3. Fallback geocode using OpenStreetMap Nominatim
  try {
    const res = await fetch(
      `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(query)}&limit=1`
    );
    const data = await res.json();
    if (data && data.length > 0) {
      return {
        lat: parseFloat(data[0].lat),
        lng: parseFloat(data[0].lon),
        foundLocationName: data[0].display_name.split(',').slice(0, 3).join(', ')
      };
    }
  } catch (err) {
    console.warn('Geocoding service unavailable, falling back:', err);
  }

  // Not found: say so instead of silently jumping to another city.
  throw new Error('Place not found. Try a city name or coordinates like 17.38, 78.48.');
}

// Clean multilingual strings like "كتم - Kutum" or "شمال دارفور  North Darfur"
function cleanLocationString(str?: string): string {
  if (!str) return '';
  const parts = str.split(/[-–—/]/).map((p) => p.trim()).filter(Boolean);
  // Look for part with latin characters
  const latinPart = parts.find((p) => /[a-zA-Z]/.test(p));
  if (latinPart) {
    // Also remove any leading/trailing arabic/non-latin characters if mixed
    const cleanLatin = latinPart.replace(/^[^\w\s]+|[^\w\s]+$/g, '').trim();
    if (cleanLatin) return cleanLatin;
  }
  // If no split parts, extract english if mixed: e.g. "شمال دارفور  North Darfur"
  const englishMatch = str.match(/[A-Za-z][A-Za-z0-9\s.,']+/);
  if (englishMatch && englishMatch[0].trim().length > 2) {
    return englishMatch[0].trim();
  }
  return str.trim();
}

export async function reverseGeocodePinpoint(lat: number, lng: number): Promise<PinpointGeoInfo> {
  let osmData: any = null;
  let bdcData: any = null;

  // 1. Query OpenStreetMap Nominatim reverse geocoding with timeout
  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 2600);
    const res = await fetch(
      `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat}&lon=${lng}&zoom=14&addressdetails=1`,
      { signal: controller.signal }
    );
    clearTimeout(timeoutId);
    if (res.ok) {
      osmData = await res.json();
    }
  } catch {
    // gracefully fall back to BigDataCloud
  }

  // 2. Query BigDataCloud reverse geocode client (high reliability & English standard)
  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 2600);
    const res = await fetch(
      `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${lat}&longitude=${lng}&localityLanguage=en`,
      { signal: controller.signal }
    );
    clearTimeout(timeoutId);
    if (res.ok) {
      bdcData = await res.json();
    }
  } catch {
    // continue
  }

  // Extract from OSM
  const addr = osmData?.address || {};
  const osmLocality = cleanLocationString(
    addr.suburb ||
    addr.neighbourhood ||
    addr.village ||
    addr.town ||
    addr.city ||
    addr.hamlet ||
    addr.municipality
  );
  const osmDistrict = cleanLocationString(addr.county || addr.district || addr.state_district);
  const osmState = cleanLocationString(addr.state || addr.region || addr.province);
  const osmCountry = cleanLocationString(addr.country);
  const osmRoad = cleanLocationString(addr.road || addr.highway || addr.street);
  const osmCountryCode = (addr.country_code || '').toUpperCase();

  // Extract from BigDataCloud
  const bdcLocality = cleanLocationString(bdcData?.locality || bdcData?.city);
  const bdcDistrict = cleanLocationString(bdcData?.localityInfo?.administrative?.[2]?.name || bdcData?.city);
  const bdcState = cleanLocationString(bdcData?.principalSubdivision);
  const bdcCountry = cleanLocationString(bdcData?.countryName);
  const bdcCountryCode = (bdcData?.countryCode || '').toUpperCase();
  const bdcContinent = bdcData?.continent || '';
  const bdcPlusCode = bdcData?.plusCode || '';
  
  let timeZone = '';
  if (bdcData?.localityInfo?.informative) {
    const tzItem = bdcData.localityInfo.informative.find((i: any) => i.description === 'time zone');
    if (tzItem) timeZone = tzItem.name;
  }

  // Synthesize best localized names
  const locality = osmLocality || bdcLocality || osmDistrict || bdcDistrict || '';
  const countyOrDistrict = osmDistrict || bdcDistrict || locality;
  const stateOrProvince = bdcState || osmState || '';
  const country = bdcCountry || osmCountry || (bdcContinent ? `${bdcContinent}` : 'Open water or unmapped area');
  const countryCode = bdcCountryCode || osmCountryCode || 'GL';
  const roadOrCorridor = osmRoad || (locality ? `${locality}` : 'No named road nearby');

  // Detect terrain type
  let terrainType = 'Road';
  const informativeDesc = (bdcData?.localityInfo?.informative || []).map((i: any) => (i.name || '').toLowerCase()).join(' ');
  
  if (Math.abs(lat) < 30 && (informativeDesc.includes('sahara') || informativeDesc.includes('sahel') || informativeDesc.includes('desert'))) {
    terrainType = 'Desert road';
  } else if (osmRoad && (osmRoad.includes('Highway') || osmRoad.includes('Expressway') || osmRoad.includes('Freeway') || osmRoad.includes('Autobahn'))) {
    terrainType = 'Highway';
  } else if (addr.city || addr.suburb || bdcLocality) {
    terrainType = 'City area';
  } else if (informativeDesc.includes('mountain') || informativeDesc.includes('alps') || informativeDesc.includes('himalaya')) {
    terrainType = 'Mountain area';
  } else if (informativeDesc.includes('ocean') || informativeDesc.includes('sea') || (!country || country === 'Open water or unmapped area')) {
    terrainType = 'Sea or coast';
  }

  // Formulate pinpoint title and formatted address
  const hierarchyParts = [locality, countyOrDistrict !== locality ? countyOrDistrict : '', stateOrProvince, country]
    .filter(Boolean);
  
  const uniqueHierarchy = Array.from(new Set(hierarchyParts));
  const formattedAddress = uniqueHierarchy.length > 0 
    ? uniqueHierarchy.join(', ')
    : `${lat.toFixed(4)}°, ${lng.toFixed(4)}°`;

  const pinpointTitle = locality 
    ? (stateOrProvince ? `${locality}, ${stateOrProvince}` : `${locality}, ${country}`)
    : (stateOrProvince ? `${stateOrProvince}, ${country}` : country || `${lat.toFixed(3)}°, ${lng.toFixed(3)}°`);

  return {
    pinpointTitle,
    formattedAddress,
    locality: locality || '',
    countyOrDistrict: countyOrDistrict || stateOrProvince || '',
    stateOrProvince: stateOrProvince || '',
    country: country || '',
    countryCode,
    continent: bdcContinent || '',
    roadOrCorridor,
    timeZone: timeZone || '',
    plusCode: bdcPlusCode,
    terrainType,
    source: osmData ? 'reverse_osm' : bdcData ? 'reverse_bdc' : 'coordinate_pinpoint',
  };
}

// ---------------------------------------------------------------------------
// Place and city traffic reports.
// Every number here is either a real reading (weather, mapped roads, speed limits,
// cameras on OpenStreetMap, your own reports) or an estimate from typical traffic
// patterns learned from real NYC road speeds. Nothing is presented as a live reading.
// ---------------------------------------------------------------------------

const ROAD_TYPE: Record<string, string> = {
  motorway: 'Highway',
  trunk: 'Main highway',
  primary: 'Main road',
  secondary: 'City road',
  tertiary: 'Local road',
  unclassified: 'Minor road',
  residential: 'Residential street'
};

const TRIP_KM = 5; // delays are quoted for a 5 km drive

function rainPenalty(weather: WeatherNow | null): number {
  // Median slow-down in the rain, measured on the training roads (ml/train.py).
  if (!weather) return 1;
  if (weather.precipitationMm >= 4) return FORECAST.rain_effect.heavy.factor;
  if (weather.precipitationMm >= 0.5) return FORECAST.rain_effect.light.factor;
  return 1;
}

function toIncidentItem(r: TrafficIncident): TrafficIncidentItem {
  return {
    id: r.id,
    lat: r.lat,
    lon: r.lng,
    type: r.title,
    severity: r.severity === 'critical' ? 'Critical' : r.severity === 'moderate' ? 'Moderate' : 'Minor',
    locationName: r.locationName,
    description: `${r.description} (your report)`,
    clearanceTime: r.estimatedClearance,
    laneBlocked: r.laneBlocked
  };
}

function limitFor(road: NearbyRoad | undefined): { kmh: number; known: boolean } {
  if (!road) return { kmh: 50, known: false };
  if (road.maxspeedKmh) return { kmh: road.maxspeedKmh, known: true };
  return { kmh: DEFAULT_LIMIT_KMH[road.highway] ?? 50, known: false };
}

function roadLabel(road: NearbyRoad): string {
  return road.ref && !road.name.includes(road.ref) ? `${road.name} (${road.ref})` : road.name;
}

export interface LocationInputs {
  lat: number;
  lng: number;
  locationName?: string;
  geo: PinpointGeoInfo;
  weather: WeatherNow | null;
  roads: RoadsNearby | null;
  reports: TrafficIncident[];
  now: Date;
  lookupMs: number;
}

/** Pure builder (tested): turns looked-up facts into the report the panel shows. */
export function buildLocationAnalysis(i: LocationInputs): LocationTrafficAnalysis {
  const offset = i.weather ? i.weather.utcOffsetSeconds : offsetFromLongitude(i.lng);
  const clock = localClock(i.now, offset);
  const main = i.roads?.roads[0];
  const limit = limitFor(main);
  const ratio = typicalRatio(clock.dayOfWeek, clock.minuteOfDay) * rainPenalty(i.weather);
  const condition = conditionFromRatio(ratio);
  const speedKmh = Math.max(3, Math.round(limit.kmh * Math.min(ratio, 1)));
  const congestionPercentage = Math.round(Math.max(0, 1 - ratio) * 100);
  const delayMinutes = Math.max(0, Math.round((TRIP_KM / speedKmh - TRIP_KM / limit.kmh) * 60));

  const geo: PinpointGeoInfo = {
    ...i.geo,
    roadOrCorridor: main ? roadLabel(main) : i.geo.roadOrCorridor,
    terrainType: main ? ROAD_TYPE[main.highway] || 'Road' : i.roads ? 'No named road within 400 m' : i.geo.terrainType,
    timeZone: i.weather?.timeZone || i.geo.timeZone
  };

  const alt = i.roads?.roads.find((r) => r.name !== main?.name && ['motorway', 'trunk', 'primary', 'secondary'].includes(r.highway));
  const sources = [i.geo.source !== 'coordinate_pinpoint', !!i.weather, !!i.roads];

  const weatherText = i.weather
    ? `Weather now: ${describeWeather(i.weather.weatherCode)}${
        i.weather.precipitationMm > 0 ? `, ${i.weather.precipitationMm} mm rain in the last hour` : ''
      }${i.weather.visibilityM != null ? `, visibility ${Math.round(i.weather.visibilityM / 1000)} km` : ''}.`
    : 'Weather is unavailable right now.';

  const where = main ? roadLabel(main) : geo.locality || 'this spot';
  const summary =
    `Typical traffic near ${where} for ${clock.label} local time: about ${speedKmh} km/h ` +
    `(${limit.known ? 'posted limit' : 'usual limit for this road type'} ${limit.kmh} km/h). ` +
    `This is an estimate from typical daily patterns, not a live reading. ${weatherText}`;

  const recommendations: string[] = [];
  if (condition === 'gridlock' || condition === 'heavy')
    recommendations.push(`Expect slow traffic around ${clock.label.split(' ')[1]}; leave earlier or later if you can.`);
  else recommendations.push('Traffic is usually light to moderate at this time.');
  if (i.weather && i.weather.precipitationMm > 0) recommendations.push('Roads are wet: keep extra distance and drive slower.');
  if (i.weather?.visibilityM != null && i.weather.visibilityM < 2000) recommendations.push('Low visibility: use headlights.');
  if (alt) recommendations.push(`If ${where} is slow, ${roadLabel(alt)} is a nearby alternative.`);
  if (i.reports.length > 0) recommendations.push(`You reported ${i.reports.length} alert(s) within 5 km.`);

  return {
    locationName: i.locationName || `${geo.pinpointTitle} (${i.lat.toFixed(4)}°, ${i.lng.toFixed(4)}°)`,
    condition,
    speedKmh,
    speedLimitKmh: limit.kmh,
    congestionPercentage,
    delayMinutes,
    summary,
    incidents: i.reports.map(toIncidentItem),
    bypassRoute: alt ? `${roadLabel(alt)} (${(alt.distanceM / 1000).toFixed(1)} km away)` : undefined,
    cctvCount: i.roads ? i.roads.cameras : Number.NaN,
    opticalSensorHealth: Math.round((sources.filter(Boolean).length / sources.length) * 100),
    telemetryLatencyMs: Math.round(i.lookupMs),
    recommendations,
    pinpointGeo: geo
  };
}

async function settle<T>(p: Promise<T>): Promise<T | null> {
  try {
    return await p;
  } catch {
    return null;
  }
}

export async function analyzeLocationTraffic(
  lat: number,
  lng: number,
  locationName?: string
): Promise<LocationTrafficAnalysis> {
  const t0 = performance.now();
  const [geo, weather, roads, reports] = await Promise.all([
    reverseGeocodePinpoint(lat, lng),
    settle(fetchWeather(lat, lng)),
    settle(fetchRoads(lat, lng)),
    settle(listReports())
  ]);
  return buildLocationAnalysis({
    lat,
    lng,
    locationName,
    geo,
    weather,
    roads,
    reports: reportsNear(reports || [], lat, lng, 5),
    now: new Date(),
    lookupMs: performance.now() - t0
  });
}

export interface CityInputs {
  cityName: string;
  country: string;
  lat: number;
  lng: number;
  weather: WeatherNow | null;
  roads: RoadsNearby | null;
  reports: TrafficIncident[];
  now: Date;
}

const STATUS: Record<string, string> = { flowing: 'Flowing', moderate: 'Moderate', heavy: 'Heavy', gridlock: 'Gridlock' };

/** Typical status for a city right now (used for globe label colours). */
export function typicalCityStatus(lng: number, now: Date, utcOffsetSeconds?: number): { ratio: number; status: string } {
  const c = localClock(now, utcOffsetSeconds ?? offsetFromLongitude(lng));
  const ratio = typicalRatio(c.dayOfWeek, c.minuteOfDay);
  return { ratio, status: STATUS[conditionFromRatio(ratio)] };
}

/** Pure builder (tested) for the city panel. */
export function buildCitySnapshot(i: CityInputs): CityTrafficSnapshot {
  const offset = i.weather ? i.weather.utcOffsetSeconds : offsetFromLongitude(i.lng);
  const clock = localClock(i.now, offset);
  const pen = rainPenalty(i.weather);
  const ratio = typicalRatio(clock.dayOfWeek, clock.minuteOfDay) * pen;
  const status = STATUS[conditionFromRatio(ratio)];
  const congestionIndex = Math.round(Math.max(0, 1 - ratio) * 100);

  const majors = (i.roads?.roads || []).slice(0, 4);
  const keyCorridors = majors.map((r) => {
    const lim = limitFor(r).kmh;
    const v = Math.max(3, lim * Math.min(ratio, 1));
    const delay = Math.max(0, Math.round((TRIP_KM / v - TRIP_KM / lim) * 60));
    const word = conditionFromRatio(ratio);
    return {
      name: roadLabel(r),
      status: word === 'flowing' ? 'Usually clear' : word === 'moderate' ? 'Usually slow moving' : 'Usually heavy',
      delay: `+${delay} min / 5 km`
    };
  });
  const avgLimit = majors.length ? majors.reduce((s, r) => s + limitFor(r).kmh, 0) / majors.length : 50;
  const weatherText = i.weather
    ? ` Weather now: ${describeWeather(i.weather.weatherCode)}${i.weather.temperatureC != null ? `, ${Math.round(i.weather.temperatureC)}°C` : ''}.`
    : '';

  return {
    cityName: i.cityName,
    country: i.country,
    congestionIndex,
    trafficStatus: status,
    avgSpeedKmh: Math.round(avgLimit * Math.min(ratio, 1)),
    activeAlertsCount: i.reports.length,
    summary:
      `Typical traffic in ${i.cityName} for ${clock.label} local time is ${status.toLowerCase()}: main roads usually run at about ` +
      `${Math.round(Math.min(ratio, 1) * 100)}% of their free-flow speed. This is an estimate from typical daily patterns, not a live reading.` +
      weatherText,
    recentIncidents: i.reports.map(toIncidentItem),
    keyCorridors
  };
}

export async function getCityTrafficSnapshot(cityName: string, country = ''): Promise<CityTrafficSnapshot> {
  const city = majorCities.find((c) => c.name.toLowerCase() === cityName.toLowerCase());
  const lat = city?.lat ?? 17.385;
  const lng = city?.lng ?? 78.4867;
  const [weather, roads, reports] = await Promise.all([
    settle(fetchWeather(lat, lng)),
    settle(fetchRoads(lat, lng, 4000, MAJOR_CLASSES)),
    settle(listReports())
  ]);
  return buildCitySnapshot({
    cityName,
    country,
    lat,
    lng,
    weather,
    roads,
    reports: reportsNear(reports || [], lat, lng, 25),
    now: new Date()
  });
}
