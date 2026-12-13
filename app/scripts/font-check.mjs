// Checks the three fonts really load in the built app: network responses, document.fonts status, the computed font of
// a headline, a board digit and body text, and the layout shift while they swap in. Run from app/ after a build.
import { spawn } from 'node:child_process';
import { resolve } from 'node:path';
import { chromium, webkit } from '@playwright/test';

const port = 4990;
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
try {
  for (const engine of [chromium, webkit]) {
    const browser = await engine.launch();
    const page = await browser.newPage({ viewport: { width: 402, height: 874 } });
    const fonts = [];
    page.on('response', (r) => {
      if (r.url().endsWith('.woff2')) fonts.push(`${r.url().split('/').pop()} ${String(r.status())}`);
    });
    await page.addInitScript(() => {
      globalThis.__cls = 0;
      new PerformanceObserver((l) => {
        for (const e of l.getEntries()) globalThis.__cls += e.value;
      }).observe({ type: 'layout-shift', buffered: true });
      localStorage.setItem('stillgrid-training', JSON.stringify({ v: 7, welcomed: true }));
    });
    await page.goto(base + '#/today');
    await page.locator('#screen-title').waitFor();
    await page.evaluate(() => globalThis.document.fonts.ready);
    await page.waitForTimeout(500);
    const out = await page.evaluate(() => {
      const d = globalThis.document;
      const ff = (sel) => {
        const el = d.querySelector(sel);
        return el ? globalThis.getComputedStyle(el).fontFamily.split(',')[0] : 'none';
      };
      return {
        loaded: [...d.fonts].filter((f) => f.status === 'loaded').map((f) => f.family),
        title: ff('#screen-title'),
        body: ff('body'),
        cls: globalThis.__cls,
      };
    });
    console.log(engine.name(), JSON.stringify({ ...out, fonts }));
    await browser.close();
  }
} finally {
  server.kill();
}
