// The line under the board: as wide and thick as the one on top, in the color of the board's own box lines, where the
// board ends on the open page. It takes no room.
import { expect, test, type Page } from '@playwright/test';
import { IDS, ORDER, S, playPuzzle, puzzleCode } from '../src/engine';
import type { SaveV1 } from '../src/save';
import { MASTERED, SIZES, lesson, noConsoleErrors, open } from './stage-screens';
import { roundOn } from './round-end';

noConsoleErrors();

const all = (s: SaveV1) => {
  s.app.intro = 'done';
  for (const t of ORDER)
    lesson(s, IDS[t] ?? '', { ...MASTERED, attempts: [{ ok: true, time: Date.now() - 86_400_000 }] });
};
const practice = (s: SaveV1) => {
  lesson(s, 'hiddensingle', { seen: true, warm: true });
  s.learn.sessions['drill:hiddensingle:drill'] = roundOn(S.HIDDEN_SINGLE, 'explain');
};
const SCREENS: [string, string, (s: SaveV1) => void][] = [
  ['a lesson', 'learn/xwing/watch', all],
  ['the warm-up', 'learn/hiddensingle/practice', (s) => (s.app.intro = 'done')],
  ['Practice', 'learn/hiddensingle/practice', practice],
  ['a level check', 'learn/checkpoint/basics/start', all],
  ['Spot', 'learn/xwing/spot', all],
  ['the mix', 'keep', all],
  ['What do you see?', 'see', all],
  ['How sudoku works', 'intro/2', () => undefined],
];

/** The line on top of the board and the one under it, as they're drawn; null where there's none. */
const lines = (page: Page) =>
  page.evaluate(() => {
    const board = document.querySelector('.stage .board') as HTMLElement;
    const top = document.querySelector('.stage > .ui-field') as HTMLElement;
    const foot = document.querySelector('.stage > .ui-field ~ :is(.teach-foot, .from-foot)') as HTMLElement;
    const [b, t, f] = [board, top, foot].map((e) => e.getBoundingClientRect()) as [DOMRect, DOMRect, DOMRect];
    const [ts, fs] = [getComputedStyle(top), getComputedStyle(foot)];
    const high = parseFloat(ts.borderBottomWidth);
    const under = fs.backgroundImage === 'none' ? null : fs;
    // a puzzle's link: the board is in a box of its own, with its line under it and the buttons at the bottom
    const own = document.querySelector<HTMLElement>('.from-board');
    const os = own && getComputedStyle(own, '::after');
    const o = own?.getBoundingClientRect(),
      inside = own?.firstElementChild?.getBoundingClientRect();
    return {
      top: high ? { x: t.x, w: t.width, high, color: ts.borderBottomColor, gap: Math.round(b.y - t.bottom) } : null,
      under:
        own && o && os?.content === '""'
          ? {
              x: o.x,
              w: parseFloat(os.width),
              high: parseFloat(os.height),
              color: os.backgroundColor,
              gap: Math.round(o.y + (inside?.height ?? 0) - b.bottom),
            }
          : under && {
              x: f.x,
              w: f.width,
              high: parseFloat(under.backgroundSize.split(' ')[1] ?? ''),
              color: /rgba?\([^)]*\)/.exec(under.backgroundImage)?.[0],
              gap: Math.round(f.y - b.bottom),
            },
      box: getComputedStyle(board).backgroundColor,
      // nothing stands on it
      clear:
        Math.min(...[...foot.children].map((e) => e.getBoundingClientRect().y).filter((y) => y > 0)) -
        (own ? b.bottom : f.y),
    };
  });

for (const [w, h] of SIZES)
  test(`${String(w)}x${String(h)}: the board ends on a line like the one it starts under`, async ({ page }) => {
    test.setTimeout(90_000);
    await page.setViewportSize({ width: w, height: h });
    const given = (await playPuzzle(0, 3)).given.join('');
    // beside the board there's no line on top, and none under it
    const beside = w > h && (w >= 1000 || h < 600);
    for (const theme of ['light', 'dark'] as const)
      for (const [name, route, save] of [...SCREENS, ['a puzzle’s link', 'from/' + puzzleCode(given), all] as const]) {
        await open(page, route, theme, (s) => {
          if (theme === 'dark') s.settings.textSize = 'bigger';
          save(s);
        });
        await expect(page.locator('.stage .board')).toBeVisible();
        const at = await lines(page);
        if (beside) expect(at, `${name}, ${theme}`).toMatchObject({ under: null });
        else {
          expect(at.top, `${name}, ${theme}`).toMatchObject({ high: 3, gap: 0 });
          expect(at.under, `${name}, ${theme}`).toEqual({ ...at.top, color: at.box });
          expect(at.clear, `${name}, ${theme}: the buttons are under it`).toBeGreaterThanOrEqual(6);
        }
      }
  });
