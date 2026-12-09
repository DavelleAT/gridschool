// Screenshots of the built app for design review, at 2x: phone (402x874) and laptop (1280x800), light and dark.
// With a D-blend shots folder, also writes side-by-side sheets (compare-*.png): D-blend left, the app right.
// Run from app/: npm run build && node scripts/shots.mjs <out dir> [D-blend shots dir]
import { spawn } from 'node:child_process';
import { mkdirSync, readFileSync, existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { chromium } from '@playwright/test';

const out = resolve(process.argv[2] ?? 'shots');
const ref = process.argv[3] ? resolve(process.argv[3]) : null;
mkdirSync(out, { recursive: true });

const port = 4900 + Math.floor(Math.random() * 90);
const server = spawn('npx', ['vite', 'preview', '--port', String(port), '--strictPort'], {
  cwd: resolve(import.meta.dirname, '..'),
  stdio: 'ignore',
});
const base = `http://localhost:${port}/gridschool/next/`;
for (let i = 0; i < 50; i++) {
  try {
    if ((await fetch(base)).ok) break;
  } catch {
    /* not up yet */
  }
  await new Promise((r) => setTimeout(r, 200));
}

const browser = await chromium.launch();
const SIZES = { 402: { width: 402, height: 874 }, 1280: { width: 1280, height: 800 } };
const SHOTS = [
  ['today', 402, 'light'],
  ['today', 402, 'dark'],
  ['learn', 402, 'light'],
  ['learn', 402, 'dark'],
  ['settings', 402, 'light'],
  ['settings', 402, 'dark'],
  ['today', 1280, 'light'],
  ['today', 1280, 'dark'],
];
for (const [screen, w, scheme] of SHOTS) {
  const ctx = await browser.newContext({ viewport: SIZES[w], deviceScaleFactor: 2, colorScheme: scheme });
  const page = await ctx.newPage();
  await page.goto(`${base}#/${screen}`);
  await page.locator('#screen-title').waitFor();
  await page.evaluate(async () => {
    await globalThis.document.fonts.ready;
    globalThis.document.documentElement.dataset.motion = 'off'; // shapes at rest, tab icon not mid-pop
  });
  await page.waitForTimeout(150);
  await page.screenshot({ path: join(out, `${screen}-${w}-${scheme}.png`) });
  await ctx.close();
}

// side-by-side sheets against D-blend
if (ref) {
  const img = (p) => 'data:image/png;base64,' + readFileSync(p).toString('base64');
  const pairs = [
    ['today', 402],
    ['learn', 402],
    ['settings', 402],
    ['today', 1280],
  ];
  for (const [screen, w] of pairs) {
    const cells = ['light', 'dark']
      .map((scheme) => {
        const theirs = join(ref, `${screen}-${w}-${scheme}.png`);
        if (!existsSync(theirs)) return '';
        return `<figure><figcaption>D-blend, ${scheme}</figcaption><img src="${img(theirs)}"></figure>
          <figure><figcaption>app shell, ${scheme}</figcaption><img src="${img(join(out, `${screen}-${w}-${scheme}.png`))}"></figure>`;
      })
      .join('');
    if (!cells) continue;
    const cw = w === 402 ? 402 : 640;
    const page = await browser.newPage({ viewport: { width: cw * 4 + 100, height: 400 }, deviceScaleFactor: 1 });
    await page.setContent(`<style>body{margin:0;padding:20px;background:#888;font:600 16px system-ui;display:flex;gap:20px}
      figure{margin:0;width:${cw}px}figcaption{color:#fff;margin-bottom:6px}img{width:100%;display:block;border-radius:6px}</style>${cells}`);
    await page.screenshot({ path: join(out, `compare-${screen}-${w}.png`), fullPage: true });
    await page.close();
  }
}

await browser.close();
server.kill();
console.log(`shots in ${out}`);
