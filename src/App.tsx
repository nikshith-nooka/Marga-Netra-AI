import React, { lazy, Suspense, useState, useRef, useEffect } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Upload,
  AlertCircle,
  X,
  CheckCircle2,
  Sparkles,
  Car,
  Globe,
  Play,
  Radio,
  Navigation2
} from 'lucide-react';
import { IntroAnimation } from './components/IntroAnimation';
import { AboutPage, DataPage, NotFoundPage, PrivacyPage } from './components/SitePages';
import { OfflineBanner, ThemeToggle } from './components/ui';
import { DashboardTab, descriptionOf, linkProps, navigate, pageOf, PATHS, titleOf, usePath } from './pages';
import { INITIAL_INCIDENTS } from './mockData';
import { TrafficIncident } from './types';
import { addFeedback, listReports, saveReport } from './services/localStore';
import { geocodeLocation } from './services/trafficService';

// The map, globe, charts and demo city are large; each loads when its screen is first opened, so the home page and
// the plain pages start quickly (Lighthouse mobile).
const GlobePage = lazy(() => import('./components/GlobePage').then((m) => ({ default: m.GlobePage })));
const LiveRadarPage = lazy(() => import('./components/LiveRadarPage').then((m) => ({ default: m.LiveRadarPage })));
const NeuraXDashboard = lazy(() => import('./components/neurax/NeuraXDashboard').then((m) => ({ default: m.NeuraXDashboard })));
const BayAreaForecast = lazy(() => import('./components/BayAreaForecast').then((m) => ({ default: m.BayAreaForecast })));
const Loading = () => <p role="status" className="absolute inset-0 z-40 grid place-items-center bg-black text-sm text-snow">Loading…</p>;

const gpsText = (c: { lat: number; lng: number }) => `GPS (${c.lat.toFixed(4)}, ${c.lng.toFixed(4)})`;

