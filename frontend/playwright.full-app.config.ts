import { defineConfig, devices } from '@playwright/test';

const viewport = { width: 1380, height: 900 };

export default defineConfig({
  testDir: './tests/full-app',
  outputDir: './full-app-results/tests',
  globalSetup: './tests/full-app/stack.ts',
  forbidOnly: !!process.env.CI,
  // The app allows one session per account, so scenarios sharing the role accounts would sign each other out.
  workers: 1,
  timeout: 5 * 60_000,
  expect: { timeout: 20_000 },
  reporter: [
    ['list'],
    ['html', { open: 'never', outputFolder: './full-app-results/report' }],
    ['./tests/full-app/summary.ts'],
  ],
  use: {
    ...devices['Desktop Chrome'],
    baseURL: process.env.FULL_APP_URL,
    viewport,
    locale: 'pl-PL',
    timezoneId: 'Europe/Warsaw',
    actionTimeout: 20_000,
    trace: 'retain-on-failure',
    video: { mode: 'retain-on-failure', size: viewport },
  },
});
