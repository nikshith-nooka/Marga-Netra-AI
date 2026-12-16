import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  buildCitySnapshot,
  buildLocationAnalysis,
  geocodeLocation,
  typicalCityStatus,
  type PinpointGeoInfo
} from '../src/services/trafficService';
import type { TrafficIncident } from '../src/types';

const geo: PinpointGeoInfo = {
  pinpointTitle: 'Banjara Hills, Telangana',
  formattedAddress: 'Banjara Hills, Hyderabad, Telangana, India',
  locality: 'Banjara Hills',
  countyOrDistrict: 'Hyderabad',
  stateOrProvince: 'Telangana',
  country: 'India',
  countryCode: 'IN',
  roadOrCorridor: 'Road No. 1',
  terrainType: 'City area',
  source: 'reverse_osm'
};
const weather = { precipitationMm: 1.2, weatherCode: 61, visibilityM: 8000, temperatureC: 24, utcOffsetSeconds: 19800, timeZone: 'Asia/Kolkata' };
const roads = {
  roads: [
    { name: 'Road No. 1', highway: 'secondary', maxspeedKmh: null, distanceM: 40 },
    { name: 'Inner Ring Road', highway: 'primary', maxspeedKmh: 60, distanceM: 350 }
  ],
  cameras: 3
};
const report: TrafficIncident = {
  id: 'r1', type: 'accident', title: 'Two cars', description: 'Left lane', locationName: 'Road No. 1',
  lat: 17.41, lng: 78.44, severity: 'critical', reportedAt: '2026-12-15T10:00:00Z', reportedBy: 'You', upvotes: 1, verified: false
};
const NOW = new Date('2026-12-15T03:30:00Z'); // Tuesday 09:00 in India

const KEYS = ['locationName', 'condition', 'speedKmh', 'speedLimitKmh', 'congestionPercentage', 'delayMinutes', 'summary',
  'incidents', 'bypassRoute', 'cctvCount', 'opticalSensorHealth', 'telemetryLatencyMs', 'recommendations', 'pinpointGeo'].sort();

describe('place report', () => {
  it('keeps the exact shape the panel reads', () => {
    const a = buildLocationAnalysis({ lat: 17.41, lng: 78.44, geo, weather, roads, reports: [report], now: NOW, lookupMs: 812.4 });
    expect(Object.keys(a).sort()).toEqual(KEYS);
    expect(['gridlock', 'heavy', 'moderate', 'flowing']).toContain(a.condition);
  });

  it('uses real facts: road name, usual limit, camera count, rain and your reports', () => {
    const a = buildLocationAnalysis({ lat: 17.41, lng: 78.44, geo, weather, roads, reports: [report], now: NOW, lookupMs: 812.4 });
    expect(a.pinpointGeo.roadOrCorridor).toBe('Road No. 1');
    expect(a.pinpointGeo.terrainType).toBe('City road');
    expect(a.speedLimitKmh).toBe(50); // default for a secondary road with no tag
    expect(a.speedKmh).toBeLessThanOrEqual(50);
    expect(a.cctvCount).toBe(3);
    expect(a.telemetryLatencyMs).toBe(812);
    expect(a.opticalSensorHealth).toBe(100);
    expect(a.summary).toMatch(/not a live reading/);
    expect(a.summary).toMatch(/Tuesday 09:00/);
    expect(a.summary).toMatch(/rain/);
    expect(a.incidents[0].description).toMatch(/your report/);
    expect(a.bypassRoute).toMatch(/Inner Ring Road/);
  });

  it('still answers when every lookup failed', () => {
    const a = buildLocationAnalysis({ lat: 17.41, lng: 78.44, geo: { ...geo, source: 'coordinate_pinpoint' }, weather: null, roads: null, reports: [], now: NOW, lookupMs: 5 });
    expect(a.opticalSensorHealth).toBe(0);
    expect(a.cctvCount).toBeNaN();
    expect(a.incidents).toEqual([]);
    expect(a.bypassRoute).toBeUndefined();
    expect(a.summary).toMatch(/Weather is unavailable/);
  });
});

describe('city report', () => {
  it('keeps the exact shape and uses real road names', () => {
    const c = buildCitySnapshot({ cityName: 'Hyderabad', country: 'India', lat: 17.385, lng: 78.4867, weather, roads, reports: [], now: NOW });
    expect(Object.keys(c).sort()).toEqual(
      ['cityName', 'country', 'congestionIndex', 'trafficStatus', 'avgSpeedKmh', 'activeAlertsCount', 'summary', 'recentIncidents', 'keyCorridors'].sort()
    );
    expect(c.keyCorridors.map((k) => k.name)).toEqual(['Road No. 1', 'Inner Ring Road']);
    expect(c.congestionIndex).toBeGreaterThanOrEqual(0);
    expect(c.congestionIndex).toBeLessThanOrEqual(100);
    expect(c.summary).toMatch(/not a live reading/);
    expect(c.activeAlertsCount).toBe(0);
  });

  it('gives each city a typical status for its local time', () => {
    const s = typicalCityStatus(78.48, NOW);
    expect(['Flowing', 'Moderate', 'Heavy', 'Gridlock']).toContain(s.status);
  });
});

describe('search', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('finds listed cities and coordinates without the network', async () => {
    expect((await geocodeLocation('Dubai')).foundLocationName).toBe('Dubai, United Arab Emirates');
    const c = await geocodeLocation('25.2, 55.27');
    expect(c.lat).toBe(25.2);
  });

  it('says "not found" instead of jumping to another city', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('[]', { status: 200 })));
    await expect(geocodeLocation('zzqqxx nowhere')).rejects.toThrow(/not found/i);
  });
});

describe('search does not guess', () => {
  afterEach(() => vi.unstubAllGlobals());
  const asked = () => {
    const fetchMock = vi.fn(async (_url: string) => new Response(JSON.stringify([{ lat: '1', lon: '2', display_name: 'A, B, C' }])));
    vi.stubGlobal('fetch', fetchMock);
    return fetchMock;
  };

  it('looks up names that only look like a listed city or like coordinates', async () => {
    for (const q of ['Niger', 'a', 'Highway 44, 12 km mark', 'I-280 45']) {
      const f = asked();
      expect((await geocodeLocation(q)).lat).toBe(1);
      expect(f).toHaveBeenCalledOnce();
    }
  });

  it('reads the coordinates the report form fills in, and whole-word city starts', async () => {
    const f = asked();
    expect(await geocodeLocation('GPS (25.2000, -55.2700)')).toMatchObject({ lat: 25.2, lng: -55.27 });
    expect((await geocodeLocation('hydera')).foundLocationName).toBe('Hyderabad, India');
    expect((await geocodeLocation('York')).foundLocationName).toBe('New York, United States');
    expect(f).not.toHaveBeenCalled();
  });

  it('says the search is down instead of "not found"', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('busy', { status: 503 })));
    await expect(geocodeLocation('Pune')).rejects.toThrow(/not available/i);
  });
});
