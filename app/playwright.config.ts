// Screen tests for the new app: the built app (vite preview), at a phone (402x874) and a laptop (1280x800)
// (the UI kit gallery also at a short phone, 375x667),
// in Chromium and WebKit. Run `npm run build` first (npm run e2e does both).
// The port comes from this folder's path, so worktrees running at once don't collide; E2E_PORT overrides it.
import { createHash } from 'node:crypto';
import { defineConfig, devices } from '@playwright/test';

const pathHash = createHash('sha1')
  .update(import.meta.dirname)
  .digest()
  .readUInt32BE(0);
const port = Number(process.env.E2E_PORT) || 4300 + (pathHash % 600);
const base = `http://localhost:${port}/gridschool/`;

const phone = { viewport: { width: 402, height: 874 }, isMobile: true, hasTouch: true, deviceScaleFactor: 3 };
const laptop = { viewport: { width: 1280, height: 800 } };
const small = { viewport: { width: 375, height: 667 }, hasTouch: true, deviceScaleFactor: 2 };
const sideways = { viewport: { width: 874, height: 402 }, hasTouch: true, deviceScaleFactor: 2 };

export default defineConfig({
  testDir: 'e2e',
  // the switch (old app -> new app -> rollback -> back) runs on its own server, in its own projects below
  testIgnore: /switch\.spec\.ts$/,
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  workers: process.env.CI ? 2 : 4,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  timeout: 20_000,
  use: { baseURL: base, trace: 'retain-on-failure' },
  projects: [
    { name: 'chromium-phone', use: { ...devices['Desktop Chrome'], ...phone } },
    { name: 'chromium-laptop', use: { ...devices['Desktop Chrome'], ...laptop } },
    // WebKit desktop with a phone-sized window and touch (Playwright's WebKit doesn't support isMobile)
    { name: 'webkit-phone', use: { ...devices['Desktop Safari'], ...phone, isMobile: false } },
    { name: 'webkit-laptop', use: { ...devices['Desktop Safari'], ...laptop } },
    // a short phone (375x667) for the UI kit gallery and the screens
    { name: 'chromium-small', testMatch: /(gallery|play)\.spec\.ts$/, use: { ...devices['Desktop Chrome'], ...small } },
    { name: 'webkit-small', testMatch: /(gallery|play)\.spec\.ts$/, use: { ...devices['Desktop Safari'], ...small } },
    // a phone held sideways (874x402), for screens with a board
    { name: 'chromium-sideways', testMatch: /play\.spec\.ts$/, use: { ...devices['Desktop Chrome'], ...sideways } },
    { name: 'webkit-sideways', testMatch: /play\.spec\.ts$/, use: { ...devices['Desktop Safari'], ...sideways } },
    // the switch: the old app, its worker and the new one on a local Pages server (e2e/switch/sites.ts)
    {
      name: 'chromium-switch',
      testMatch: /switch\.spec\.ts$/,
      testIgnore: [],
      timeout: 90_000,
      use: { ...devices['Desktop Chrome'], ...laptop },
    },
    {
      name: 'webkit-switch',
      testMatch: /switch\.spec\.ts$/,
      testIgnore: [],
      timeout: 90_000,
      use: { ...devices['Desktop Safari'], ...laptop },
    },
  ],
  webServer: {
    command: `npx vite preview --port ${port} --strictPort`,
    url: base,
    reuseExistingServer: false,
    timeout: 30_000,
  },
});
