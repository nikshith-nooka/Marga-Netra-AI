// Offline cache for MargaNetra. Registered in production only (src/main.tsx).
// - The build (vite.config.ts, offlineShell) puts the app shell list in PRECACHE: the page, every hashed JS/CSS/font
//   file, the Bay Area model, the globe pictures and the posters. They are cached on install, so every screen opens
//   offline after the first visit. The background videos are left out (8 MB, and played by byte ranges); offline the
//   poster shows instead.
// - Maps, live New York speeds, weather and place search come from other sites and need the internet.
// - A new build changes this file; the new worker takes over at once and the old cache is removed.
const PRECACHE = self.__PRECACHE || [];
const SHELL = `marganetra-${self.__VERSION || 'dev'}`;

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(SHELL).then((c) => c.addAll(PRECACHE)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k.startsWith('marganetra-') && k !== SHELL).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin || req.headers.has('range')) return;
  // Every screen is the same page. Network first, so a reload online gets the newest version (and the Worker's
  // 404 status for unknown addresses); the cached page when offline.
  if (req.mode === 'navigate') {
    e.respondWith(fetch(req).catch(() => caches.match('/', { cacheName: SHELL }).then((hit) => hit || Response.error())));
    return;
  }
  // ignoreVary: module scripts send an Origin header the install-time request did not, and the server may say Vary.
  e.respondWith(caches.match(req, { cacheName: SHELL, ignoreVary: true }).then((hit) => hit || fetch(req)));
});
