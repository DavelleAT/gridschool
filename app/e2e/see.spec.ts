// "What do you see?" on the built app: from Today and back, three boards, the end and one long puzzle; on every size, with
// nothing moving; by keyboard alone; and what's saved. The moves are the engine's own, read off the board on screen.
import { expect, test, type Page } from '@playwright/test';
import {
  SEE_SKILLS,
  IDS,
  ORDER,
  S,
  byStrike,
  hintMove,
  movesOn,
  values,
  type SeeBoard,
  type Technique,
} from '../src/engine';
import type { SaveV1 } from '../src/save';
import { MASTERED, SIZES, button, cell, fits, lesson, noConsoleErrors, open, readSave } from './stage-screens';

noConsoleErrors();

const PAIRS = new Set<Technique>([S.NAKED_SUBSET, S.HIDDEN_SUBSET]);
const DAY = 86_400_000;
const localDay = (at: number) => {
  const d = new Date(at);
  return `${String(d.getFullYear())}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
/** The Basics and both pairs mastered, the mix done yesterday: today is this one's turn. */
const ready = (s: SaveV1) => {
  s.app.intro = 'done';
  for (const t of ORDER)
    if (!SEE_SKILLS.includes(t) || PAIRS.has(t))
      lesson(s, IDS[t] ?? '', { ...MASTERED, attempts: [{ ok: true, time: Date.now() - DAY }] });
  const yesterday = localDay(Date.now() - DAY);
  s.today.days = [yesterday];
  s.today.streak = { days: [yesterday], did: { [yesterday]: ['keep'] } };
};
const onBoard = async (page: Page): Promise<SeeBoard> => {
  const said = await page.locator('.stage .board-cell').evaluateAll((all) => all.map((e) => e.ariaLabel ?? ''));
  const b = said.map((x) => Number(/^Row \d, column \d, (\d)/.exec(x)?.[1] ?? 0));
  const m = said.map((x) =>
    (/notes ([\d ]+)/.exec(x)?.[1] ?? '')
      .split(' ')
      .filter(Boolean)
      .reduce((sum, n) => sum | (1 << (Number(n) - 1)), 0),
  );
  return { b, m, given: b.map(Boolean) };
};
const theirs = (at: SeeBoard) => {
  const cut = hintMove(movesOn(at), PAIRS)?.cut[0];
  if (!cut) throw new Error('no move of theirs');
  return cut;
};
/** A note that has to stay. */
const stays = (at: SeeBoard): [number, number] => {
  const all = movesOn(at);
  for (const [i, x] of at.m.entries())
    for (const n of values(x)) if (!at.b[i] && !byStrike(at, all, PAIRS, i, n)) return [i, n];
  throw new Error('every note goes');
};
const strike = async (page: Page, [i, n]: readonly [number, number]) => {
  if (!(await page.locator('.see-open').count())) await cell(page, i).click();
  await button(page, `Erase ${String(n)}`).click();
};
const headline = (page: Page) => page.locator('.ask-said h2');
/** Finds each board's move, up to the end. */
const threeBoards = async (page: Page, each?: (k: number) => Promise<void>) => {
  for (let k = 0; k < 3; k++) {
    await expect(button(page, 'Hint')).toBeVisible();
    await strike(page, theirs(await onBoard(page)));
    await expect(headline(page)).toHaveText(/^You saw an? .+\.$/);
    await each?.(k);
    await button(page, 'Next').click();
  }
};

test('Today offers it in the mix’s place; three boards fill the day, and Close goes back', async ({ page }) => {
  await open(page, 'see', 'light', ready);
  const had = async () => ((await readSave(page)).learn.sessions.see as { had: number[] } | undefined)?.had ?? [];
  // the board it opened on has been seen
  await expect.poll(async () => (await had()).length).toBe(1);
  await page.goto('./#/today');
  await page.getByRole('link', { name: 'What do you see?' }).click();
  await expect(headline(page)).toHaveText('Erase a note that can’t be right.');
  await threeBoards(page);
  await expect(page.getByRole('heading', { name: 'You saw' })).toBeVisible();
  await expect(page.locator('.see-end li')).toHaveCount(3);
  await button(page, 'Back to Today').click();
  const row = page.getByRole('link', { name: /What do you see\?/ });
  await expect(row).toContainText('done today');
  await expect(page.getByText('Spot a mix of skills')).toHaveCount(0);
  await expect.poll(async () => new Set(await had()).size).toBe(4);
  const today = localDay(Date.now());
  await expect.poll(async () => (await readSave(page)).today.streak.did[today]).toEqual(['keep']);
  const s = await readSave(page);
  expect(s.learn.sessions.see).toMatchObject({ day: today, turn: 'see', long: [] });
  // three right answers, for the skills they were
  const right = [...PAIRS].flatMap((t) => s.learn.lessons[IDS[t] ?? '']?.attempts ?? []);
  expect(right.filter((x) => x.ok)).toHaveLength(2 + 3);
});

test('a wrong tap, a hint and leaving halfway: the day counts, and nothing goes down', async ({ page }) => {
  await open(page, 'see', 'light', ready);
  const before = await readSave(page);
  await strike(page, stays(await onBoard(page)));
  await expect(headline(page)).toHaveText('Not yet.');
  await button(page, 'Hint').click();
  await button(page, 'Where?').click();
  await button(page, 'Show me').click();
  await expect(headline(page)).toHaveText(/^It’s an? .+\.$/);
  await button(page, 'Next').click();
  await button(page, 'Back to Today').click();
  await expect(page).toHaveURL(/#\/today$/);
  // the save is written a moment after the last change
  const today = localDay(Date.now());
  await expect.poll(async () => (await readSave(page)).today.days).toContain(today);
  const after = await readSave(page);
  expect(after.learn.lessons).toEqual(before.learn.lessons);
  expect(after.stats).toEqual(before.stats);
  expect(after.today.streak.did[today]).toBeUndefined();
  // it opens fresh: two boards had, and none of them again
  await page.getByRole('link', { name: 'What do you see?' }).click();
  await expect(page.getByRole('img', { name: 'Board 1 of 3' })).toBeVisible();
  const had = async () => ((await readSave(page)).learn.sessions.see as { had: number[] }).had;
  await expect.poll(async () => new Set(await had()).size).toBe(3);
});

for (const [w, h] of [...SIZES, [844, 390] as const])
  for (const text of ['default', 'bigger'] as const)
    test(`${String(w)}x${String(h)}, ${text} text: it all fits, and the board never moves`, async ({ page }) => {
      await page.setViewportSize({ width: w, height: h });
      await open(page, 'see', w === 402 ? 'dark' : 'light', (s) => {
        ready(s);
        s.settings.textSize = text;
      });
      const at = await fits(page, 'the first board');
      const still = async (what: string) => {
        expect(await fits(page, what), `${what}: where the board is`).toEqual(at);
        expect(
          await page.locator('.teach-say').evaluate((e) => e.scrollHeight - e.clientHeight),
          `${what}: the words fit`,
        ).toBeLessThanOrEqual(1);
      };
      await strike(page, stays(await onBoard(page)));
      await still('not yet');
      await button(page, 'Hint').click();
      await still('Hint');
      await button(page, 'Where?').click();
      await still('Where?');
      await threeBoardsFrom(page, still);
      const end = page.locator('.see-end .teach-field');
      expect(await end.evaluate((e) => e.scrollHeight - e.clientHeight), 'the end fits').toBeLessThanOrEqual(0);
      // each one opens its own board again, with the answer on it, where the round's boards were (F4)
      const rows = page.locator('.see-end li');
      const place = await rows.last().boundingBox();
      for (const k of [0, 1, 2]) {
        const name = (await rows.nth(k).innerText()).trim().toLowerCase();
        await rows.nth(k).click();
        await expect(headline(page)).toHaveText(new RegExp(`${name}\\.$`, 'i'));
        await expect(page.locator('.stage .board-cell[aria-label*="crossed out"]').first()).toBeAttached();
        await still(`looking back at ${name}`);
        await button(page, 'Back').click();
        await expect(rows.nth(k).getByRole('button')).toBeFocused();
        expect(await rows.last().boundingBox()).toEqual(place);
      }
      await button(page, 'Solve one long puzzle').click();
      await expect(headline(page)).toHaveText('What do you see?');
      await still('the long puzzle');
    });
/** The first of them shown (its hint is up), the others found. */
async function threeBoardsFrom(page: Page, still: (what: string) => Promise<void>) {
  await button(page, 'Show me').click();
  await still('shown');
  if (await button(page, 'What else?').count()) {
    await button(page, 'What else?').click();
    await still('What else?');
  }
  await button(page, 'Next').click();
  for (const k of [2, 3]) {
    await expect(page.getByRole('img', { name: `Board ${String(k)} of 3` })).toBeVisible();
    await strike(page, theirs(await onBoard(page)));
    await expect(button(page, 'Next')).toBeVisible();
    await still(`board ${String(k)}`);
    await button(page, 'Next').click();
  }
}

test('looking back at a board by keyboard: Escape goes to the end, and from there it leaves', async ({ page }) => {
  await open(page, 'see', 'light', ready);
  await threeBoards(page);
  const row = page.locator('.see-end li').first().getByRole('button');
  await row.focus();
  await page.keyboard.press('Enter');
  await expect(headline(page)).toHaveText(/^You saw an? .+\.$/);
  await expect(button(page, 'Hint')).toHaveCount(0);
  await expect(button(page, 'Next')).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(row).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(page).toHaveURL(/#\/today$/);
});

test('every square’s open notes are on the board, 44px or more, and never over their own square', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await open(page, 'see', 'light', ready);
  const { b } = await onBoard(page);
  for (const i of b.flatMap((v, k) => (v ? [] : [k]))) {
    await cell(page, i).click();
    const notes = page.locator('.see-open');
    await expect(notes).toBeVisible();
    const box = await notes.boundingBox();
    const square = await cell(page, i).boundingBox();
    if (!box || !square) throw new Error('not on screen');
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(320);
    expect(box.y >= square.y + square.height || box.y + box.height <= square.y).toBe(true);
    for (const e of await notes.getByRole('button').all()) {
      const key = await e.boundingBox();
      expect(key?.width).toBeGreaterThanOrEqual(44);
      expect(key?.height).toBeGreaterThanOrEqual(44);
    }
    await page.keyboard.press('Escape');
    await expect(notes).toHaveCount(0);
    await expect(cell(page, i)).toBeFocused();
  }
});

test('the whole round and a long puzzle, by keyboard alone', async ({ page }) => {
  await open(page, 'see', 'light', ready);
  const find = async () => {
    const [i, n] = theirs(await onBoard(page));
    // to the board, as Tab does: it's one stop
    await page.locator('.stage .board-cell[tabindex="0"]').focus();
    await page.keyboard.press('Control+Home');
    for (let k = 0; k < Math.floor(i / 9); k++) await page.keyboard.press('ArrowDown');
    for (let k = 0; k < i % 9; k++) await page.keyboard.press('ArrowRight');
    await expect(cell(page, i)).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.locator('.see-open button').first()).toBeFocused();
    await page.keyboard.press(String(n));
    // what it was is read out, and the way on has the focus
    await expect(page.locator('.ask-words[aria-live="polite"] h2')).toHaveText(/^You saw/);
    await expect(button(page, 'Next')).toBeFocused();
    await page.keyboard.press('Enter');
  };
  for (let k = 0; k < 3; k++) await find();
  await expect(button(page, 'Solve one long puzzle')).toBeVisible();
  await page.keyboard.press('Enter');
  await expect(headline(page)).toHaveText('What do you see?');
  for (let k = 0; k < 20 && !(await button(page, 'Another').count()); k++) await find();
  await expect(headline(page)).toHaveText('That opened it.');
  await expect(page.locator('.board-solved')).toBeVisible();
  // Another is another; Start over is three boards again
  const first = (await onBoard(page)).b.join('');
  await button(page, 'Another').click();
  await expect(button(page, 'Hint')).toBeEnabled();
  expect((await onBoard(page)).b.join('')).not.toBe(first);
  await page.keyboard.press('Escape');
  await expect(page).toHaveURL(/#\/today$/);
});

test('from its address without two of the skills, Today opens', async ({ page }) => {
  await page.goto('./');
  await page.waitForFunction(() => !!localStorage.getItem('gsnext.save'));
  const s = await readSave(page);
  s.app.welcomed = true;
  s.app.intro = 'done';
  s.rev += 1;
  await page.evaluate((json) => {
    localStorage.setItem('gsnext.save', json);
  }, JSON.stringify(s));
  await page.goto('about:blank');
  await page.goto('./#/see');
  await expect(page).toHaveURL(/#\/today$/);
});
