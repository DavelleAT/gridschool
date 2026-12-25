// A real save from when a level had 40 puzzles, with puzzle 45 half done at each level, opened in the built app: Play,
// Today and each puzzle show what that version showed, and Start over keeps the puzzle. (Its backup code and restore:
// src/screens/play/olderSave.test.ts.)
import { expect, test, type Page } from '@playwright/test';
import { SAVE_TEXT } from '../src/screens/play/__tests__/da45b8bSave';

interface Game {
  elapsed: number;
  data: { b: number[] };
}
const SAVE = JSON.parse(SAVE_TEXT) as { play: { games: Record<string, Game> } };
const boardOf = (L: number) => SAVE.play.games[`play:${String(L)}:45`]?.data.b.map((d) => (d ? String(d) : '')) ?? [];
/** What da45b8b showed for each, Easy to Expert. */
const DONE = ['6% done', '8% done', '9% done', '10% done'];
const NAMES = ['Easy', 'Medium', 'Hard', 'Expert'];

const board = (page: Page) => page.getByRole('grid', { name: 'Sudoku board' });
const digits = (page: Page) =>
  page.evaluate(() =>
    Array.from(
      { length: 81 },
      (_, i) => document.querySelector(`.board [data-i="${String(i)}"] .board-digit`)?.textContent ?? '',
    ),
  );

test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.addInitScript((save) => {
    if (!localStorage.getItem('gsnext.save')) localStorage.setItem('gsnext.save', save);
  }, SAVE_TEXT);
});

test('Play and Today show the four left open, and each opens as it was', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('./#/today');
  await expect(page.getByRole('button', { name: /Expert puzzle.*10% done/ })).toBeVisible();

  await page.goto('./#/play');
  const card = (L: number) =>
    page.locator('.play-resume').filter({ has: page.getByRole('heading', { name: NAMES[L] ?? '', exact: true }) });
  await expect(page.locator('.play-resume')).toHaveCount(4);
  // Expert's was played last, so it's first in the strip
  await expect(page.locator('.play-resume h2').first()).toHaveText('Expert');
  for (const L of [3, 0, 1, 2]) {
    await expect(card(L).getByText(DONE[L] ?? '', { exact: true })).toBeVisible();
    await expect(card(L).locator('.play-mini i')).toHaveText(boardOf(L));
  }
  // your numbers, the six put in, told from the given ones
  await expect(card(3).locator('.play-mini i.is-mine')).toHaveCount(6);

  for (const L of [3, 0, 1, 2]) {
    await page.goto('./#/play');
    await card(L).getByRole('button', { name: 'Keep playing' }).click();
    await expect(board(page)).toBeVisible();
    await expect.poll(() => digits(page)).toEqual(boardOf(L));
  }
  expect(errors).toEqual([]);
});

test('Start over on one of them clears it and keeps the puzzle, after a reload too', async ({ page }) => {
  await page.goto('./#/play');
  await page.getByRole('button', { name: 'Keep playing' }).first().click();
  await expect.poll(() => digits(page)).toEqual(boardOf(3));
  const givens = await board(page).locator('.is-given .board-digit').allTextContents();
  await page.getByRole('button', { name: 'Pause' }).click();
  await page.getByRole('button', { name: 'Start over' }).click();
  await page.getByRole('dialog', { name: 'Start over?' }).getByRole('button', { name: 'Yes, start over' }).click();
  await expect(board(page).locator('.is-user')).toHaveCount(0);
  await expect(board(page).locator('.is-given .board-digit')).toHaveText(givens);
  await page.reload();
  // a reload opens it paused
  await page.getByRole('button', { name: 'Keep playing' }).click();
  await expect(board(page)).toBeVisible();
  await expect(board(page).locator('.is-given .board-digit')).toHaveText(givens);
});
