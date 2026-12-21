import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { APP_PATHS } from '../cloudflare/routes.js';

// axe on every screen, on a desktop, a phone and a tablet: no serious or critical issue, in light and in dark.
for (const scheme of ['light', 'dark'] as const) {
  test.describe(`${scheme} theme`, () => {
    test.use({ colorScheme: scheme, reducedMotion: 'reduce' });
    for (const path of APP_PATHS) {
      test(`axe: ${path}`, async ({ page }, info) => {
        test.skip(!['desktop', 'mobile', 'ipad'].includes(info.project.name), 'axe runs on the desktop, phone and tablet projects');
        await page.goto(path);
        if (path === '/') {
          await page.getByRole('button', { name: 'Skip Intro' }).click();
          await expect(page.locator('#video-intro-screen')).toHaveCount(0);
        }
        await page.waitForTimeout(path === '/globe' || path === '/radar' ? 2500 : 800);
        const { violations } = await new AxeBuilder({ page }).analyze();
        const bad = violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
        expect(bad.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(', ')}`)).toEqual([]);
      });
    }
  });
}
