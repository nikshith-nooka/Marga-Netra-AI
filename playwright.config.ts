import { defineConfig, devices } from '@playwright/test';

// End-to-end tests against the production build (vite preview). Vite preview answers every path with the app, so
// HTTP status codes (404 for unknown addresses) are checked on the live Worker with curl instead (README, Checks).
// Device matrix: the iPhone and iPad profiles run in WebKit, the rest in Chromium, plus desktop Firefox.
const PORT = 5417; // an unusual port, so a local run never reuses another project's preview server

export default defineConfig({
  testDir: 'e2e',
  retries: 0, // a flaky test should fail loudly, not pass on a second try
  timeout: 45_000,
  reporter: process.env.CI ? [['list'], ['junit', { outputFile: 'test-results/e2e-junit.xml' }]] : 'list',
  use: { baseURL: `http://127.0.0.1:${PORT}`, trace: 'retain-on-failure' },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'], viewport: { width: 1920, height: 1080 } } },
    { name: 'mobile', use: { ...devices['Pixel 7'] } },
    { name: 'galaxy-s9', use: { ...devices['Galaxy S9+'] } },
    { name: 'iphone-se', use: { ...devices['iPhone SE'] } },
    { name: 'iphone-15', use: { ...devices['iPhone 15'] } },
    { name: 'ipad', use: { ...devices['iPad (gen 7)'] } },
    { name: 'ipad-landscape', use: { ...devices['iPad (gen 7) landscape'] } },
    { name: 'laptop-1366', use: { ...devices['Desktop Chrome'], viewport: { width: 1366, height: 768 } } },
    { name: 'wide-2560', use: { ...devices['Desktop Chrome'], viewport: { width: 2560, height: 1440 } } },
    { name: 'firefox', use: { ...devices['Desktop Firefox'] } },
  ],
  webServer: { command: `npx vite preview --port ${PORT} --strictPort --host 127.0.0.1`, url: `http://127.0.0.1:${PORT}/about`, reuseExistingServer: !process.env.CI },
});
