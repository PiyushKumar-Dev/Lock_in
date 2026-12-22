import { defineConfig, devices } from '@playwright/test';

/**
 * End-to-end tests (step 7): a real browser clicks through the real website and API.
 *
 *   npx playwright install chromium   (once, downloads the browser)
 *   npm run e2e                        (starts `npm run dev` if it isn't already running)
 *
 * They create fresh accounts with random names each run, so they never touch your own data.
 * Set PW_CHROME_PATH to use an installed Chrome instead of Playwright's own download.
 */
const baseURL = process.env.E2E_BASE_URL ?? 'http://localhost:5173';

export default defineConfig({
  testDir: 'e2e',
  timeout: 60_000,
  expect: { timeout: 10_000 },
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL,
    trace: 'retain-on-failure',
    timezoneId: 'Asia/Kolkata',
    ...(process.env.PW_CHROME_PATH && { launchOptions: { executablePath: process.env.PW_CHROME_PATH } }),
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'] } },
    { name: 'phone', use: { ...devices['Pixel 7'] }, testMatch: /today\.spec/ },
  ],
  webServer: {
    command: 'npm run dev',
    url: baseURL,
    reuseExistingServer: true,
    timeout: 120_000,
  },
});
