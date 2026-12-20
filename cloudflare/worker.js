// Serves the static site. Cloudflare refuses files over 25 MiB, so the build script stores those in parts
// (BIG lists them) and this joins the parts again when one is requested.
import BIG from './big.json';
import HEADERS from './headers.json';
import { isAppPath } from './routes.js';

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    // The old hyphenated address keeps working, but sends people to the one address.
    if (url.hostname === 'marga-netra.nikshith.cv') return Response.redirect(`https://marganetra.nikshith.cv${url.pathname}${url.search}`, 301);
    // The Worker runs first (so the redirect above covers every path); files that exist are served as they are.
    if (!BIG[url.pathname] && !url.pathname.startsWith('/api/')) {
      const file = await env.ASSETS.fetch(request);
      if (file.status !== 404) return file;
    }
    const big = BIG[url.pathname];
    if (big) {
      if (request.method !== 'GET' && request.method !== 'HEAD') return new Response(null, { status: 405 });
      const headers = { ...HEADERS, 'Content-Type': big.type, ETag: big.etag, 'Cache-Control': big.cache };
      if (request.headers.get('If-None-Match')?.includes(big.etag)) return new Response(null, { status: 304, headers });
      if (request.method === 'HEAD') return new Response(null, { headers: { ...headers, 'Content-Length': String(big.size) } });
      const { readable, writable } = new FixedLengthStream(big.size);
      const part = i => env.ASSETS.fetch(new URL(`${url.pathname}.part${i}`, url));
      const first = await part(0);
      if (!first.ok) return new Response('Not available', { status: 502 });
      (async () => {
        for (let i = 0; i < big.parts; i++) {
          const res = i ? await part(i) : first;
          if (!res.ok) throw new Error(`part ${i}: ${res.status}`);
          await res.body.pipeTo(writable, { preventClose: true });
        }
        await writable.close();
      })().catch(e => writable.abort(e).catch(() => {}));
      return new Response(readable, { headers });
    }
    if (url.pathname.startsWith('/api/')) return new Response('Not found', { status: 404, headers: HEADERS });
    // Only paths with no file get here. A missing file must be a 404 (the service worker would keep the app's page as that
    // file); anything else is a screen of the app or the not-found page.
    if (/\.[^/]*$/.test(url.pathname)) return new Response('Not found', { status: 404, headers: HEADERS });
    const app = await env.ASSETS.fetch(new Request(new URL('/', url), request));
    if (isAppPath(url.pathname)) return app;
    // An unknown address (including /admin and /login: there are no accounts): the app's page, which shows
    // "nothing on this page", with a real 404 status. no-transform keeps Cloudflare from adding its analytics script.
    const notFound = new Headers(app.headers);
    notFound.set('Cache-Control', 'no-store, no-transform');
    return new Response(app.body, { status: 404, headers: notFound });
  },
};
