import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import path from 'path';
import type { Plugin } from 'vite';
import {defineConfig} from 'vitest/config';

// The globe libraries (globe.gl, float-tooltip, three-render-objects) each add one small <style> tag. So the live
// Content-Security-Policy can drop style-src 'unsafe-inline', the build lists their SHA-256 hashes in
// csp-style-hashes.json; cloudflare/prepare.mjs puts them in the policy and leaves the file out of the site.
const cspStyleHashes = (): Plugin => {
  const hashes = new Set<string>();
  return {
    name: 'csp-style-hashes',
    apply: 'build',
    transform(code, id) {
      if (!id.includes('node_modules')) return;
      // styleInject puts the <style> tag in the page empty and adds the text after, so the empty text is allowed too.
      for (const m of code.matchAll(/var css_\w+ = ("(?:[^"\\]|\\.)*");\s*styleInject\(/g))
        for (const css of ['', JSON.parse(m[1])]) hashes.add(`'sha256-${createHash('sha256').update(css).digest('base64')}'`);
    },
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: 'csp-style-hashes.json', source: JSON.stringify([...hashes].sort()) });
    },
  };
};

// Writes the app shell list into dist/sw.js (public/sw.js), so the service worker caches every screen on install.
// The background videos are left out: they are large and played by byte ranges; offline the poster shows.
const offlineShell = (): Plugin => ({
  name: 'offline-shell',
  apply: 'build',
  closeBundle() {
    const dist = path.resolve(import.meta.dirname, 'dist');
    const files = (readdirSync(dist, { recursive: true }) as string[])
      .map((f) => f.split(path.sep).join('/'))
      .filter((f) => statSync(path.join(dist, f)).isFile() && !/\.(mp4|webm)$/.test(f) && !['sw.js', 'index.html', 'csp-style-hashes.json'].includes(f) && !f.endsWith('.xml') && f !== 'robots.txt');
    const urls = ['/', ...files.map((f) => `/${f}`)].sort();
    const version = createHash('sha256').update(urls.join('\n') + readFileSync(path.join(dist, 'index.html'))).digest('hex').slice(0, 12);
    const sw = path.join(dist, 'sw.js');
    writeFileSync(sw, `self.__PRECACHE = ${JSON.stringify(urls)};\nself.__VERSION = '${version}';\n${readFileSync(sw, 'utf8')}`);
  },
});

export default defineConfig(() => {
  return {
    plugins: [react(), tailwindcss(), cspStyleHashes(), offlineShell()],
    resolve: {
      alias: {
        '@': path.resolve(import.meta.dirname, '.'),
      },
    },
    worker: { format: 'es' as const },
    test: {
      environment: 'node',
      include: ['tests/**/*.test.ts'],
      // Line coverage of the logic files (the screens are covered by the Playwright tests instead).
      coverage: { include: ['src/services/**', 'src/pages.ts', 'src/utils/**', 'cloudflare/routes.js'], reporter: ['text-summary', 'text'] },
    },
  };
});
