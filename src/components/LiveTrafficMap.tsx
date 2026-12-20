import React, { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import * as maplibregl from 'maplibre-gl';
// Bundled as a real worker file: without this the map stays blank in the production build.
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';
import 'maplibre-gl/dist/maplibre-gl.css';
import { TrafficIncident } from '../types';
import { INCIDENT_TYPE_LABELS } from './IncidentIcon';
import { loadStyle, MapLook } from '../services/mapStyle';
import { fetchNycSpeeds, isInNyc, isStale, LiveSpeeds, toGeoJson } from '../services/liveSpeeds';
import {
  Layers,
  ZoomIn,
  ZoomOut,
  Compass,
  CarFront,
  Ban,
  Cone,
  AlertTriangle,
  Clock,
  ThumbsUp,
  MapPin
} from 'lucide-react';

maplibregl.setWorkerUrl(workerUrl);

interface LiveTrafficMapProps {
  incidents: TrafficIncident[];
  selectedIncident: TrafficIncident | null;
  onSelectIncident: (incident: TrafficIncident | null) => void;
  center: { lat: number; lng: number };
  zoom: number;
  showTrafficLayer: boolean;
  onMapClick?: (coords: { lat: number; lng: number }) => void;
  onToggleTrafficLayer?: () => void;
}

const watchOnline = (cb: () => void) => {
  window.addEventListener('online', cb);
  window.addEventListener('offline', cb);
  return () => {
    window.removeEventListener('online', cb);
    window.removeEventListener('offline', cb);
  };
};

const SPEED_COLORS = { fast: '#10b981', slow: '#f59e0b', stop: '#ef4444' };

// Draw (or redraw after a style switch) the NYC road speed lines.
function applySpeedLayer(map: maplibregl.Map, data: LiveSpeeds | null, visible: boolean) {
  const geo = toGeoJson(data || { asOf: null, links: [] });
  const src = map.getSource('live-speeds') as maplibregl.GeoJSONSource | undefined;
  if (src) src.setData(geo as any);
  else map.addSource('live-speeds', { type: 'geojson', data: geo as any });
  if (!map.getLayer('live-speeds')) {
    map.addLayer({
      id: 'live-speeds',
      type: 'line',
      source: 'live-speeds',
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-width': ['interpolate', ['linear'], ['zoom'], 9, 2, 15, 6],
        'line-color': ['match', ['get', 'band'], 'fast', SPEED_COLORS.fast, 'slow', SPEED_COLORS.slow, SPEED_COLORS.stop],
        'line-opacity': 0.9
      }
    });
  }
  map.setLayoutProperty('live-speeds', 'visibility', visible ? 'visible' : 'none');
}

function formatAsOf(iso: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
}

