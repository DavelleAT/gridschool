// Spot practice at its three speeds, and Keep sharp: they fit at every size, the clock and the best times, moving up or
// staying, a miss, Skip, the ends, and what is saved.
import { expect, test, type Page } from '@playwright/test';
import { IDS, ORDER, S, hasSpot, startKeep, startSpot, type Technique } from '../src/engine';
import { localDay } from '../src/save/legacy';
import type { SaveV1 } from '../src/save';
import { spotSettingsOf } from '../src/screens/learn/spotSettings';
import { MASTERED, SIZES, button, cell, fits, lesson, noConsoleErrors, open, readSave } from './stage-screens';

noConsoleErrors();

const words = (page: Page) => page.locator('.ask-said');
const clock = (page: Page) => page.getByRole('timer');
const FRESH = { level: 1, best: 1, streak: 0, n: 0, prev: '', spent: -1 };

/** The squares of the pattern on the board this save opens. */
async function pattern(page: Page, t: Technique): Promise<number[]> {
  const id = IDS[t] ?? '';
  // the board is saved as it opens, a moment later
  await expect.poll(async () => (await readSave(page)).learn.lessons[id]?.spot?.seen?.n).toBeDefined();
  await page.waitForTimeout(500);
  const { run } = startSpot(t, spotSettingsOf(await readSave(page)), 0);
  if ('enough' in run) throw new Error('no board');
  const { move } = run.task.x;
  if (!move) throw new Error('no pattern');
  return [S.NAKED_SINGLE, S.HIDDEN_SINGLE].includes(t as never) && move.put ? [move.put[0]] : [...move.key];
}
/** Answers the board right. */
async function answer(page: Page, t: Technique) {
  for (const i of await pattern(page, t)) await cell(page, i).click();
  if (await button(page, 'Check').count()) await button(page, 'Check').click();
  await expect(page.locator('.teach-foot').getByRole('button', { name: /^(Next question|Done)$/ })).toBeVisible();
}
const spotOf = async (page: Page, id: string) => (await readSave(page)).learn.lessons[id]?.spot;

test.describe('it fits', () => {
  test.skip(
    ({ browserName, viewport }) => browserName !== 'chromium' || (viewport?.width ?? 0) > 900,
    'the sizes are set here: once is enough',
  );
  for (const [w, h] of SIZES)
    for (const theme of ['light', 'dark'] as const)
      test(`${String(w)}x${String(h)} ${theme}: the board and the buttons, and nothing moves from the question to its answer`, async ({
        page,
      }) => {
        test.setTimeout(60_000);
        await page.setViewportSize({ width: w, height: h });
        // one number, several numbers, a chain
        for (const t of [S.NAKED_SINGLE, S.XWING, S.WWING]) {
          const id = IDS[t] ?? '';
          await open(page, `learn/${id}/spot`, theme, (s) => {
            lesson(s, id, { ...MASTERED, spot: { ...FRESH, level: 2, best: 2 } });
          });
          const was = await fits(page, `${id} open`);
          await button(page, 'Hint').click();
          expect(await fits(page, `${id}, Hint`), `${id}: the board stays put for a hint`).toEqual(was);
          await answer(page, t);
          expect(await fits(page, `${id} answered`), `${id}: the board stays put once answered`).toEqual(was);
        }
        await open(page, 'keep', theme, (s) => {
          for (const id of ['nakedsingle', 'xwing', 'pointing']) lesson(s, id, MASTERED);
        });
        await fits(page, 'Spot a mix of skills');
      });
});

test('three in a row offer the next speed: stay keeps this one, start moves up, and each speed keeps its own best', async ({
  page,
}) => {
  test.setTimeout(60_000);
  await open(page, 'learn/xwing/spot', 'light', (s) => {
    lesson(s, 'xwing', { ...MASTERED, spot: { ...FRESH, fast: 1 } });
  });
  const three = async () => {
    for (let k = 0; k < 3; k++) {
      await answer(page, S.XWING);
      await button(page, 'Next question').click();
    }
  };
  await three();
  await expect(button(page, 'Start speed 2')).toBeVisible();
  await button(page, 'Stay on speed 1').click();
  await expect(page.locator('.ask-speed')).toHaveCount(0);
  await expect.poll(async () => (await spotOf(page, 'xwing'))?.level).toBe(1);
  await three();
  await button(page, 'Start speed 2').click();
  await expect(page.locator('.ask-speed')).toHaveText('Speed 2');
  await answer(page, S.XWING);
  // speed 1's best (one second is the least it can be) isn't touched by speed 2's first time
  await expect.poll(async () => (await spotOf(page, 'xwing'))?.fast2).toBeGreaterThan(0);
  const spot = await spotOf(page, 'xwing');
  expect(spot?.level).toBe(2);
  expect(spot?.fast).toBe(1);
  expect(spot?.fast3).toBeUndefined();
});

