// Every screen has its own address, so a reload or a shared link opens the same screen.
// cloudflare/routes.js lists the same paths for the Worker and public/sitemap.xml the same pages
// (tests/routes.test.ts fails if the three differ).
import { useSyncExternalStore } from 'react';

export const DASHBOARD_TABS = {
  overview: '/dashboard',
  'trained-models': '/dashboard/how-forecasts-work',
  roads: '/dashboard/roads',
  topology: '/dashboard/topology',
  forecast: '/dashboard/predictor',
  spillback: '/dashboard/spillback',
  diversion: '/dashboard/diversion',
  emergency: '/dashboard/green-wave',
  infrastructure: '/dashboard/infrastructure',
  resilience: '/dashboard/resilience',
  weekly: '/dashboard/weekly',
} as const;
export type DashboardTab = keyof typeof DASHBOARD_TABS;

export const PATHS = {
  home: '/',
  radar: '/radar',
  globe: '/globe',
  'bay-area': '/bay-area-forecast',
  about: '/about',
  privacy: '/privacy',
  data: '/your-data',
  ...Object.fromEntries(Object.entries(DASHBOARD_TABS).map(([tab, path]) => [`dashboard:${tab}`, path])),
} as Record<string, string>;
export type Page = string;

const TITLES: Record<string, [string, string]> = {
  home: ['MargaNetra: traffic maps, forecasts and a planning demo', 'Street map with traffic alerts, live New York road speeds, a 3D globe of typical traffic, a graph neural network forecast for Bay Area sensors, and a planning demo city.'],
  radar: ['Live Radar', 'Street map with your traffic alerts and live New York City road speeds.'],
  globe: ['3D Globe', 'How busy a place usually is at this hour, with weather and nearby main roads.'],
  'bay-area': ['Bay Area sensor forecast', 'A graph neural network trained on PEMS-BAY forecasts speeds at 325 freeway sensors, replayed on a recorded test day.'],
  about: ['About MargaNetra', 'What is real, what is a demo, where each result comes from and how well the models do.'],
  privacy: ['Privacy', 'What MargaNetra keeps in your browser and which public services it asks.'],
  data: ['Your data', 'See, download or delete everything MargaNetra keeps in this browser.'],
  'dashboard:overview': ['Neura-X demo city', 'Control-room dashboard on a made-up city network, for practising traffic planning.'],
  'dashboard:trained-models': ['How forecasts work', 'Test results of the New York speed forecast and slowdown alert next to simple guesses.'],
  'dashboard:roads': ['Roads directory', 'The 436 roads of the demo city with their state.'],
  'dashboard:topology': ['3D topology', 'The roads and junctions of the demo city, drawn in 3D.'],
  'dashboard:forecast': ['Traffic Predictor', 'Speed 15 to 60 minutes ahead for a demo city road.'],
  'dashboard:spillback': ['Queue spread', 'How a queue spreads back through the demo city, by a simple formula.'],
  'dashboard:diversion': ['Detours', 'Detour options in the demo city, by a simple formula.'],
  'dashboard:emergency': ['Green wave', 'Practice ambulance green wave in the demo city. Nothing is sent.'],
  'dashboard:infrastructure': ['Road upgrades', 'Demo road upgrade ideas ranked by time saved for the cost.'],
  'dashboard:resilience': ['Road closure test', 'What happens in the demo city if a key road closes.'],
  'dashboard:weekly': ['Weekly patterns', 'How traffic changes across the week in the demo city.'],
};

const BY_PATH = new Map(Object.entries(PATHS).map(([page, path]) => [path, page]));

/** The screen at a path (a trailing slash is allowed), or null for an unknown path. */
export function pageOf(pathname: string): Page | null {
  const p = pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname;
  return BY_PATH.get(p || '/') ?? null;
}

export function titleOf(pathname: string): string {
  const page = pageOf(pathname);
  if (page === 'home') return TITLES.home[0];
  return `${page ? TITLES[page][0] : 'Page not found'} · MargaNetra`;
}

export function descriptionOf(pathname: string): string {
  const page = pageOf(pathname);
  return page ? TITLES[page][1] : 'There is nothing at this address.';
}

export const ALL_PAGES = Object.keys(PATHS);

const listeners = new Set<() => void>();
const subscribe = (cb: () => void) => {
  listeners.add(cb);
  window.addEventListener('popstate', cb);
  return () => {
    listeners.delete(cb);
    window.removeEventListener('popstate', cb);
  };
};

/** Go to another screen without reloading the page. */
export function navigate(path: string) {
  if (path === location.pathname) return;
  history.pushState(null, '', path);
  window.scrollTo(0, 0);
  listeners.forEach((l) => l());
}

export function usePath(): string {
  return useSyncExternalStore(subscribe, () => location.pathname);
}

/** A plain link that changes the screen without a reload (and still works with a middle click). */
export function linkProps(path: string) {
  return {
    href: path,
    onClick: (e: { preventDefault(): void; metaKey: boolean; ctrlKey: boolean; shiftKey: boolean; button?: number }) => {
      if (e.metaKey || e.ctrlKey || e.shiftKey || (e.button ?? 0) !== 0) return;
      e.preventDefault();
      navigate(path);
    },
  };
}
