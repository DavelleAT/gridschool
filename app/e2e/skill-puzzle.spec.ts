// Play's column with a puzzle for the newest skill on top, the levels past the player dark, and the skill's puzzle from
// its start to Solved: kept like any other, and on Today.
import { expect, test, type Page } from '@playwright/test';
import { IDS, MAIN, S, skillPuzzle, solutions, type Technique } from '../src/engine';
import { freshLesson } from '../src/save/legacy';
import { freshSave } from '../src/save/model';
import type { LessonProgress, SaveV1 } from '../src/save/types';
import { contrastAA, noSideScroll, targets44 } from './play-checks';

// each test sets its own sizes: once, in one project
test.use({ actionTimeout: 5_000 });
test.skip(({ isMobile }) => !isMobile, 'sizes are set in each test: chromium-phone (the one isMobile project) only');

/** Someone who has learned every skill up to one. */
async function play(
  page: Page,
  upTo: Technique | null,
  change?: (s: SaveV1) => void,
  theme: 'light' | 'dark' = 'light',
) {
  const s = freshSave();
  s.app.welcomed = true;
  s.settings.theme = theme;
  if (upTo !== null)
    s.learn.lessons = Object.fromEntries(
      MAIN.slice(0, MAIN.indexOf(upTo) + 1).map((t): [string, LessonProgress] => [
        IDS[t] ?? '',
        { ...freshLesson(), learned: true, passed: true, mastered: true, stage: 'done' },
      ]),
    );
  change?.(s);
  await page.emulateMedia({ colorScheme: theme, reducedMotion: 'reduce' });
  await page.addInitScript((v) => {
    localStorage.setItem('gsnext.save', localStorage.getItem('gsnext.save') ?? v);
  }, JSON.stringify(s));
  await page.goto('./#/play');
  await page.evaluate(() => document.fonts.ready);
  await expect(page.locator('.play-go')).toBeVisible();
}
const rows = (page: Page) => page.getByRole('radiogroup', { name: /level/i }).getByRole('radio');
const start = (page: Page) => page.locator('.play-go');
const board = (page: Page) => page.getByRole('grid', { name: 'Sudoku board' });
const put = async (page: Page, i: number, n: number) => {
  await board(page)
    .locator(`[data-i="${String(i)}"]`)
    .click();
  await page.keyboard.press(String(n));
};
const shown = (page: Page) => board(page).locator('.board-digit').allInnerTexts();

test('the newest skill’s puzzle is on top and chosen; levels past the player are dark, say how far, and can be started', async ({
  page,
}) => {
  await play(page, S.XWING, (s) => {
    s.stats = { solved: [2, 0, 0, 0], best: [298, null, null, null] };
  });
  await expect(rows(page)).toHaveCount(5);
  await expect(rows(page).nth(0)).toBeChecked();
  await expect(rows(page).nth(0)).toHaveAccessibleName('Uses X-Wing');
  await expect(start(page)).toHaveText('Start a puzzle with X-Wings');
  await expect(rows(page).nth(1)).toHaveAccessibleName('Easy, best time 4 minutes 58 seconds');
  await expect(rows(page).nth(2)).toHaveAccessibleName('Medium');
  await expect(rows(page).nth(3)).toHaveAccessibleName('Hard, can use five skills you haven’t learned');
  await expect(rows(page).nth(4)).toHaveAccessibleName('Expert, can use six skills you haven’t learned');
  await expect(page.locator('.play-level.is-ahead')).toHaveCount(2);
  // the number and the name, and a best time: nothing else is on a row, and nothing under the list
  await expect(rows(page).nth(3)).toHaveText('3Hard');
  await expect(page.getByText(/can use|new skill/)).toHaveCount(0);
  // the keys reach all five, and wrap
  await rows(page).nth(0).focus();
  await page.keyboard.press('ArrowUp');
  await expect(rows(page).nth(4)).toBeChecked();
  await expect(rows(page).nth(0)).toHaveText('Uses X-Wing');
  await start(page).click();
  await expect(board(page)).toBeVisible();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Expert puzzle');
});

test('before a skill has puzzles there’s no row for one: the page opens on the level', async ({ page }) => {
  await play(page, S.ELIM);
  await expect(rows(page)).toHaveCount(4);
  await expect(rows(page).nth(0)).toBeChecked();
  await expect(start(page)).toHaveText('Start an Easy puzzle');
});