test('the clock counts up in whole seconds; a board opened again after a reload has none, so it sets no best time (A8, T14)', async ({
  page,
}) => {
  await open(page, 'learn/xwing/spot');
  await expect(clock(page)).toHaveText(/^[01] seconds?$/);
  await expect(clock(page)).toHaveText(/^[2-9] seconds$/, { timeout: 8000 });
  await expect.poll(async () => (await spotOf(page, 'xwing'))?.seen?.n).toBe(0);
  await page.reload();
  await expect(words(page)).toBeVisible();
  await expect(clock(page)).toHaveCount(0);
  await answer(page, S.XWING);
  await page.waitForTimeout(500);
  expect((await spotOf(page, 'xwing'))?.fast).toBeUndefined();
});

test('a miss says why, starts the three again, and the board can still be answered', async ({ page }) => {
  await open(page, 'learn/xwing/spot', 'light', (s) => {
    lesson(s, 'xwing', { ...MASTERED, spot: { ...FRESH, streak: 2 } });
  });
  await expect(page.getByRole('img', { name: '2 right in a row' })).toBeVisible();
  const key = await pattern(page, S.XWING);
  const other = await page
    .locator('.ask .board-cell')
    .evaluateAll(
      (els, key) => els.findIndex((e, i) => !key.includes(i) && !!e.querySelector('.board-big-note i')),
      key,
    );
  const asked = await words(page).innerText();
  for (const i of [...key.slice(1), other]) await cell(page, i).click();
  await expect(words(page)).not.toHaveText(asked);
  await expect.poll(async () => (await spotOf(page, 'xwing'))?.streak).toBe(0);
  // the wrong square is let go with the next tap; the right ones stay
  await cell(page, key[0] ?? 0).click();
  await expect(button(page, 'Next question')).toBeVisible();
  // right in the end, but not the first time: the count stays at none
  expect((await spotOf(page, 'xwing'))?.streak).toBe(0);
  // the button that went away hands the focus on, never to the page (C10)
  expect(await page.evaluate(() => document.activeElement === document.body)).toBe(false);
});

test('Do it shows the pattern and doesn’t count', async ({ page }) => {
  await open(page, 'learn/xwing/spot');
  for (const step of ['Hint', 'Where?', 'Show me', 'Do it']) await button(page, step).click();
  await expect(button(page, 'Next question')).toBeVisible();
  await expect(page.getByRole('img', { name: '0 right in a row' })).toBeVisible();
  expect((await spotOf(page, 'xwing'))?.fast).toBeUndefined();
});

test('Skip moves on one board; a fast double tap doesn’t skip two (B3)', async ({ page }) => {
  await open(page, 'learn/xwing/spot');
  await expect.poll(async () => (await spotOf(page, 'xwing'))?.n).toBe(0);
  await button(page, 'Skip this board').dblclick();
  await expect.poll(async () => (await spotOf(page, 'xwing'))?.n).toBe(1);
  await page.waitForTimeout(400);
  await button(page, 'Skip this board').click();
  await expect.poll(async () => (await spotOf(page, 'xwing'))?.n).toBe(2);
});

