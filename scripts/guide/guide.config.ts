import { defineConfig, devices } from '@playwright/test';

/**
 * The guide flow: walks the app as admin, lecturer and students on the local
 * emulator, and photographs it for the user guides. Not part of CI: it asserts
 * only what it needs to keep going.
 *
 *   GUIDE_OUT=<dir>      where shots, manifest and state go
 *   GUIDE_DEMO=1         slow, captioned, recorded on video, in a visible window
 *   npx playwright test -c scripts/guide/guide.config.ts 1-admin
 */
const demo = process.env.GUIDE_DEMO === '1';

export default defineConfig({
  testDir: './flow',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 15 * 60_000,
  expect: { timeout: 15_000 },
  reporter: [['list']],
  outputDir: `${process.env.GUIDE_OUT ?? 'guide-out'}/runs`,
  use: {
    baseURL: process.env.GUIDE_BASE_URL ?? 'http://127.0.0.1:3399',
    locale: 'en-GB',
    timezoneId: 'Asia/Ho_Chi_Minh',
    viewport: { width: 1280, height: 860 },
    headless: true,
    video: demo ? { mode: 'on', size: { width: 1280, height: 860 } } : 'off',
    launchOptions: demo ? { slowMo: 350 } : {},
    trace: 'retain-on-failure',
    actionTimeout: 30_000,
    navigationTimeout: 60_000,
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 860 } },
    },
  ],
});
