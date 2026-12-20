import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { PATHS, pageOf, titleOf, descriptionOf } from '../src/pages';
import { APP_PATHS, isAppPath } from '../cloudflare/routes.js';

const sitemap = [...readFileSync(new URL('../public/sitemap.xml', import.meta.url), 'utf8').matchAll(/<loc>https:\/\/marga-netra\.nikshith\.cv([^<]*)<\/loc>/g)].map((m) => m[1]);

describe('routes', () => {
  it('the app, the Worker and the sitemap list the same screens', () => {
    const app = Object.values(PATHS).sort();
    expect([...APP_PATHS].sort()).toEqual(app);
    expect([...sitemap].sort()).toEqual(app);
  });
  it('robots.txt points at the sitemap', () => {
    expect(readFileSync(new URL('../public/robots.txt', import.meta.url), 'utf8')).toContain('Sitemap: https://marga-netra.nikshith.cv/sitemap.xml');
  });
  it('anything else is not a screen: no admin, no login, no API', () => {
    for (const path of ['/admin', '/login', '/signup', '/profile', '/no-such-page', '/api/x', '/missing.js', '/dashboard/nope', '/about/x']) {
      expect(isAppPath(path), path).toBe(false);
      expect(pageOf(path), path).toBeNull();
    }
  });
  it('a trailing slash opens the same screen', () => {
    expect(pageOf('/radar/')).toBe('radar');
    expect(isAppPath('/dashboard/weekly/')).toBe(true);
    expect(pageOf('/')).toBe('home');
  });
  it('every screen has its own title and description', () => {
    const titles = Object.values(PATHS).map(titleOf);
    expect(new Set(titles).size).toBe(titles.length);
    for (const p of Object.values(PATHS)) expect(descriptionOf(p).length, p).toBeGreaterThan(30);
    expect(titleOf('/bay-area-forecast')).toBe('Bay Area sensor forecast · MargaNetra');
    expect(titleOf('/admin')).toBe('Page not found · MargaNetra');
  });
});