test('a skill’s puzzle is kept like any other: leave, reload, Play, Today, pause, start over', async ({ page }) => {
  await play(page, S.XWING);
  const given = await skillPuzzle(S.XWING, 0);
  const solution = solutions(given, 1)[0] ?? [];
  const at = given.flatMap((n, i) => (n ? [] : [i]));
  const top = [0, 1, 2].flatMap((r) => [3, 4, 5, 6, 7, 8].map((c) => String(given[r * 9 + c] || '')));
  await expect(page.locator('.play-deal > i')).toHaveText(top);
  await start(page).click();
  await expect(page).toHaveURL(/#\/play\/skill$/);
  await expect(page.locator('nav.tabbar')).toHaveCount(0);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('X-Wing puzzle');
  await expect(board(page).locator('.is-given')).toHaveCount(given.filter(Boolean).length);
  for (const i of at.slice(0, 3)) await put(page, i, solution[i] ?? 0);
  const before = await shown(page);
  // a reload opens it paused, with everything in place
  await page.reload();
  await page.getByRole('button', { name: 'Keep playing' }).click();
  expect(await shown(page)).toEqual(before);
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(board(page).locator(`[data-i="${String(at[2])}"] .board-digit`)).toHaveCount(0);
  await page.getByRole('button', { name: 'Leave puzzle' }).click();
  await expect(page.locator('.play-resume')).toContainText('X-Wing');
  await expect(page.locator('.play-resume')).toContainText(/\d+% done/);

  // Today lists it the way it lists a level's, and opens it
  await page.goto('./#/today');
  await page.getByRole('button', { name: /^X-Wing puzzle \d+% done/ }).click();
  await expect(page).toHaveURL(/#\/play\/skill$/);
  await expect(board(page)).toBeVisible();
  await page.getByRole('button', { name: 'Pause' }).click();
  await page.getByRole('button', { name: 'Start over' }).click();
  await page.getByRole('button', { name: 'Yes, start over' }).click();
  await expect(board(page).locator('.board-digit')).toHaveCount(given.filter(Boolean).length);

  // a level started since is the one Play and Today lead with, and the skill's is still there
  await page.getByRole('button', { name: 'Leave puzzle' }).click();
  await page.getByRole('radio', { name: 'Medium' }).click();
  await start(page).click();
  await page.getByRole('button', { name: 'Leave puzzle' }).click();
  await expect(page.locator('.play-resume h2')).toHaveText(['Medium', 'X-Wing']);
  await expect(page.locator('.play-resume').nth(1)).not.toContainText('% done');
  await page.goto('./#/today');
  await expect(page.locator('.today-list')).toContainText('Medium puzzle');
});

test('a new one asks before it ends the one open', async ({ page }) => {
  await play(page, S.XWING);
  await start(page).click();
  await page.getByRole('button', { name: 'Leave puzzle' }).click();
  // its row is picked for them once: from then on the page opens on the level played last (I2)
  await expect(start(page)).toHaveText('Start an Easy puzzle');
  await page.getByRole('radio', { name: 'Uses X-Wing' }).click();
  await start(page).click();
  const dlg = page.getByRole('dialog', { name: 'Start a new puzzle?' });
  await expect(dlg).toContainText('You left an X-Wing puzzle open. A new one ends it.');
  await dlg.getByRole('button', { name: 'Yes, new puzzle' }).click();
  await expect(board(page)).toBeVisible();
  const second = await skillPuzzle(S.XWING, 1);
  await expect(board(page).locator('.is-given .board-digit')).toHaveText(second.filter(Boolean).map(String));
});

test('solved: the time with no best, its skills, and the next one is for the same skill', async ({ page }) => {
  const given = await skillPuzzle(S.XWING, 0);
  const solution = solutions(given, 1)[0] ?? [];
  const last = given.lastIndexOf(0);
  await play(page, S.XWING);
  await start(page).click();
  for (const [i, n] of given.entries()) if (!n && i !== last) await put(page, i, solution[i] ?? 0);
  await put(page, last, solution[last] ?? 0);
  await expect(page.locator('.is-solved')).toBeVisible();
  await expect(page.locator('.play-won-time p')).toHaveCount(0);
  await expect(page.getByRole('group', { name: 'This puzzle can use' })).toContainText('X-Wing');
  await expect(page.locator('.play-won-tile.is-marked')).toHaveCount(0);
  await page.getByRole('button', { name: 'New puzzle' }).click();
  const second = await skillPuzzle(S.XWING, 1);
  await expect(board(page).locator('.is-given .board-digit')).toHaveText(second.filter(Boolean).map(String));
  // (a change is written a moment later)
  const stored = () => page.evaluate(() => JSON.parse(localStorage.getItem('gsnext.save') ?? '{}') as SaveV1);
  await expect
    .poll(async () => (await stored()).learn.sessions['play:skill'])
    .toMatchObject({ id: 'xwing', n: { xwing: 2 }, solved: 1 });
  expect((await stored()).stats).toEqual(freshSave().stats);
});

// from the Home Screen an iPhone gives the page 402x812, with 34px of it under the home bar
for (const [w, h, safe] of [
  [375, 667, 0],
  [402, 714, 0],
  [402, 812, 34],
  [768, 1024, 0],
  [1280, 800, 0],
] as const)
  for (const theme of ['light', 'dark'] as const)
    test(`${String(w)}x${String(h)} ${theme}: with a puzzle open, all five rows show and the new puzzle button clears the tab bar`, async ({
      page,
    }) => {
      await page.setViewportSize({ width: w, height: h });
      const cdp = await page.context().newCDPSession(page);
      await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: { bottom: safe } });
      await play(page, S.XWING, undefined, theme);
      await targets44(page);
      await contrastAA(page);
      await start(page).click();
      await page.getByRole('button', { name: 'Leave puzzle' }).click();
      await expect(page.locator('.play-resume')).toBeVisible();
      const gap = async () => {
        const [a, bar] = [await start(page).boundingBox(), await page.locator('nav.tabbar').boundingBox()];
        return a && bar ? bar.y - (a.y + a.height) : -1;
      };
      await expect.poll(gap).toBeGreaterThanOrEqual(4);
      await page.getByRole('radio', { name: 'Uses X-Wing' }).click();
      await page.waitForTimeout(400);
      expect(await gap()).toBeGreaterThanOrEqual(4);
      await expect(rows(page)).toHaveCount(5);
      await targets44(page);
      await contrastAA(page);
      await noSideScroll(page);
    });