export const LiveTrafficMap: React.FC<LiveTrafficMapProps> = ({
  incidents,
  selectedIncident,
  onSelectIncident,
  center,
  zoom,
  showTrafficLayer,
  onMapClick,
  onToggleTrafficLayer
}) => {
  const [mapStyleType, setMapStyleType] = useState<MapLook>('dark');
  const containerRef = useRef<HTMLDivElement>(null);
  const [map, setMap] = useState<maplibregl.Map | null>(null);
  const [mapError, setMapError] = useState(false);
  const online = useSyncExternalStore(watchOnline, () => navigator.onLine);
  const [speeds, setSpeeds] = useState<LiveSpeeds | null>(null);
  const [speedsFailed, setSpeedsFailed] = useState(false);
  const speedsRef = useRef<{ data: LiveSpeeds | null; visible: boolean }>({ data: null, visible: showTrafficLayer });
  const styleReady = useRef(false); // isStyleLoaded() stays false while tiles load, so track it here
  const clickRef = useRef(onMapClick);
  clickRef.current = onMapClick;

  // Marker and popup holders (React renders into these with portals).
  const [markerEls, setMarkerEls] = useState<Record<string, HTMLDivElement>>({});
  const popupElRef = useRef<HTMLDivElement>(document.createElement('div'));

  // Create the map once.
  useEffect(() => {
    if (!containerRef.current) return;
    const m = new maplibregl.Map({
      container: containerRef.current,
      style: { version: 8, sources: {}, layers: [{ id: 'bg', type: 'background', paint: { 'background-color': '#0f172a' } }] },
      center: [center.lng, center.lat],
      zoom: zoom - 1, // zoom props use 256 px tile levels; MapLibre counts 512 px tiles, one level less
      attributionControl: { compact: true }
    });
    m.on('click', (e: maplibregl.MapMouseEvent) => clickRef.current?.({ lat: e.lngLat.lat, lng: e.lngLat.lng }));
    m.on('style.load', () => {
      styleReady.current = true;
      applySpeedLayer(m, speedsRef.current.data, speedsRef.current.visible);
    });
    setMap(m);
    return () => m.remove();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Switch base map look.
  useEffect(() => {
    if (!map) return;
    let cancelled = false;
    loadStyle(mapStyleType)
      .then((style) => {
        if (cancelled) return;
        setMapError(false);
        styleReady.current = false;
        map.setStyle(style as any, { diff: false });
      })
      .catch(() => !cancelled && setMapError(true));
    return () => {
      cancelled = true;
    };
  }, [map, mapStyleType]);

  // Camera.
  useEffect(() => {
    if (!map) return;
    if (selectedIncident) map.easeTo({ center: [selectedIncident.lng, selectedIncident.lat], zoom: 14 });
    else map.easeTo({ center: [center.lng, center.lat], zoom: zoom - 1 });
  }, [map, center.lat, center.lng, zoom, selectedIncident]);

  // Live road speeds (New York City only), refreshed every 5 minutes while the layer is on.
  useEffect(() => {
    if (!showTrafficLayer) return;
    const ctrl = new AbortController();
    const load = () =>
      fetchNycSpeeds(ctrl.signal)
        .then((d) => {
          setSpeeds(d);
          setSpeedsFailed(false);
        })
        .catch(() => !ctrl.signal.aborted && setSpeedsFailed(true));
    load();
    const t = window.setInterval(load, 5 * 60 * 1000);
    return () => {
      ctrl.abort();
      window.clearInterval(t);
    };
  }, [showTrafficLayer]);

  useEffect(() => {
    speedsRef.current = { data: speeds, visible: showTrafficLayer };
    if (map && styleReady.current) applySpeedLayer(map, speeds, showTrafficLayer);
  }, [map, speeds, showTrafficLayer]);

  // One map marker per incident.
  useEffect(() => {
    if (!map) return;
    const els: Record<string, HTMLDivElement> = {};
    const markers = incidents.map((inc) => {
      const el = document.createElement('div');
      els[inc.id] = el;
      return new maplibregl.Marker({ element: el }).setLngLat([inc.lng, inc.lat]).addTo(map);
    });
    setMarkerEls(els);
    return () => markers.forEach((mk) => mk.remove());
  }, [map, incidents]);

  // Popup for the selected incident.
  useEffect(() => {
    if (!map || !selectedIncident) return;
    const popup = new maplibregl.Popup({ offset: 22, closeButton: false, maxWidth: '300px' })
      .setLngLat([selectedIncident.lng, selectedIncident.lat])
      .setDOMContent(popupElRef.current)
      .addTo(map);
    return () => {
      popup.remove();
    };
  }, [map, selectedIncident]);

  const handleZoomIn = () => map?.zoomIn();
  const handleZoomOut = () => map?.zoomOut();
  const handleRecenter = () => map?.easeTo({ center: [center.lng, center.lat], zoom: zoom - 1, bearing: 0, pitch: 0 });

  const inNyc = isInNyc(center.lat, center.lng);
  const haveSpeeds = !!speeds && speeds.links.length > 0;

  return (
    <div className="relative w-full h-full min-h-[460px] rounded-2xl overflow-hidden border border-white/10 shadow-2xl bg-slate-950/80 backdrop-blur-xl">
      <div
        id="marganetra-live-map"
        ref={containerRef}
        className="w-full h-full min-h-[460px] [&_.maplibregl-ctrl-bottom-right]:bottom-24! sm:[&_.maplibregl-ctrl-bottom-right]:bottom-12!"
        style={{ width: '100%', height: '100%' }}
      />

      {(mapError || !online) && (
        <div className="absolute inset-0 z-[5] flex items-center justify-center pointer-events-none">
          <div className="bg-slate-900/90 border border-slate-700/80 rounded-xl px-4 py-3 text-xs text-slate-300 shadow-xl">
            The map needs an internet connection. The alert list still works.
          </div>
        </div>
      )}

      {/* Map HUD buttons */}
      <div className="absolute top-16 sm:top-3.5 right-3.5 z-10 flex flex-col gap-1.5">
        <div className="bg-slate-900/90 backdrop-blur-xl border border-slate-700/80 rounded-xl flex flex-col overflow-hidden shadow-xl">
          <button
            id="map-zoom-in-btn"
            onClick={handleZoomIn}
            className="p-2 text-slate-300 hover:text-white hover:bg-slate-800 transition-colors border-b border-slate-800 cursor-pointer"
            title="Zoom In"
          >
            <ZoomIn className="w-4 h-4" />
          </button>
          <button
            id="map-zoom-out-btn"
            onClick={handleZoomOut}
            className="p-2 text-slate-300 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
            title="Zoom Out"
          >
            <ZoomOut className="w-4 h-4" />
          </button>
        </div>

        <button
          id="map-recenter-btn"
          onClick={handleRecenter}
          className="p-2 bg-slate-900/90 backdrop-blur-xl border border-slate-700/80 hover:border-amber-500/50 rounded-xl text-slate-300 hover:text-amber-400 shadow-xl transition-all cursor-pointer"
          title="Reset to City Center"
        >
          <Compass className="w-4 h-4" />
        </button>
      </div>

      {/* Incident pins */}
      {incidents.map((incident) => {
        const el = markerEls[incident.id];
        if (!el) return null;
        const isSelected = selectedIncident?.id === incident.id;
        const pinColor =
          incident.severity === 'critical' ? '#ef4444' : incident.severity === 'moderate' ? '#f59e0b' : '#38bdf8';
        el.style.zIndex = String(isSelected ? 999 : incident.severity === 'critical' ? 100 : 50);
        return createPortal(
          <div
            title={incident.title}
            onClick={(e) => {
              e.stopPropagation();
              onSelectIncident(incident);
            }}
            className={`group relative flex items-center justify-center transition-all duration-200 cursor-pointer ${
              isSelected ? 'scale-125' : 'hover:scale-115'
            }`}
          >
            <div
              className={`w-9 h-9 rounded-full flex items-center justify-center shadow-2xl border-2 transition-transform ${
                isSelected ? 'border-white ring-4 ring-white/40 animate-pulse' : 'border-slate-950 ring-1 ring-white/30'
              }`}
              style={{ backgroundColor: pinColor }}
            >
              {incident.type === 'accident' && <CarFront className="w-5 h-5 text-white stroke-[2.2]" />}
              {incident.type === 'road_closure' && <Ban className="w-5 h-5 text-white stroke-[2.2]" />}
              {incident.type === 'construction' && <Cone className="w-5 h-5 text-white stroke-[2.2]" />}
              {incident.type === 'hazard' && <AlertTriangle className="w-5 h-5 text-white stroke-[2.2]" />}
            </div>
            {isSelected && (
              <span className="absolute -bottom-1 w-3 h-1.5 rounded-full bg-white/90 shadow-md animate-ping" />
            )}
          </div>,
          el,
          incident.id
        );
      })}

      {/* Popup for the selected incident */}
      {selectedIncident &&
        createPortal(
          <div className="p-3 max-w-[280px] font-sans text-slate-900 leading-tight relative">
            <button
              type="button"
              onClick={() => onSelectIncident(null)}
              className="absolute top-1 right-1 text-slate-400 hover:text-slate-700 text-sm leading-none px-1 cursor-pointer"
              aria-label="Close"
            >
              ×
            </button>
            <div className="flex items-center justify-between gap-2 mb-2 pr-4">
              <span
                className={`text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-full tracking-wider ${
                  selectedIncident.severity === 'critical'
                    ? 'bg-rose-100 text-rose-700'
                    : selectedIncident.severity === 'moderate'
                    ? 'bg-amber-100 text-amber-800'
                    : 'bg-sky-100 text-sky-800'
                }`}
              >
                {INCIDENT_TYPE_LABELS[selectedIncident.type]}
              </span>
              <span className="text-[11px] font-bold text-rose-600">{selectedIncident.laneBlocked || 'Alert'}</span>
            </div>

            <h4 className="font-extrabold text-sm text-slate-950 mb-1 leading-snug">{selectedIncident.title}</h4>

            <div className="text-xs font-semibold text-amber-700 mb-1.5 flex items-center gap-1">
              <MapPin className="w-3 h-3 text-amber-600 shrink-0" />
              <span className="truncate">{selectedIncident.locationName}</span>
            </div>

            <p className="text-xs text-slate-600 mb-2.5 leading-relaxed">{selectedIncident.description}</p>

            <div className="flex items-center justify-between pt-2 border-t border-slate-200 text-[11px] text-slate-500">
              <span className="flex items-center gap-1">
                <Clock className="w-3 h-3 text-slate-400" />
                {selectedIncident.estimatedClearance || 'Assessing'}
              </span>
              <span className="flex items-center gap-1 font-semibold text-slate-700">
                <ThumbsUp className="w-3 h-3 text-blue-500" />
                {selectedIncident.upvotes}
              </span>
            </div>
          </div>,
          popupElRef.current
        )}

      {/* Top Left Floating Map HUD Controls */}
      <div className="absolute top-3.5 left-3.5 z-10 flex items-center gap-2">
        <div className="flex items-center bg-slate-900/90 backdrop-blur-xl border border-slate-700/80 rounded-xl p-1 shadow-xl">
          <button
            onClick={() => setMapStyleType('dark')}
            className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
              mapStyleType === 'dark'
                ? 'bg-amber-300 text-slate-950 shadow-md shadow-amber-500/20'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            Night Radar
          </button>
          <button
            onClick={() => setMapStyleType('roadmap')}
            className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
              mapStyleType === 'roadmap'
                ? 'bg-amber-300 text-slate-950 shadow-md shadow-amber-500/20'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            Roads
          </button>
          <button
            onClick={() => setMapStyleType('hybrid')}
            className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
              mapStyleType === 'hybrid'
                ? 'bg-amber-300 text-slate-950 shadow-md shadow-amber-500/20'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            Satellite
          </button>
        </div>

        {onToggleTrafficLayer && (
          <button
            onClick={onToggleTrafficLayer}
            title="Live road speeds from NYC DOT (New York City only)"
            className={`px-3 py-1.5 rounded-xl border text-xs font-bold flex items-center gap-1.5 backdrop-blur-xl shadow-xl transition-all cursor-pointer ${
              showTrafficLayer
                ? 'bg-emerald-500/20 border-emerald-400/40 text-emerald-300'
                : 'bg-slate-900/90 border-slate-700/80 text-slate-400 hover:text-slate-200'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            <span>Traffic Flow</span>
          </button>
        )}
      </div>

      {/* Bottom Floating Legend Bar */}
      <div className="absolute bottom-3 left-3 right-3 sm:right-auto z-10 bg-slate-900/90 backdrop-blur-xl border border-slate-700/80 rounded-xl px-3 py-2 shadow-2xl flex flex-wrap items-center gap-3 text-xs">
        <div className="flex items-center gap-1.5 font-bold text-slate-300 text-[11px] uppercase tracking-wider">
          <span className="w-2 h-2 rounded-full bg-amber-400 animate-pulse" />
          Live Radar:
        </div>

        <div className="flex items-center gap-1.5 text-slate-300">
          <span className="w-3 h-3 rounded-full bg-rose-500 ring-2 ring-rose-500/40 inline-block" />
          <span className="text-[11px] font-medium">Severe</span>
        </div>

        <div className="flex items-center gap-1.5 text-slate-300">
          <span className="w-3 h-3 rounded-full bg-amber-500 ring-2 ring-amber-500/40 inline-block" />
          <span className="text-[11px] font-medium">Moderate</span>
        </div>

        <div className="flex items-center gap-1.5 text-slate-300">
          <span className="w-3 h-3 rounded-full bg-sky-400 ring-2 ring-sky-400/40 inline-block" />
          <span className="text-[11px] font-medium">Minor</span>
        </div>

        {showTrafficLayer && (
          <div className={`${inNyc ? 'flex' : 'hidden'} md:flex flex-wrap items-center gap-2 pl-2 border-l border-slate-800 text-[11px] text-slate-400`}>
            <span>Speed:</span>
            <span className="text-emerald-400 font-bold">Fast</span>
            <span className="text-amber-400 font-bold">Slow</span>
            <span className="text-rose-500 font-bold">Stop</span>
            <span className="text-slate-300">
              {speedsFailed
                ? '· live speeds unavailable right now'
                : haveSpeeds
                ? `· New York City only${inNyc ? '' : ' (open New York)'} · last reading ${formatAsOf(speeds!.asOf)}, New York time${isStale(speeds!.asOf, new Date()) ? ' (old: the feed has stopped)' : ''}`
                : '· loading New York City speeds…'}
            </span>
          </div>
        )}
      </div>
    </div>
  );
};