export default function App() {
  const videoRef = useRef<HTMLVideoElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const path = usePath();
  const page = pageOf(path);
  // The intro plays on the home page only, so deep links open their screen straight away.
  const [showIntro, setShowIntro] = useState<boolean>(() => location.pathname === '/');
  const [radarCoords, setRadarCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [radarCityName, setRadarCityName] = useState<string | null>(null);
  const [incidents, setIncidents] = useState<TrafficIncident[]>(INITIAL_INCIDENTS);

  const [videoSrc, setVideoSrc] = useState<string>('/pexels-traffic.mp4');
  const [videoPoster, setVideoPoster] = useState<string>('/pexels-poster.jpg');
  const [customVideoName, setCustomVideoName] = useState<string | null>(null);

  // Reports you made earlier on this device come back first.
  useEffect(() => {
    listReports()
      .then((saved) => saved.length && setIncidents((prev) => [...saved, ...prev.filter((p) => !saved.some((s) => s.id === p.id))]))
      .catch(() => {});
  }, []);

  useEffect(() => {
    document.title = titleOf(path);
    document.querySelector('meta[name="description"]')?.setAttribute('content', descriptionOf(path));
  }, [path]);

  // Modal state for incident reporting
  const [isReportOpen, setIsReportOpen] = useState(false);
  const [reportType, setReportType] = useState<'accident' | 'road_closure' | 'hazard'>('accident');
  const [reportTitle, setReportTitle] = useState('');
  const [reportLocation, setReportLocation] = useState('');
  const [reportDetails, setReportDetails] = useState('');
  const [isSubmitted, setIsSubmitted] = useState(false);
  // Shown inside the form: a toast would sit under the form's dimmed backdrop and go unread.
  const [reportError, setReportError] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Autoplay video on mount or when source changes
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    video.muted = true;
    const playPromise = video.play();
    if (playPromise !== undefined) {
      playPromise.catch((err) => {
        console.log('Video autoplay:', err);
      });
    }
  }, [videoSrc]);

  // A new message restarts the timer, so an older message's timer never hides a newer one early.
  const toastTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const showToast = React.useCallback((msg: string) => {
    setToastMessage(msg);
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToastMessage(null), 3500);
  }, []);

  // Show the visitor's own video. It is played from their device and never uploaded.
  const showVideo = (file: File | undefined) => {
    if (file && !file.type.startsWith('video/')) {
      showToast('That is not a video file.');
    } else if (file) {
      if (videoSrc.startsWith('blob:')) URL.revokeObjectURL(videoSrc);
      const objectUrl = URL.createObjectURL(file);
      setVideoSrc(objectUrl);
      setVideoPoster('');
      setCustomVideoName(file.name);
      showToast(`Loaded video: ${file.name}`);
      setTimeout(() => {
        videoRef.current?.play().catch(() => {});
      }, 100);
    }
  };

  // Drag and drop video file onto the screen
  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    showVideo(e.dataTransfer.files?.[0]);
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
  };

  // Handle incident report submit
  const handleReportSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reportTitle.trim() || !reportLocation.trim()) return;
    setReportError(null);

    // Pin the clicked spot, unless the person replaced its coordinates with a place of their own.
    let coords = radarCoords && reportLocation.trim() === gpsText(radarCoords) ? radarCoords : null;
    if (!coords) {
      try {
        const g = await geocodeLocation(reportLocation);
        coords = { lat: g.lat, lng: g.lng };
      } catch {
        setReportError('Could not find that place. Close this form and click the map where it happened.');
        return;
      }
    }

    setIsSubmitted(true);
    const newIncident: TrafficIncident = {
      id: `inc-user-${Date.now()}`,
      type: reportType,
      title: reportTitle.trim(),
      description: reportDetails.trim() || 'Reported from the Live Radar.',
      locationName: reportLocation.trim(),
      lat: coords.lat,
      lng: coords.lng,
      severity: reportType === 'accident' ? 'critical' : reportType === 'road_closure' ? 'moderate' : 'minor',
      reportedAt: new Date().toISOString(),
      reportedBy: 'You',
      upvotes: 1,
      verified: false,
      laneBlocked: 'Reported by you',
      estimatedClearance: 'Not known yet',
      tags: ['Your report', 'Saved on this device']
    };
    const saved = await saveReport(newIncident).then(() => true, () => false);
    if (!saved) newIncident.tags = ['Your report'];

    setTimeout(() => {
      setIncidents((prev) => [newIncident, ...prev]);
      setIsSubmitted(false);
      setIsReportOpen(false);
      setReportTitle('');
      setReportLocation('');
      setReportDetails('');
      showToast(saved ? 'Alert added to the Live Radar and saved on this device.' : 'Alert added, but this browser did not let us save it. It will be gone after a reload.');
    }, 900);
  };

  return (
    <div
      id="marganetra-home"
      onDrop={handleDrop}
      onDragOver={handleDragOver}
      className="relative w-screen h-screen overflow-hidden bg-black select-none font-sans"
    >
      {/* Hidden File Input for video selection */}
      <input
        type="file"
        ref={fileInputRef}
        accept="video/*"
        onChange={(e) => showVideo(e.target.files?.[0])}
        className="hidden"
        id="video-file-input"
      />

      {/* ADVANCED GRAPHICAL INTRO ANIMATION */}
      <AnimatePresence>
        {showIntro && (
          <IntroAnimation
            onComplete={() => {
              setShowIntro(false);
              showToast('Welcome to MargaNetra');
            }}
          />
        )}
      </AnimatePresence>

      {/* SCREENS: one per address (src/pages.ts) */}
      <Suspense fallback={<Loading />}>
      {page === null ? (
        <div className="absolute inset-0 z-40 overflow-y-auto"><NotFoundPage /></div>
      ) : page === 'about' || page === 'privacy' || page === 'data' || page === 'bay-area' ? (
        <div className="absolute inset-0 z-40 overflow-y-auto">
          {page === 'about' ? <AboutPage /> : page === 'privacy' ? <PrivacyPage /> : page === 'data' ? <DataPage /> : <BayAreaForecast />}
        </div>
      ) : page.startsWith('dashboard:') ? (
        <div className="absolute inset-0 w-full h-full z-40 bg-slate-100 flex flex-col overflow-hidden">
          <NeuraXDashboard
            activeTab={page.slice('dashboard:'.length) as DashboardTab}
            onSwitchToCCTV={() => navigate('/')}
            onSwitchToRadar={() => navigate(PATHS.radar)}
            onSwitchToGlobe={() => navigate(PATHS.globe)}
          />
        </div>
      ) : page === 'globe' ? (
        <GlobePage
          onBack={() => navigate('/')}
          onOpenMap={(coords, name) => {
            setRadarCoords(coords);
            setRadarCityName(name || null);
            navigate(PATHS.radar);
            showToast(`Opened the Live Radar at ${name || 'this place'}`);
          }}
          onOpenNeuraX={() => navigate(PATHS['dashboard:overview'])}
        />
      ) : page === 'radar' ? (
        <LiveRadarPage
          incidents={incidents}
          initialCoords={radarCoords}
          initialCityName={radarCityName}
          onBack={() => navigate('/')}
          onOpenGlobe={() => navigate(PATHS.globe)}
          onOpenNeuraX={() => navigate(PATHS['dashboard:overview'])}
          onOpenReportModal={(prefillCoords) => {
            if (prefillCoords) {
              setRadarCoords(prefillCoords);
              setReportLocation(gpsText(prefillCoords));
            }
            setIsReportOpen(true);
          }}
          onUpvoteIncident={(id, e) => {
            e.stopPropagation();
            setIncidents((prev) =>
              prev.map((inc) => (inc.id === id ? { ...inc, upvotes: inc.upvotes + 1 } : inc))
            );
            addFeedback({ kind: 'confirm_incident', target: id, value: 'confirmed' }).then(
              () => showToast('Thanks, your confirmation is saved on this device.'),
              () => showToast('This browser did not let us save your confirmation.')
            );
          }}
          onReplayIntro={() => setShowIntro(true)}
        />
      ) : (
        <>
          {/* FULLSCREEN BACKGROUND VIDEO (PREVIOUS APPLICATION CORE) */}
          <video
            ref={videoRef}
            id="hero-background-video"
            key={videoSrc}
            autoPlay
            loop
            muted
            playsInline
            poster={videoPoster}
            className="absolute inset-0 w-full h-full object-cover z-0"
          >
            <source
              src={videoSrc}
              type="video/mp4"
              onError={() => videoSrc.startsWith('blob:') && showToast(`${customVideoName ?? 'That video'} could not be played, so the stock video is showing.`)}
            />
            <source src="/pexels-traffic.mp4" type="video/mp4" />
            <source src="/traffic-bg.webm" type="video/webm" />
          </video>

          {/* Soft top ambient tint to preserve contrast without obscuring the background */}
          <div className="absolute inset-x-0 top-0 h-24 bg-gradient-to-b from-black/35 via-black/15 to-transparent pointer-events-none z-10" />

          {/* Navigation bar over the video: fixed light-on-dark colours in both themes. */}
          <header className="absolute top-3 sm:top-5 inset-x-3 sm:inset-x-6 z-30 flex justify-center">
            <nav aria-label="Main" className="w-full max-w-5xl bg-black/55 backdrop-blur-md rounded-lg p-1.5 flex flex-wrap items-center justify-between gap-1.5 border border-snow/25 text-snow">
              <button
                id="nav-home-btn"
                onClick={() => {
                  setShowIntro(true);
                  setVideoSrc('/pexels-traffic.mp4');
                  setCustomVideoName(null);
                }}
                className="flex items-center gap-2 pl-1 pr-2 py-1 rounded-md hover:bg-snow/15"
                title="MargaNetra (click to replay the intro)"
              >
                <span className="w-8 h-8 rounded-full bg-snow grid place-items-center"><Car className="w-4 h-4 text-[#9A5B00]" aria-hidden="true" /></span>
                <span className="text-sm sm:text-base font-bold">MargaNetra</span>
              </button>
              <div className="flex flex-wrap items-center gap-1">
                {([
                  ['Demo city', PATHS['dashboard:overview'], Sparkles],
                  ['Live Radar', PATHS.radar, Radio],
                  ['3D Globe', PATHS.globe, Globe],
                  ['Bay Area forecast', PATHS['bay-area'], Navigation2],
                  ['About', PATHS.about, null],
                ] as const).map(([label, to, Icon]) => (
                  <a key={to} {...linkProps(to)} className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs sm:text-sm font-semibold hover:bg-snow/15">
                    {Icon && <Icon className="w-3.5 h-3.5 text-[#FF9B0B]" aria-hidden="true" />}
                    {label}
                  </a>
                ))}
                <ThemeToggle onDark />
              </div>
            </nav>
          </header>
        </>
      )}
      </Suspense>

      <OfflineBanner />

      {/* FLOATING TOAST NOTIFICATION */}
      {toastMessage && (
        <div role="status" className="absolute bottom-6 sm:bottom-auto sm:top-22 right-4 sm:right-8 z-50 flex items-center gap-2 px-4 py-2.5 bg-black/80 backdrop-blur-xl border border-snow/25 rounded-lg shadow-2xl text-xs font-bold text-snow animate-in fade-in duration-200">
          <Sparkles className="w-4 h-4 text-amber-400" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* REPORT INCIDENT MODAL - Clean Light Theme */}
      {isReportOpen && (
        <div
          id="report-incident-modal"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm animate-in fade-in duration-200"
        >
          <div className="relative w-full max-w-md bg-white border border-slate-200 rounded-3xl p-6 shadow-2xl text-slate-900">
            {/* Close button */}
            <button
              aria-label="Close"
              onClick={() => { setIsReportOpen(false); setReportError(null); }}
              className="absolute top-5 right-5 p-1.5 rounded-full bg-slate-100 text-slate-400 hover:text-slate-800 transition-colors"
            >
              <X className="w-4 h-4" />
            </button>

            {isSubmitted ? (
              <div className="py-8 flex flex-col items-center justify-center text-center">
                <CheckCircle2 className="w-12 h-12 text-emerald-600 mb-3 animate-bounce" />
                <h3 className="text-lg font-bold text-slate-900">Alert Saved</h3>
                <p className="text-xs text-slate-500 mt-1">Added to the Live Radar.</p>
              </div>
            ) : (
              <form onSubmit={handleReportSubmit} className="space-y-4">
                <div>
                  <h3 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
                    <AlertCircle className="w-5 h-5 text-rose-600" />
                    Report Traffic Incident
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Mark an accident, closure or hazard on the map. It is saved on this device.
                  </p>
                </div>

                {/* Incident Type */}
                <div className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => setReportType('accident')}
                    className={`py-2 px-2 rounded-xl text-xs font-bold border transition-all ${
                      reportType === 'accident'
                        ? 'bg-rose-50 text-rose-700 border-rose-400 shadow-xs'
                        : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    Accident
                  </button>
                  <button
                    type="button"
                    onClick={() => setReportType('road_closure')}
                    className={`py-2 px-2 rounded-xl text-xs font-bold border transition-all ${
                      reportType === 'road_closure'
                        ? 'bg-amber-50 text-amber-800 border-amber-400 shadow-xs'
                        : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    Closure
                  </button>
                  <button
                    type="button"
                    onClick={() => setReportType('hazard')}
                    className={`py-2 px-2 rounded-xl text-xs font-bold border transition-all ${
                      reportType === 'hazard'
                        ? 'bg-blue-50 text-blue-700 border-blue-400 shadow-xs'
                        : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    Hazard
                  </button>
                </div>

                {/* Location Input */}
                <div>
                  <label htmlFor="report-location" className="block text-[11px] font-bold text-slate-700 mb-1">
                    Location / Highway Name
                  </label>
                  <input
                    id="report-location"
                    type="text"
                    required
                    placeholder="e.g., National Highway 44 near Toll Plaza"
                    value={reportLocation}
                    maxLength={120}
                    aria-describedby={reportError ? 'report-error' : undefined}
                    onChange={(e) => { setReportLocation(e.target.value); setReportError(null); }}
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 placeholder-slate-400 focus:outline-none focus:border-blue-600 focus:bg-white transition-all"
                  />
                </div>

                {/* Title */}
                <div>
                  <label htmlFor="report-title" className="block text-[11px] font-bold text-slate-700 mb-1">
                    Short Summary
                  </label>
                  <input
                    id="report-title"
                    type="text"
                    required
                    placeholder="e.g., 2-Vehicle Collision blocking right lane"
                    value={reportTitle}
                    maxLength={120}
                    onChange={(e) => setReportTitle(e.target.value)}
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 placeholder-slate-400 focus:outline-none focus:border-blue-600 focus:bg-white transition-all"
                  />
                </div>

                {/* Details */}
                <div>
                  <label htmlFor="report-details" className="block text-[11px] font-bold text-slate-700 mb-1">
                    Additional Details (Optional)
                  </label>
                  <textarea
                    id="report-details"
                    rows={2}
                    placeholder="e.g., Traffic slow, emergency assistance dispatched."
                    value={reportDetails}
                    maxLength={500}
                    onChange={(e) => setReportDetails(e.target.value)}
                    className="w-full px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 placeholder-slate-400 focus:outline-none focus:border-blue-600 focus:bg-white transition-all resize-none"
                  />
                </div>

                {reportError && (
                  <p id="report-error" role="alert" className="flex items-start gap-1.5 text-xs font-semibold text-rose-700">
                    <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                    {reportError}
                  </p>
                )}

                {/* Submit button */}
                <button
                  type="submit"
                  className="w-full py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold shadow-md transition-all active:scale-95"
                >
                  Save Alert
                </button>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
