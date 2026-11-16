import { defineConfig } from '@playwright/test';

const PORT = 7475;

export default defineConfig({
  testDir: './tests/e2e',
  // The harness keeps one shared world, so tests run one at a time.
  workers: 1,
  fullyParallel: false,
  timeout: 90_000,
  expect: { timeout: 10_000 },
  reporter: [['list']],
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
    trace: 'off',
    screenshot: 'only-on-failure',
  },
  projects: [
    {
      name: 'phone',
      use: { browserName: 'chromium', viewport: { width: 390, height: 844 }, hasTouch: true },
    },
    {
      name: 'desktop',
      use: { browserName: 'chromium', viewport: { width: 1280, height: 800 } },
    },
  ],
  webServer: {
    command: 'node harness/start.ts',
    url: `http://127.0.0.1:${PORT}/harness/index.html`,
    env: { PORT: String(PORT), HARNESS_NOW: '2026-12-08T09:00:00Z' },
    reuseExistingServer: false,
    timeout: 60_000,
  },
});
