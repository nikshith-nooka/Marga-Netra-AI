// Turns dist/ into a Cloudflare Workers static site in .cloudflare/ (gitignored). See README.md in this folder.
// Cloudflare refuses files over 25 MiB, so bigger ones are stored in parts and worker.js joins them when asked for.
import { cpSync, existsSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { extname, join, relative, resolve } from 'node:path';

const NAME = 'marga-netra';
const DOMAIN = 'nikshith.cv';
// marganetra.nikshith.cv is the address; the Worker also answers the hyphenated one and sends it there (301).
const HOSTS = [`marganetra.${DOMAIN}`, `marga-netra.${DOMAIN}`];
const root = resolve(import.meta.dirname, '..');
const dist = join(root, 'dist');
// Hashes of the <style> tags the globe libraries add (see vite.config.ts); no other inline <style> is allowed.
const styleHashes = JSON.parse(readFileSync(join(dist, 'csp-style-hashes.json'), 'utf8'));
const headers = {
  'X-Content-Type-Options': 'nosniff',
  'Strict-Transport-Security': 'max-age=31536000',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'X-Frame-Options': 'SAMEORIGIN',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=(), usb=()',
  // The app only talks to this site and the public, keyless services it names in the README (Privacy).
  // blob: is how the map starts its worker. React, the map and the charts set styles through the DOM, which CSP does
  // not restrict, so no 'unsafe-inline' is needed for styles (ZAP 10055).
  'Content-Security-Policy': [
    "default-src 'self'",
    "script-src 'self'",
    "worker-src 'self' blob:",
    `style-src 'self' ${styleHashes.join(' ')}`,
    "img-src 'self' data: blob: https://tiles.openfreemap.org https://tiles.maps.eox.at",
    "font-src 'self' data: https://tiles.openfreemap.org",
    "connect-src 'self' data: blob: https://tiles.openfreemap.org https://tiles.maps.eox.at https://data.cityofnewyork.us https://api.open-meteo.com https://nominatim.openstreetmap.org https://overpass-api.de https://overpass.kumi.systems",
    "media-src 'self' blob:",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'self'",
  ].join('; '),
};

const out = join(root, '.cloudflare');
const site = join(out, 'public');
const PART = 24 * 1024 * 1024;
const TYPES = { '.wasm': 'application/wasm', '.onnx': 'application/octet-stream' };
const REVALIDATE = 'public, max-age=0, must-revalidate';
const FOREVER = 'public, max-age=31536000, immutable';

if (!existsSync(join(dist, 'index.html'))) throw new Error('No dist/index.html: build the app first.');
const html = readFileSync(join(dist, 'index.html'), 'utf8');
if (!/["']\/assets\//.test(html)) throw new Error('dist/ was built for a sub-path. Build again without BASE_PATH.');

rmSync(out, { recursive: true, force: true });
cpSync(dist, site, { recursive: true });
rmSync(join(site, 'csp-style-hashes.json'));

const big = {};
for (const entry of readdirSync(site, { recursive: true, withFileTypes: true })) {
  const file = join(entry.parentPath, entry.name);
  if (!entry.isFile() || statSync(file).size <= PART) continue;
  const type = TYPES[extname(file)];
  if (!type) throw new Error(`${file} is over 24 MiB: add its content type to TYPES.`);
  const data = readFileSync(file);
  const path = `/${relative(site, file)}`;
  const parts = Math.ceil(data.length / PART);
  for (let i = 0; i < parts; i++) writeFileSync(`${file}.part${i}`, data.subarray(i * PART, (i + 1) * PART));
  rmSync(file);
  big[path] = { parts, size: data.length, type, etag: `"${createHash('sha256').update(data).digest('hex').slice(0, 32)}"`, cache: path.startsWith('/assets/') ? FOREVER : REVALIDATE };
}

// no-transform on pages: stops Cloudflare adding its analytics script to them.
const cacheRule = (dir, value) => `\n/${dir}/*\n  ! Cache-Control\n  Cache-Control: ${value}\n`;
const dirs = readdirSync(site, { withFileTypes: true }).filter(d => d.isDirectory()).map(d => d.name);
writeFileSync(join(site, '_headers'), `/*\n  Cache-Control: ${REVALIDATE}, no-transform\n`
  + Object.entries(headers).map(([k, v]) => `  ${k}: ${v}\n`).join('')
  + dirs.map(d => cacheRule(d, d === 'assets' ? FOREVER : REVALIDATE)).join(''));

writeFileSync(join(out, 'big.json'), JSON.stringify(big));
writeFileSync(join(out, 'headers.json'), JSON.stringify(headers));
cpSync(join(import.meta.dirname, 'worker.js'), join(out, 'worker.js'));
cpSync(join(import.meta.dirname, 'routes.js'), join(out, 'routes.js'));
writeFileSync(join(out, 'wrangler.json'), JSON.stringify({
  name: `nikshith-${NAME}`,
  main: 'worker.js',
  compatibility_date: '2026-12-01',
  workers_dev: true,
  preview_urls: false,
  send_metrics: false,
  // A Workers custom domain (Cloudflare adds its DNS record), plus a route for the same host: the zone has a
  // wildcard route *.nikshith.cv/* for the portfolio, and a route beats a custom domain, so this more specific
  // route is what sends the host to this Worker.
  // marganetra.nikshith.cv already has its own DNS record (from the first version), so it uses a route only.
  routes: [{ pattern: `${HOSTS[0]}/*`, zone_name: DOMAIN }, { pattern: HOSTS[1], custom_domain: true }, { pattern: `${HOSTS[1]}/*`, zone_name: DOMAIN }],
  assets: { directory: './public', binding: 'ASSETS', not_found_handling: 'none', run_worker_first: true },
}, null, 2));
console.log(`.cloudflare/ is ready for ${HOSTS.join(' and ')}. Split files: ${Object.keys(big).join(', ') || 'none'}`);
