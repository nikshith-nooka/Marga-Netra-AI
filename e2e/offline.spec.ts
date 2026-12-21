import { test, expect } from '@playwright/test';

// After one visit the service worker (public/sw.js) has the whole app: it opens offline, the forecast runs, the
// help box answers, and a banner says what needs the internet. Chromium only (service worker + offline emulation).
test('opens and works offline after the first visit', async ({ page, context, browserName }) => {
  test.skip(browserName !== 'chromium', 'offline emulation with a service worker is checked in Chromium');
  test.setTimeout(90_000);
  await page.goto('/bay-area-forecast');
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined));
  await expect.poll(() => page.evaluate(async () => (await caches.keys()).some((k) => k.startsWith('marganetra-'))), { timeout: 30_000 }).toBe(true);
  await context.setOffline(true);
  await page.reload();
  await expect(page.getByRole('row', { name: /^Forecast/ })).toBeVisible({ timeout: 20_000 });
  await expect(page.getByText('You are offline.')).toBeVisible();
  await page.goto('/about');
  await page.getByLabel('Your question').fill('Does it work without internet?');
  await page.getByRole('button', { name: 'Ask' }).click();
  await expect(page.getByText('After the first visit the app opens offline.', { exact: false }).last()).toBeVisible();
  await expect(page.getByRole('link', { name: 'Report a problem' })).toHaveAttribute('href', 'https://github.com/nikshith-nooka/Marga-Netra-AI/issues/new');
  await context.setOffline(false);
});

test('the help box says when it has no answer', async ({ page }) => {
  await page.goto('/about');
  await page.getByLabel('Your question').fill('<script>alert(1)</script> best biryani recipe');
  await page.getByRole('button', { name: 'Ask' }).click();
  await expect(page.getByText("I don't have an answer about that.")).toBeVisible();
});

test('a place the report form cannot find is explained inside the form', async ({ page }) => {
  await page.route('https://nominatim.openstreetmap.org/**', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '[]' }));
  await page.goto('/radar');
  await page.getByRole('button', { name: 'Report Alert' }).click();
  await page.locator('#report-location').fill('<script>alert(1)</script>');
  await page.locator('#report-title').fill('Test');
  await page.getByRole('button', { name: 'Save Alert' }).click();
  await expect(page.locator('#report-incident-modal').getByRole('alert')).toContainText('Could not find that place');
  await expect(page.locator('#report-title')).toHaveAttribute('maxlength', '120');
});
