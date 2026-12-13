// Phone screenshots of the built app for the look review: 402x874 (or --size WxH), light and dark, motion off,
// from a seeded save (the live app's save format, imported on first run, as e2e/screens-a.spec.ts does).
// Run from app/ after npm run build:
//   node scripts/look-shots.mjs <out dir> <prefix> <seed> <hash> [<hash> ...] [--size 375x667] [--wait <selector>]
// seed: fresh | welcomed | mid | half.  Each shot is <prefix>-<hash as name>-<light|dark>.png.
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { chromium } from '@playwright/test';

const args = process.argv.slice(2);
const opt = (name, dflt) => {
  const i = args.indexOf(name);
  if (i < 0) return dflt;
  const v = args[i + 1];
  args.splice(i, 2);
  return v;
};
const [w, h] = opt('--size', '402x874').split('x').map(Number);
const waitFor = opt('--wait', '#screen-title');
const clickSel = opt('--click', '');
const pressUntil = opt('--press-until', ''); // key|selector: press the key until the selector shows (e.g. h|.play-solved)
const [outArg, prefix, seedName, ...hashes] = args;
const out = resolve(outArg);
mkdirSync(out, { recursive: true });

const day = (d) => {
  const x = new Date();
  x.setDate(x.getDate() - d);
  return `${String(x.getFullYear())}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`;
};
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
const DONE = L({
  stage: 'done',
  mastered: true,
  learned: true,
  passed: true,
  seen: true,
  applied: true,
  attempts: [{ ok: true, time: Date.now() - 86400000 }],
});
const SEEDS = {
  fresh: null,
  welcomed: { v: 7, welcomed: true },
  mid: {
    v: 7,
    welcomed: true,
    lessons: { scan: DONE, notes: DONE, elim: L({ stage: 'drill', learned: true, seen: true }) },
    last: { id: 'elim' },
    days: [day(2), day(1)],
    streak: { days: [day(2), day(1)], did: {} },
  },
  half: {
    v: 7,
    welcomed: true,
    lessons: {
      scan: DONE,
      notes: DONE,
      elim: DONE,
      naked: DONE,
      hidden: DONE,
      corner: DONE,
      center: L({ stage: 'drill', learned: true, seen: true }),
    },
    last: { id: 'center' },
    days: [day(3), day(2), day(1)],
    streak: { days: [day(3), day(2), day(1)], did: {} },
  },
};
const seed = SEEDS[seedName];
if (seed === undefined) throw new Error(`unknown seed ${seedName}`);

const port = 4900 + Math.floor(Math.random() * 90);
const server = spawn('npx', ['vite', 'preview', '--port', String(port), '--strictPort'], {
  cwd: resolve(import.meta.dirname, '..'),
  stdio: 'ignore',
});
const base = `http://localhost:${String(port)}/gridschool/`;
for (let i = 0; i < 60; i++) {
  try {
    if ((await fetch(base)).ok) break;
  } catch {
    /* not up yet */
  }
  await new Promise((r) => setTimeout(r, 200));
}
const browser = await chromium.launch();
try {
  for (const hash of hashes) {
    for (const theme of ['light', 'dark']) {
      const ctx = await browser.newContext({
        viewport: { width: w, height: h },
        deviceScaleFactor: 2,
        colorScheme: theme,
        reducedMotion: 'reduce',
      });
      const page = await ctx.newPage();
      page.on('pageerror', (e) => console.log('pageerror', hash, e.message));
      await page.addInitScript(
        ({ seed, theme }) => {
          if (sessionStorage.getItem('seeded')) return;
          sessionStorage.setItem('seeded', '1');
          localStorage.clear();
          localStorage.setItem('stillgrid-training', JSON.stringify(seed ? { ...seed, theme } : { v: 7, theme }));
        },
        { seed, theme },
      );
      await page.goto(base + hash);
      await page.locator(waitFor).first().waitFor({ state: 'attached', timeout: 10000 });
      if (clickSel) for (const s of clickSel.split('|')) await page.locator(s).first().click();
      if (pressUntil) {
        const [key, sel] = pressUntil.split('|');
        for (let k = 0; k < 500 && !(await page.locator(sel).count()); k++) await page.keyboard.press(key);
        await page.locator(sel).first().waitFor();
      }
      await page.evaluate(() => globalThis.document.fonts.ready);
      await page.waitForTimeout(400);
      const name = hash.replace(/^#\/?/, '').replace(/\//g, '_') || 'home';
      await page.screenshot({
        path: join(out, `${prefix}-${name}${w === 402 ? '' : `-${String(w)}x${String(h)}`}-${theme}.png`),
      });
      await ctx.close();
    }
  }
} finally {
  await browser.close();
  server.kill();
}
