import { test, expect } from '@playwright/test';

// Visual regression on key screens. Baselines are made on Linux (the CI runner) with:
//   docker run --rm -v "$PWD:/w" -w /w mcr.microsoft.com/playwright:v1.66.0-noble npx playwright test e2e/visual.spec.ts --project=desktop --update-snapshots
// Only the desktop project runs these; fonts differ between systems, so they are skipped off Linux.
const screens = ['/about', '/privacy', '/your-data', '/bay-area-forecast', '/dashboard/how-forecasts-work'];

test.use({ reducedMotion: 'reduce', colorScheme: 'light' });
for (const path of screens) {
  test(`looks the same: ${path}`, async ({ page }, info) => {
    test.skip(info.project.name !== 'desktop' || process.platform !== 'linux', 'baselines are Linux desktop only');
    await page.goto(path);
    if (path === '/bay-area-forecast') await expect(page.getByRole('row', { name: /^Forecast/ })).toBeVisible({ timeout: 20_000 });
    await page.waitForTimeout(1500);
    await expect(page).toHaveScreenshot(`${path.slice(1).replace(/\//g, '-')}.png`, { fullPage: true, maxDiffPixelRatio: 0.01, animations: 'disabled' });
  });
}