// C16 (Review 4, fresh eyes #55, #56)
test('Naked singles ends after two: it says why, and Done closes it; opened again it stays ended', async ({ page }) => {
  await open(page, 'learn/nakedsingle/spot', 'light', (s) => {
    lesson(s, 'nakedsingle', { ...MASTERED, spot: { ...FRESH, got: 1 } });
  });
  await answer(page, S.NAKED_SINGLE);
  await expect(words(page)).toContainText('naked singles in every puzzle');
  await button(page, 'Done').click();
  await expect(page).toHaveURL(/#\/learn$/);
  await expect.poll(async () => (await spotOf(page, 'nakedsingle'))?.got).toBe(2);
  await page.goto('./#/learn/nakedsingle/spot');
  // the last answer is kept, with the way out: no new board
  await expect(words(page)).toContainText('naked singles in every puzzle');
  await expect(button(page, 'Done')).toBeVisible();
  // a save with no kept answer
  await open(page, 'learn/nakedsingle/spot', 'light', (s) => {
    lesson(s, 'nakedsingle', { ...MASTERED, spot: { ...FRESH, got: 2 } });
  });
  await expect(page.getByRole('heading', { level: 1, name: 'Nothing left to spot' })).toBeVisible();
});

test('an old save opens in the right place: its speed, its count and its one best time', async ({ page }) => {
  await open(page, 'learn/pointing/spot', 'light', (s) => {
    lesson(s, 'pointing', { ...MASTERED, spot: { ...FRESH, level: 2, best: 2, streak: 1, n: 3, fast: 7 } });
  });
  await expect(page.locator('.ask-speed')).toHaveText('Speed 2');
  await expect(page.getByRole('img', { name: '1 right in a row' })).toBeVisible();
  await expect.poll(async () => (await spotOf(page, 'pointing'))?.seen?.n).toBe(3);
  expect(await spotOf(page, 'pointing')).toMatchObject({ level: 2, best: 2, streak: 1, n: 3, fast: 7 });
});

// ---------------------------------------------------------------- Keep sharp

const some = (s: SaveV1) => {
  for (const id of ['scan', 'corner', 'nakedsingle', 'hiddensingle']) lesson(s, id, MASTERED);
};
/** Today's Keep sharp round done (and today in the streak, which keeps it). */
const keptToday = (s: SaveV1) => {
  const d = new Date();
  const k = `${String(d.getFullYear())}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  s.today.days = [k];
  s.today.streak = { days: [k], did: { [k]: ['keep'] } };
};

test('Keep sharp: nothing to practice until two skills are finished; then a board, with no clock and six squares', async ({
  page,
}) => {
  await open(page, 'keep');
  await expect(page.getByRole('heading', { name: 'Nothing to mix yet' })).toBeVisible();
  await open(page, 'keep', 'light', some);
  await expect(page.locator('.ask .board')).toBeVisible();
  await expect(clock(page)).toHaveCount(0);
  await expect(page.getByRole('img', { name: 'Question 1 of 6' })).toBeVisible();
  await expect(button(page, 'Skip this board')).toHaveCount(0);
});

test('Keep sharp mixes the skills, and a day with it counts as practice', async ({ page }) => {
  await open(page, 'keep', 'light', (s) => {
    for (const id of ['nakedsingle', 'xwing', 'pointing']) lesson(s, id, MASTERED);
  });
  const met = new Set<string>();
  for (let k = 0; k < 4; k++) {
    await expect.poll(async () => (await readSave(page)).learn.keep.id).not.toBe('');
    await page.waitForTimeout(500);
    met.add((await readSave(page)).learn.keep.id);
    for (let j = 0; j < 5 && !(await button(page, 'Next question').count()); j++)
      await page.locator('.ask [data-lesson-key="hint"]').click();
    await button(page, 'Next question').click();
  }
  expect(met.size).toBeGreaterThan(1);
  await expect.poll(async () => (await readSave(page)).today.days.length).toBe(1);
});

test('the mix says when a skill moves up a speed, once, on the answer that did it', async ({ page }) => {
  test.setTimeout(60_000);
  await open(page, 'keep', 'light', (s) => {
    for (const id of ['xwing', 'pointing']) lesson(s, id, { ...MASTERED, spot: { ...FRESH, streak: 1 } });
  });
  const line = /You’ll get (X-\u2060?Wing|pointing pairs & triples) at speed 2 from\snow\son\./;
  let moves = 0;
  // the two skills take turns: the second answer to each is its third in a row
  for (let k = 0; k < 6; k++) {
    await page.waitForTimeout(500);
    const s = await readSave(page);
    const { run } = startKeep(spotSettingsOf(s), [S.POINTING, S.XWING], new Set(), 0, localDay(new Date()));
    if (!run || 'enough' in run) throw new Error('no board');
    const id = IDS[run.t] ?? '';
    const was = s.learn.lessons[id]?.spot?.level;
    for (const i of run.task.x.move?.key ?? []) await cell(page, i).click();
    if (await button(page, 'Check').count()) await button(page, 'Check').click();
    const next = button(page, k < 5 ? 'Next question' : 'Finish');
    await expect(next).toBeVisible();
    await expect.poll(async () => (await readSave(page)).learn.keep.ans?.st).toBe('right');
    const up = (await spotOf(page, id))?.level !== was;
    if (up) {
      moves++;
      await expect(words(page)).toHaveText(line);
      expect((await spotOf(page, id))?.level).toBe(2);
    } else await expect(words(page)).not.toHaveText(line);
    await next.click();
  }
  expect(moves).toBe(2);
});

test('Keep sharp rests with nothing due and today done; it can be opened anyway once all is learned', async ({
  page,
}) => {
  await open(page, 'keep', 'light', (s) => {
    some(s);
    keptToday(s);
  });
  await expect(page.getByRole('heading', { name: 'All caught up' })).toBeVisible();
  await expect(page.locator('.stage-under p')).toHaveText('There’ll be a few for you tomorrow.');
  await expect(page.getByRole('link', { name: 'Learn something new' })).toHaveAttribute('href', /#\/learn$/);
  await expect(page.getByRole('link', { name: 'Play a puzzle instead' })).toHaveAttribute('href', /#\/play$/);
  await open(page, 'keep', 'light', (s) => {
    for (const id of Object.keys(s.learn.lessons)) lesson(s, id, MASTERED);
    keptToday(s);
  });
  await button(page, 'Spot a mix of skills').click();
  await expect(page.locator('.ask .board')).toBeVisible();
});

test('every skill with Spot boards opens on one', async ({ page, browserName, viewport }) => {
  test.skip(browserName !== 'chromium' || (viewport?.width ?? 0) > 900, 'once is enough');
  test.setTimeout(90_000);
  let seen = 0;
  for (const t of ORDER) {
    const id = IDS[t] ?? '';
    if (!hasSpot(t)) continue;
    await page.goto('about:blank');
    await open(page, `learn/${id}/spot`);
    await expect(page.locator('.ask .board'), id).toBeVisible();
    await fits(page, id);
    seen++;
  }
  expect(seen).toBeGreaterThan(10);
});
