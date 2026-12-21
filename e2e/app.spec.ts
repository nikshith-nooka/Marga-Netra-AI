import { test, expect } from '@playwright/test';

const screens: [string, string][] = [
  ['/radar', 'Live Radar · MargaNetra'],
  ['/globe', '3D Globe · MargaNetra'],
  ['/bay-area-forecast', 'Bay Area sensor forecast · MargaNetra'],
  ['/dashboard', 'Neura-X demo city · MargaNetra'],
  ['/dashboard/how-forecasts-work', 'How forecasts work · MargaNetra'],
  ['/dashboard/predictor', 'Traffic Predictor · MargaNetra'],
  ['/dashboard/weekly', 'Weekly patterns · MargaNetra'],
  ['/about', 'About MargaNetra · MargaNetra'],
  ['/privacy', 'Privacy · MargaNetra'],
  ['/your-data', 'Your data · MargaNetra'],
];

for (const [path, title] of screens) {
  test(`deep link ${path} opens its own screen, also after a reload`, async ({ page }) => {
    await page.goto(path);
    await expect(page).toHaveTitle(title);
    await page.reload();
    await expect(page).toHaveTitle(title);
    await expect(page).toHaveURL(new RegExp(`${path}$`));
    await expect(page.getByRole('heading', { name: "There's nothing on this page" })).toHaveCount(0);
  });
}

for (const path of ['/admin', '/login', '/no-such-page', '/dashboard/nope']) {
  test(`${path} is not a screen`, async ({ page }) => {
    await page.goto(path);
    await expect(page).toHaveTitle('Page not found · MargaNetra');
    await expect(page.getByRole('heading', { name: "There's nothing on this page" })).toBeVisible();
  });
}

test('no sign-in anywhere: the demo city opens straight away', async ({ page }) => {
  await page.goto('/about');
  await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Demo city' }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(page.getByText(/log ?in|sign ?in|password/i)).toHaveCount(0);
  await expect(page.locator('[data-source="demo"]').first()).toBeAttached();
});

test('dashboard tabs change the address and the back button returns', async ({ page, isMobile }) => {
  await page.goto('/dashboard');
  await page.locator('#neurax-dashboard').waitFor(); // the demo city loads on demand
  const menu = page.getByRole('button', { name: 'Menu' }); // phones only; iPads and desktops show the tabs
  if (isMobile && (await menu.isVisible())) await menu.click();
  await page.locator('#nav-tab-weekly').click();
  await expect(page).toHaveURL(/\/dashboard\/weekly$/);
  await page.goBack();
  await expect(page).toHaveURL(/\/dashboard$/);
});

test('the Bay Area forecast runs the trained graph network and says so', async ({ page }) => {
  await page.goto('/bay-area-forecast');
  await expect(page.locator('[data-source="trained"]').first()).toContainText('Trained model');
  await expect(page.locator('[data-source="recorded"]').first()).toContainText('not live');
  const forecastRow = page.getByRole('row', { name: /^Forecast/ });
  await expect(forecastRow).toBeVisible({ timeout: 20_000 });
  const before = await forecastRow.innerText();
  await page.getByRole('slider').fill('200');
  await expect(page.getByText(/Forecast made at 2017-06-14 15:45/)).toBeVisible();
  await expect(forecastRow).not.toHaveText(before);
});

test('Your data counts, then deletes, what this browser holds', async ({ page }) => {
  await page.goto('/your-data');
  await page.evaluate(() => new Promise<void>((resolve, reject) => {
    const req = indexedDB.open('marganetra', 1);
    req.onupgradeneeded = () => {
      req.result.createObjectStore('reports', { keyPath: 'id' });
      req.result.createObjectStore('feedback', { keyPath: 'id', autoIncrement: true });
    };
    req.onsuccess = () => {
      const tx = req.result.transaction('reports', 'readwrite');
      tx.objectStore('reports').put({ id: 'inc-user-e2e', type: 'hazard', title: 'Test pothole', reportedAt: new Date().toISOString(), lat: 37.77, lng: -122.42 });
      tx.oncomplete = () => { req.result.close(); resolve(); };
      tx.onerror = () => reject(tx.error);
    };
  }));
  await page.reload();
  await expect(page.locator('dd').first()).toHaveText('1');
  page.once('dialog', (d) => d.accept());
  await page.getByRole('button', { name: 'Delete all MargaNetra data in this browser' }).click();
  await expect(page.getByRole('status')).toContainText('Deleted');
  await page.reload();
  await expect(page.locator('dd').first()).toHaveText('0');
});

test('the theme switch changes the page colours and is remembered', async ({ page }) => {
  await page.goto('/about');
  await page.getByRole('radio', { name: 'Dark' }).click();
  await expect(page.locator('html')).toHaveClass(/dark/);
  await page.reload();
  await expect(page.locator('html')).toHaveClass(/dark/);
  const bg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  expect(bg).toBe('rgb(17, 19, 23)');
  await page.getByRole('radio', { name: 'Light' }).click();
  await expect(page.locator('html')).not.toHaveClass(/dark/);
});

test('without WebGL the map and 3D views say so and the rest of the screen still works', async ({ page }) => {
  await page.addInitScript(() => {
    const get = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type: string, ...rest: unknown[]) {
      return /webgl/i.test(type) ? null : (get as (...a: unknown[]) => unknown).call(this, type, ...rest);
    } as typeof get;
  });
  await page.goto('/radar');
  await expect(page.getByText('The map needs WebGL')).toBeVisible();
  await page.getByRole('button', { name: 'Report Alert' }).click();
  await expect(page.locator('#report-incident-modal')).toBeVisible();
  await page.goto('/globe');
  await expect(page.getByText('The 3D globe needs WebGL')).toBeVisible();
  await page.goto('/dashboard');
  await expect(page.getByText('The 3D view needs WebGL')).toBeVisible();
  await expect(page.locator('#nav-tab-weekly')).toBeAttached();
});
