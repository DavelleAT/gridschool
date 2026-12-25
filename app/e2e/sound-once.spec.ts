// The Sound switch on Solved, once: it fits, moves nothing, plays Solved, and doesn't come back.
import { expect, test, type Page } from '@playwright/test';
import {
  S,
  applySessionKey,
  pool,
  saveUseIt,
  savePlay,
  startPlay,
  startUseIt,
  updateUseIt,
  type UseItBoard,
} from '../src/engine';
import { freshSave } from '../src/save/model';
import type { SaveV1 } from '../src/save/types';
import { FIRST_GAPS, SOLUTION } from '../src/screens/intro/introLogic';
import { listen } from './ears';
import { contrastAA, noSideScroll, targets44 } from './play-checks';
import { MASTERED, lesson, open } from './stage-screens';

test.use({ actionTimeout: 5_000 });
test.skip(({ isMobile }) => !isMobile, 'sizes are set in each test: chromium-phone (the one isMobile project) only');

const SHOTS = process.env.SHOTS;
const knob = (page: Page) => page.getByRole('switch', { name: 'Sound' });

/** A real Hard puzzle with one square left, finished. */
async function solve(page: Page, change: (s: SaveV1) => void = () => undefined) {
  const g = await startPlay(2, 2, 'coach');
  const last = g.given.lastIndexOf(0);
  const s = freshSave();
  s.app.welcomed = true;
  s.play.cur[2] = 2;
  s.play.n[2] = 3;
  s.play.level = 2;
  s.play.games['play:2:2'] = savePlay({
    ...g,
    elapsed: 877_000,
    data: { ...g.data, b: g.solution.map((d, i) => (i === last ? 0 : d)) },
  });
  change(s);
  await page.addInitScript((v) => {
    localStorage.setItem('gsnext.save', localStorage.getItem('gsnext.save') ?? v);
  }, JSON.stringify(s));
  await page.goto('./#/play/game');
  await page.evaluate(() => document.fonts.ready);
  await page.getByRole('button', { name: 'Keep playing' }).click();
  await page.locator(`.board [data-i="${String(last)}"]`).click();
  await page.keyboard.press(String(g.solution[last]));
  await expect(page.locator('.is-solved')).toBeVisible();
}
/** Where everything on Solved that isn't the switch is. */
const places = (page: Page) =>
  page.evaluate(() =>
    [...document.querySelectorAll('.stage a, .stage button:not([role="switch"]), .stage .board, .stage h1')].map(
      (e) => {
        const r = e.getBoundingClientRect();
        return [e.textContent, r.x, r.y, r.width, r.height].join(' ');
      },
    ),
  );
/** The switch and its word are in the window, clear of every other button and of the board. */
const clear = (page: Page) =>
  page.evaluate(() => {
    const box = (e: Element) => e.getBoundingClientRect();
    const mine = [...document.querySelectorAll('.sound-once > *')].map(box);
    const others = [
      ...document.querySelectorAll('.stage a, .stage button:not([role="switch"]), .stage .board, .stage h1'),
    ].map((e) => ({ name: e.textContent, r: box(e) }));
    const bad = others.filter(({ r }) =>
      mine.some(
        (m) => m.left < r.right - 0.5 && m.right > r.left + 0.5 && m.top < r.bottom - 0.5 && m.bottom > r.top + 0.5,
      ),
    );
    const out = mine.filter((m) => m.left < 0 || m.top < 0 || m.right > innerWidth);
    return { words: mine.length, over: bad.map((b) => b.name.slice(0, 20)), out: out.length };
  });

for (const [w, h] of [
  [320, 568],
  [375, 667],
  [402, 812],
  [768, 1024],
  [844, 390],
  [1440, 900],
] as const)
  for (const theme of ['light', 'dark'] as const)
    test(`${String(w)}x${String(h)} ${theme}: it fits, and Solved’s buttons are where they are without it`, async ({
      page,
    }) => {
      await page.setViewportSize({ width: w, height: h });
      await page.emulateMedia({ colorScheme: theme, reducedMotion: 'reduce' });
      await solve(page, (s) => {
        s.settings.theme = theme;
        s.settings.textSize = w === 320 || w === 768 ? 'bigger' : 'default';
      });
      // the home bar's 34px on a phone with one
      if (h === 812) await page.addStyleTag({ content: ':root { --safe-b: 34px !important; }' });
      await expect(knob(page)).toBeVisible();
      await page.waitForTimeout(1000);
      const shot = async (name: string) => {
        if (SHOTS) await page.screenshot({ path: `${SHOTS}/solved-${name}-${String(w)}-${theme}.png` });
      };
      await shot('off');
      // on a phone it's under the board, on the line of "This puzzle can use"; its word is never on the switch (F10)
      const at = await page.evaluate(() => {
        const r = (q: string) => (document.querySelector(q) as Element).getBoundingClientRect();
        const word = r('.sound-once label'),
          knob = r('.sound-once .ui-switch'),
          can = r('.play-won-can');
        return {
          below: knob.top >= r('.board').bottom && knob.bottom <= can.bottom + 0.5,
          apart: word.right <= knob.left,
        };
      });
      expect(at).toEqual({ below: w < 480, apart: true });
      expect(await clear(page)).toEqual({ words: 2, over: [], out: 0 });
      await contrastAA(page);
      await targets44(page);
      await noSideScroll(page);
      const withIt = await places(page);
      await knob(page).click();
      await expect(knob(page)).toHaveAttribute('aria-checked', 'true');
      await page.waitForTimeout(500);
      await shot('on');
      await page.locator('.sound-once').evaluate((e) => {
        e.remove();
      });
      expect(await places(page)).toEqual(withIt);
    });

