// The app's screens. Any other path that isn't a file answers 404 (with the app's not-found page).
// Same list as src/pages.ts and public/sitemap.xml; tests/routes.test.ts fails if they differ.
export const APP_PATHS = [
  '/', '/radar', '/globe', '/bay-area-forecast', '/about', '/privacy', '/your-data',
  '/dashboard', '/dashboard/how-forecasts-work', '/dashboard/roads', '/dashboard/topology', '/dashboard/predictor',
  '/dashboard/spillback', '/dashboard/diversion', '/dashboard/green-wave', '/dashboard/infrastructure',
  '/dashboard/resilience', '/dashboard/weekly',
];

const SET = new Set(APP_PATHS);
/** True for a screen of the app (a trailing slash is allowed). */
export const isAppPath = (pathname) => SET.has(pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname);
