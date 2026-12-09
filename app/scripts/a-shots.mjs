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
const L = (o) => ({ stage: 'learn', step: 0, attempts: [], mastered: false, applied: false, passed: false, seen: false, recent: [], ...o });
const done = L({ stage: 'done', mastered: true, learned: true, passed: true, seen: true, applied: true, attempts: [{ ok: true, time: Date.now() - 86400000 }] });
const mid = {
  v: 7,
  welcomed: true,
  lessons: { scan: done, corner: done, center: done, notes: done, elim: L({ stage: 'drill', learned: true, seen: true }) },
  last: { id: 'elim' },
  days: [day(2), day(1)],
  streak: { days: [day(2), day(1), day(0)], did: { [day(0)]: ['keep'] } },
};
export const SHOTS = [
  ['welcome', '#/welcome', fresh],
  ['firstrun', '#/today', { v: 7, welcomed: true }],
  ['today', '#/today', mid],
];
const browser = await chromium.launch();
for (const [w, h, suffix] of [
  [402, 874, '402'],
  [375, 667, '375'],
  [1280, 800, '1280'],
]) {
  for (const theme of ['light', 'dark']) {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, colorScheme: theme });
    for (const [name, hash, seed] of SHOTS) {
      if (only.length && !only.includes(name)) continue;
      const page = await ctx.newPage();
      const errors = [];
      page.on('pageerror', (e) => errors.push(e.message));
      page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
      await page.addInitScript((seed) => {
        if (sessionStorage.getItem('seeded')) return;
        sessionStorage.setItem('seeded', '1');
        localStorage.clear();
        if (seed) localStorage.setItem('stillgrid-training', JSON.stringify(seed));
      }, seed ? { ...seed, theme } : { v: 7, theme, welcomed: false });
      await page.goto(base + hash);
      await page.waitForTimeout(1500);
      await page.screenshot({ path: `${out}/${name}-${suffix}-${theme}.png` });
      if (errors.length) console.log(name, suffix, theme, errors);
      await page.close();
    }
    await ctx.close();
  }
}
await browser.close();
