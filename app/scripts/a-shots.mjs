// Screens A: screenshots of states for side-by-side checks. node scripts/a-shots.mjs <base url> <out dir> [names...]
// Each shot: [name, hash, setup] where setup seeds localStorage (gsnext.save) before load.
import { chromium } from '@playwright/test';
import { mkdirSync } from 'node:fs';

const [base, out, ...only] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const day = (d) => {
  const x = new Date();
  x.setDate(x.getDate() - d);
  return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0');
};
// seeds are live-app saves (stillgrid-training, v7): the new app imports them on its first run
const fresh = null;
const L = (o) => ({
  stage: 'learn',
  step: 0,
  attempts: [],
  mastered: false,
  applied: false,
  passed: false,
  seen: false,
  recent: [],
  ...o,
});
const done = L({
  stage: 'done',
  mastered: true,
  learned: true,
  passed: true,
  seen: true,
  applied: true,
  attempts: [{ ok: true, time: Date.now() - 86400000 }],
});
const mid = {
  v: 7,
  welcomed: true,
  lessons: {
    scan: done,
    corner: done,
    center: done,
    notes: done,
    elim: L({ stage: 'drill', learned: true, seen: true }),
  },
  last: { id: 'elim' },
  days: [day(2), day(1)],
  streak: { days: [day(2), day(1), day(0)], did: { [day(0)]: ['keep'] } },
};
const three = { ...mid, streak: { ...mid.streak, did: { [day(0)]: ['keep', 'spot'] } } };
const NEWER = 'GS0.' + Buffer.from(JSON.stringify({ v: 99, lessons: {} })).toString('base64url');
export const SHOTS = [
  ['today-three', '#/today', three],
  [
    'restore-newer',
    '#/settings/restore',
    mid,
    async (p) => {
      await p.locator('textarea').fill(NEWER);
      await p.getByRole('button', { name: 'Restore', exact: true }).click();
    },
  ],
  ['offline', '#/today', mid, async (p) => p.context().setOffline(true)],
  [
    'error',
    '#/today',
    mid,
    async (p) => {
      await p.route('**/LearnScreen*', (r) => r.abort());
      await p.evaluate("location.hash = '#/learn'");
    },
  ],
  [
    'loading',
    '#/today',
    mid,
    async (p) => {
      await p.route('**/LearnScreen*', () => new Promise(() => {}));
      await p.evaluate("location.hash = '#/learn'");
    },
  ],
  ['welcome', '#/welcome', fresh],
  ['firstrun', '#/today', { v: 7, welcomed: true }],
  ['today', '#/today', mid],
  ['settings', '#/settings', mid],
  ['settings-full', '#/settings', mid, async (p) => p.setViewportSize({ width: p.viewportSize().width, height: 2200 })],
  [
    'backup-copied',
    '#/settings/backup',
    mid,
    async (p) => {
      await p
        .context()
        .grantPermissions(['clipboard-read', 'clipboard-write'])
        .catch(() => {});
      await p.getByRole('button', { name: 'Copy code' }).click();
    },
  ],
  ['restore', '#/settings/restore', mid],
  [
    'restore-bad',
    '#/settings/restore',
    mid,
    async (p) => {
      await p.locator('textarea').fill('GS1-7KQ2-M9XA');
      await p.getByRole('button', { name: 'Restore', exact: true }).click();
    },
  ],
  [
    'restore-confirm',
    '#/settings/backup',
    mid,
    async (p) => {
      await p.locator('.settings-code').filter({ hasText: 'GS' }).waitFor();
      const code = await p.locator('.settings-code').innerText();
      await p.goto(p.url().replace(/#.*/, '#/settings/restore'));
      await p.locator('textarea').fill(code);
      await p.getByRole('button', { name: 'Restore', exact: true }).click();
    },
  ],
  [
    'restore-ok',
    '#/settings/backup',
    mid,
    async (p) => {
      await p.locator('.settings-code').filter({ hasText: 'GS' }).waitFor();
      const code = await p.locator('.settings-code').innerText();
      await p.goto(p.url().replace(/#.*/, '#/settings/restore'));
      await p.locator('textarea').fill(code);
      await p.getByRole('button', { name: 'Restore', exact: true }).click();
      await p.getByRole('button', { name: 'Yes, replace' }).click();
    },
  ],
  ['about', '#/settings/about', mid],
  [
    'about-erase',
    '#/settings/about',
    mid,
    async (p) => p.getByRole('button', { name: 'Start over from scratch' }).click(),
  ],
  ['intro1', '#/intro/1', { v: 7, welcomed: true }],
  ['intro2-tapped', '#/intro/2', { v: 7, welcomed: true }, async (p) => p.locator('.board-cell[data-i="40"]').click()],
  ['intro3', '#/intro/3', { v: 7, welcomed: true }],
  [
    'intro3-wrong',
    '#/intro/3',
    { v: 7, welcomed: true },
    async (p) => p.locator('.intro-keys .number-pad-key').nth(6).click(),
  ],
  ['intro4', '#/intro/4', { v: 7, welcomed: true }],
  [
    'intro4-wrong',
    '#/intro/4',
    { v: 7, welcomed: true },
    async (p) => p.locator('.intro-keys .number-pad-key').nth(2).click(),
  ],
  ['intro5', '#/intro/5', { v: 7, welcomed: true }],
  [
    'intro5-notes',
    '#/intro/5',
    { v: 7, welcomed: true },
    async (p) => {
      await p.getByRole('button', { name: /Notes/ }).click();
      await p.getByRole('button', { name: 'Note 1' }).click();
      await p.getByRole('button', { name: 'Note 2' }).click();
    },
  ],
  ['intro6', '#/intro/6', { v: 7, welcomed: true }],
  [
    'intro6-done',
    '#/intro/6',
    { v: 7, welcomed: true },
    async (p) => {
      for (const [i, d] of [
        [9, 6],
        [21, 3],
        [33, 4],
        [40, 5],
        [58, 3],
        [74, 5],
      ]) {
        await p.locator(`.board-cell[data-i="${i}"]`).click();
        await p.getByRole('button', { name: String(d), exact: true }).click();
        await p.waitForTimeout(450);
      }
    },
  ],
];
const browser = await chromium.launch();
for (const [w, h, suffix] of [
  [402, 874, '402'],
  [375, 667, '375'],
  [1280, 800, '1280'],
  ...(process.env.SIDEWAYS ? [[874, 402, '874']] : []),
]) {
  for (const theme of ['light', 'dark']) {
    const ctx = await browser.newContext({
      viewport: { width: w, height: h },
      deviceScaleFactor: 2,
      colorScheme: theme,
    });
    for (const [name, hash, seed, act] of SHOTS) {
      if (only.length && !only.includes(name)) continue;
      const page = await ctx.newPage();
      const errors = [];
      page.on('pageerror', (e) => errors.push(e.message));
      page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
      await page.addInitScript(
        (seed) => {
          if (sessionStorage.getItem('seeded')) return;
          sessionStorage.setItem('seeded', '1');
          localStorage.clear();
          if (seed) localStorage.setItem('stillgrid-training', JSON.stringify(seed));
        },
        seed ? { ...seed, theme } : { v: 7, theme, welcomed: false },
      );
      await page.goto(base + hash);
      await page.waitForTimeout(1200);
      if (act) {
        try {
          await act(page);
        } catch (e) {
          console.log(name, 'act failed', e.message.split('\n')[0]);
        }
        await page.waitForTimeout(1400);
      }
      await page.screenshot({ path: `${out}/${name}-${suffix}-${theme}.png` });
      if (errors.length) console.log(name, suffix, theme, errors);
      await page.close();
      await ctx.setOffline(false);
    }
    await ctx.close();
  }
}
await browser.close();
