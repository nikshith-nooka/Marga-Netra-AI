import { defineConfig, devices } from '@playwright/test';

// End-to-end tests against the production build (vite preview). Vite preview answers every path with the app, so
// HTTP status codes (404 for unknown addresses) are checked on the live Worker with curl instead (README, Checks).
const PORT = 4319;

export default defineConfig({
  testDir: 'e2e',
  retries: 0, // a flaky test should fail loudly, not pass on a second try
  timeout: 45_000,
  use: { baseURL: `http://127.0.0.1:${PORT}`, trace: 'retain-on-failure' },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'] } },
    { name: 'mobile', use: { ...devices['Pixel 7'] } },
  ],
  webServer: { command: `npx vite preview --port ${PORT} --strictPort --host 127.0.0.1`, url: `http://127.0.0.1:${PORT}/about`, reuseExistingServer: !process.env.CI },
});
