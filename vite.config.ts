import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { createHash } from 'node:crypto';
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

export default defineConfig(() => {
  return {
    plugins: [react(), tailwindcss(), cspStyleHashes()],
    resolve: {
      alias: {
        '@': path.resolve(import.meta.dirname, '.'),
      },
    },
    worker: { format: 'es' as const },
    test: {
      environment: 'node',
      include: ['tests/**/*.test.ts'],
    },
  };
});
