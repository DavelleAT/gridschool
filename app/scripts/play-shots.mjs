// node shots.mjs <width> <height> <light|dark> <outdir> [engine=chromium]
import { chromium, webkit } from '@playwright/test';
const [w, h, scheme, out, eng = 'chromium'] = process.argv.slice(2);
const base = process.env.BASE || 'http://localhost:5291/gridschool/next/';
const b = await (eng === 'webkit' ? webkit : chromium).launch();
const phone = +w < 900;
const ctx = await b.newContext({
  viewport: { width: +w, height: +h },
  deviceScaleFactor: 2,
  hasTouch: phone,
  colorScheme: scheme,
  reducedMotion: 'reduce',
});
const p = await ctx.newPage();
const errs = [];
p.on('console', (m) => {
  if (m.type() === 'error') errs.push(m.text());
});
p.on('pageerror', (e) => errs.push(e.message));
const tag = `${w}x${h}-${scheme}`;
const shot = async (n) => {
  await p.waitForTimeout(250);
  await p.screenshot({ path: `${out}/${n}-${tag}.png` });
};
await p.goto(base + '#/play');
await p.waitForTimeout(1200);
await shot('playsetup');
await p.getByRole('button', { name: /Start an Easy puzzle/ }).click();
await p.waitForTimeout(1200);
const cells = p.locator('.board-cell:not(.is-given)');
await cells.nth(5).click();
await shot('playfull');
// a mistake: find a wrong digit for an empty square
await cells.nth(0).click();
for (const d of [1, 2, 3, 4, 5, 6, 7, 8, 9]) {
  await p.keyboard.press(String(d));
  await p.waitForTimeout(80);
  if (await p.locator('.board-cell.is-wrong').count()) break;
  await p.keyboard.press('Control+z');
}
await shot('playfull-mistake');
await p.keyboard.press('Control+z');
await p.locator('.play-coach button').click();
await p.locator('.play-coach button').click();
await shot('playfull-where');
await p.locator('.play-coach button').click();
await shot('playfull-showme');
await p.locator('.play-coach button').click();
await p.getByRole('button', { name: 'Auto-notes' }).click();
await shot('playfull-auto');
await p.getByRole('button', { name: 'Auto-notes' }).click();
await p.waitForTimeout(2800);
await p.getByRole('button', { name: 'New', exact: true }).click();
await shot('playfull-confirm');
await p.keyboard.press('Escape');
await p.getByRole('button', { name: 'Pause' }).click();
await shot('paused');
await p.getByRole('button', { name: 'Keep playing' }).first().click();
// solve with the ladder
for (let k = 0; k < 400; k++) {
  if (await p.locator('.play-solved').count()) break;
  await p.keyboard.press('h');
}
await p.waitForTimeout(1500);
await shot('solved');
await p.getByRole('button', { name: 'Close and see the board' }).click();
await shot('solved-closed');
console.log(tag, eng, 'errors:', JSON.stringify(errs));
await b.close();
