// Play's screens, on the built app: setup, a puzzle, a mistake, the hint's steps, paused, Start over, solved.
// node scripts/play-shots.mjs <width> <height> <light|dark> <outdir> [engine=chromium]   (BASE: the app's address)
import { chromium, webkit } from '@playwright/test';
const [w, h, scheme, out, eng = 'chromium'] = process.argv.slice(2);
const base = process.env.BASE || 'http://localhost:5291/gridschool/';
const tag = `${w}x${h}-${scheme}`;
const b = await (eng === 'webkit' ? webkit : chromium).launch();
try {
  const ctx = await b.newContext({
    viewport: { width: +w, height: +h },
    deviceScaleFactor: 2,
    hasTouch: +w < 900,
    colorScheme: scheme,
    reducedMotion: 'reduce',
  });
  const p = await ctx.newPage();
  p.setDefaultTimeout(10_000);
  const errs = [];
  p.on('console', (m) => {
    if (m.type() === 'error') errs.push(m.text());
  });
  p.on('pageerror', (e) => errs.push(e.message));
  const shot = async (n) => {
    await p.waitForTimeout(250);
    await p.screenshot({ path: `${out}/${n}-${tag}.png` });
  };
  const button = (name) => p.getByRole('button', { name });
  // the lightbulb: its key names the next step of the hint
  const hint = p.getByRole('toolbar').locator('[aria-keyshortcuts$="H"]');

  await p.goto(base + '#/play');
  await button('Start an Easy puzzle').waitFor();
  await p.evaluate('document.fonts.ready.then(() => true)');
  await shot('playsetup');
  await button('Start an Easy puzzle').click();
  const cells = p.getByRole('grid', { name: 'Sudoku board' }).locator('.board-cell:not(.is-given)');
  await cells.nth(5).click();
  await shot('playfull');

  // a mistake: find a wrong digit for an empty square
  await cells.nth(0).click();
  for (let d = 1; d <= 9; d++) {
    await p.keyboard.press(String(d));
    await p.waitForTimeout(80);
    if (await p.locator('.board-cell.is-wrong').count()) break;
    await p.keyboard.press('Control+z');
  }
  await shot('playfull-mistake');
  await button('Undo').click();

  for (const name of ['hint', 'where', 'showme']) {
    await hint.click();
    await shot(`playfull-${name}`);
  }
  await hint.click(); // Do it

  await button('Pause').click();
  await button('Keep playing').waitFor();
  await shot('paused');
  await button('Start over').click();
  await p.getByRole('dialog').waitFor();
  await shot('paused-startover');
  await p.keyboard.press('Escape');
  await p.getByRole('dialog').waitFor({ state: 'hidden' });
  await button('Keep playing').click();

  // solve with the hint's steps
  const solved = p.getByRole('heading', { level: 1, name: /^Solved in/ });
  for (let k = 0; k < 400 && !(await solved.count()); k++) await p.keyboard.press('h');
  await solved.waitFor();
  await p.waitForTimeout(1500);
  await shot('solved');
  console.log(tag, eng, 'errors:', JSON.stringify(errs));
} finally {
  await b.close();
}
