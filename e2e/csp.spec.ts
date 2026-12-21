import { test, expect } from '@playwright/test';
import { existsSync, readFileSync } from 'node:fs';
import { APP_PATHS } from '../cloudflare/routes.js';

// The Content-Security-Policy the live site sends (written by cloudflare/prepare.mjs). Every screen, the globe
// included, must load under it without a single blocked script or style.
const file = '.cloudflare/headers.json';

test('every screen loads under the live Content-Security-Policy', async ({ page }, info) => {
  test.setTimeout(180_000);
  test.skip(!['desktop', 'mobile', 'iphone-15', 'firefox'].includes(info.project.name), 'one project per engine is enough');
  test.skip(!existsSync(file), 'run `node cloudflare/prepare.mjs` after the build');
  const csp = JSON.parse(readFileSync(file, 'utf8'))['Content-Security-Policy'];
  expect(csp).not.toContain('unsafe-inline');
  await page.route('**/*', async (route) => {
    if (!route.request().url().startsWith('http://127.0.0.1')) return route.continue();
    const res = await route.fetch();
    const headers = route.request().resourceType() === 'document' ? { ...res.headers(), 'content-security-policy': csp } : res.headers();
    await route.fulfill({ response: res, headers });
  });
  const blocked: string[] = [];
  await page.exposeFunction('reportCsp', (s: string) => blocked.push(s));
  await page.addInitScript(() =>
    document.addEventListener('securitypolicyviolation', (e) =>
      (window as unknown as { reportCsp: (s: string) => void }).reportCsp(`${location.pathname}: ${e.effectiveDirective} ${e.blockedURI}`)));
  for (const path of APP_PATHS) {
    await page.goto(path);
    await page.waitForTimeout(path === '/globe' || path === '/radar' ? 3000 : 1200);
  }
  expect(blocked).toEqual([]);
});
