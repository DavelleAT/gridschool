// Screen tests for the new app: the built app (vite preview), at a phone (402x874) and a laptop (1280x800)
// (the UI kit gallery also at a short phone, 375x667),
// in Chromium and WebKit. Run `npm run build` first (npm run e2e does both).
// The port comes from this folder's path, so worktrees running at once don't collide; E2E_PORT overrides it.
import { devBase, devPort, port } from './e2e/ports';
import { defineConfig, devices } from '@playwright/test';

const base = `http://localhost:${port}/gridschool/`;

// Skip Vite dev on targeted runs that only name built-app specs.
// With no explicit spec list (including CI), keep the gallery and token pages available.
const specs = process.argv.filter((arg) => /\.spec\.ts(?::\d+)*$/.test(arg));
const needDev = !specs.length || specs.some((arg) => /(?:^|\/)(gallery|board-colors|shell)\.spec\.ts/.test(arg));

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
  // GitHub's machines have four cores and nothing else to do; a Mac is shared
  workers: process.env.CI ? 4 : 2,
  // scripts/e2e-part.mjs reads the json one: it names its file, and checks every test it was dealt ran
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }], ['json']] : 'list',
  // the slowest take 16 seconds on a busy GitHub machine
  timeout: process.env.CI ? 40_000 : 20_000,
  // a trace of every test, kept for the few that fail, slows them all; on GitHub a failed test runs again anyway
  use: { baseURL: base, trace: process.env.CI ? 'on-first-retry' : 'retain-on-failure' },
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
  webServer: [
    ...(needDev
      ? [
          {
            command: `npx vite --port ${devPort} --strictPort`,
            url: devBase,
            timeout: 30000,
            reuseExistingServer: !process.env.CI,
          },
        ]
      : []),
    {
      command: `npx vite preview --port ${port} --strictPort`,
      url: base,
      reuseExistingServer: false,
      timeout: 30_000,
    },
  ],
});