/** The first sudoku, solved. */
async function first(page: Page) {
  await open(page, 'intro/10', 'light');
  for (const i of FIRST_GAPS) {
    await page.locator(`.board [data-i="${String(i)}"]`).click();
    await page.keyboard.press(String(SOLUTION[i]));
  }
}
/** A puzzle of a mastered skill, solved: the solve that masters one goes straight on to its Mastered screen. */
async function useIt(page: Page) {
  const t = S.HIDDEN_SINGLE;
  const p = pool(t, 'apply')[0];
  let s = startUseIt(t, 0) as UseItBoard;
  const gaps = [...s.sol.keys()].filter((i) => !s.b[i]);
  for (const i of gaps.slice(0, -1))
    s = updateUseIt({ ...s, sel: i }, { type: 'place', cell: i, digit: s.sol[i] ?? 0 }).board;
  const at = gaps.at(-1) ?? 0;
  await open(page, 'learn/hiddensingle/useit', 'light', (x: SaveV1) => {
    lesson(x, 'hiddensingle', { ...MASTERED, applyDone: [], applyIdx: 0 });
    if (p) x.learn.sessions[applySessionKey(t, p)] = saveUseIt(s);
  });
  await page.locator(`.board [data-i="${String(at)}"]`).click();
  await page.keyboard.press(String(s.sol[at]));
}
for (const [name, finish] of [
  ['the first sudoku', first],
  ['a lesson’s puzzle', useIt],
] as const)
  test(`${name} ends with it too, and it fits`, async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 667 });
    await finish(page);
    await expect(knob(page)).toBeVisible();
    for (const [w, h] of [
      [320, 568],
      [375, 667],
      [844, 390],
      [1440, 900],
    ] as const) {
      await page.setViewportSize({ width: w, height: h });
      await page.waitForTimeout(w === 320 ? 1200 : 300);
      if (SHOTS) await page.screenshot({ path: `${SHOTS}/${finish.name}-${String(w)}-light.png` });
      expect(await clear(page)).toEqual({ words: 2, over: [], out: 0 });
      await targets44(page);
    }
    const withIt = await places(page);
    await knob(page).click();
    await expect(knob(page)).toHaveAttribute('aria-checked', 'true');
    await page.locator('.sound-once').evaluate((e) => {
      e.remove();
    });
    expect(await places(page)).toEqual(withIt);
  });

test('on plays Solved from the first tap; off stops it; it isn’t on the next Solved, nor after a reload', async ({
  page,
}) => {
  await listen(page);
  await solve(page);
  expect(await page.evaluate(() => window.ears.started.length)).toBe(0);
  await knob(page).click();
  await expect.poll(() => page.evaluate(() => window.ears.started.length)).toBe(1);
  // Solved is the long one
  expect(await page.evaluate(() => window.ears.started[0]?.buffer.duration ?? 0)).toBeGreaterThan(2);
  await knob(page).click();
  await expect(knob(page)).toHaveAttribute('aria-checked', 'false');
  await page.reload();
  await expect(page.locator('.board')).toBeVisible();
  await expect(knob(page)).toHaveCount(0);
});

test('shown and not touched, it’s spent: another tab, or a reload, doesn’t show it', async ({ page, context }) => {
  await solve(page);
  await expect(knob(page)).toBeVisible();
  const saved = () =>
    page.evaluate(() => (JSON.parse(localStorage.getItem('gsnext.save') ?? '{}') as SaveV1).app.soundMet);
  expect(await saved()).toBe(true);
  const other = await context.newPage();
  await other.goto('./#/play/game');
  await expect(other.locator('.is-solved, .board, main').first()).toBeVisible();
  await other.waitForTimeout(500);
  await expect(knob(other)).toHaveCount(0);
  await page.reload();
  await page.waitForTimeout(500);
  await expect(knob(page)).toHaveCount(0);
});

test('a replay takes its place, and Back brings it back', async ({ page }) => {
  await solve(page);
  const tile = page.getByRole('group', { name: 'This puzzle can use' }).getByRole('button').first();
  await tile.click();
  await expect(knob(page)).toHaveCount(0);
  await page.getByRole('button', { name: 'Back to Solved' }).click();
  await expect(knob(page)).toBeVisible();
});

test('with Sound on, or once the switch has been used, Solved is as it was', async ({ page }) => {
  await solve(page, (s) => {
    s.settings.sound = true;
  });
  await expect(knob(page)).toHaveCount(0);
});
