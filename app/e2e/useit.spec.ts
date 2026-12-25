// Use it: a whole puzzle on the puzzle screen. It fits at every size and nothing moves for a hint; the hint steps, the
// three mistakes, what a solve counts for, and everything it saves, as the live app saves it.
import { expect, test, type Page } from '@playwright/test';
import {
  IDS,
  ORDER,
  S,
  applyKey,
  applySessionKey,
  candidates,
  hintRungs,
  pool,
  saveUseIt,
  startUseIt,
  updateUseIt,
  values,
  type Technique,
  type UseItBoard,
  type UseItNotes,
} from '../src/engine';
import type { SaveV1 } from '../src/save';
import { nextWrongUseIt, solvedUseIt } from './round-end';
import { MASTERED, PASSED, SIZES, button, cell, fits, lesson, noConsoleErrors, open, readSave } from './stage-screens';

noConsoleErrors();

/** The lightbulb: its key names the next step of the hint. */
const hintKey = (page: Page) => page.getByRole('toolbar').locator('[aria-keyshortcuts$="H"]');
/** The words under the board, on their line or over the pad when they're long. */
const line = (page: Page) => page.locator('.stage-words-text, .stage-voice:not([aria-hidden]) p');
const mistakes = (page: Page) => page.locator('.ui-stage-top').getByText(/mistakes/);
const notesKey = (page: Page) => page.getByRole('toolbar').getByRole('button', { name: 'Notes' });
const solved = (page: Page) => page.getByRole('heading', { level: 1, name: 'Solved' });

/** Taps wrong numbers in the first empty square until `n` more mistakes are counted. */
async function wrongOnes(page: Page, t: Technique, n: number) {
  const s = startUseIt(t, 0) as UseItBoard;
  const i = s.b.findIndex((v) => !v);
  const wrong = [1, 2, 3, 4, 5, 6, 7, 8, 9].filter((d) => d !== s.sol[i]);
  await cell(page, i).click();
  for (const d of wrong.slice(0, n)) await page.keyboard.press(String(d));
  return i;
}

/** A skill whose puzzle is one number from solved: everything else done, so this solve masters it. */
function lastNumber() {
  const p = pool(S.HIDDEN_SINGLE, 'apply')[0];
  let s = startUseIt(S.HIDDEN_SINGLE, 0) as UseItBoard;
  const gaps = [...s.sol.keys()].filter((i) => !s.b[i]);
  for (const i of gaps.slice(0, -1))
    s = updateUseIt({ ...s, sel: i }, { type: 'place', cell: i, digit: s.sol[i] ?? 0 }).board;
  const at = gaps.at(-1) ?? 0;
  return {
    cell: at,
    digit: s.sol[at] ?? 0,
    seed: (x: SaveV1) => {
      lesson(x, 'hiddensingle', {
        ...PASSED,
        mastered: false,
        applyDone: pool(S.HIDDEN_SINGLE, 'apply').slice(1).map(applyKey),
        applyIdx: 0,
      });
      if (p) x.learn.sessions[applySessionKey(S.HIDDEN_SINGLE, p)] = saveUseIt(s);
    },
  };
}

test.describe('it fits', () => {
  test.skip(
    ({ browserName, viewport }) => browserName !== 'chromium' || (viewport?.width ?? 0) > 900,
    'the sizes are set here: once is enough',
  );
  for (const [w, h] of SIZES)
    for (const theme of ['light', 'dark'] as const) {
      test(`${String(w)}x${String(h)} ${theme}: the board, the words and the pad, and nothing moves for a hint`, async ({
        page,
      }) => {
        test.setTimeout(60_000);
        await page.setViewportSize({ width: w, height: h });
        for (const id of ['scan', 'nakedsingle', 'wwing']) {
          await open(page, `learn/${id}/useit`, theme);
          const was = await fits(page, `${id} open`);
          for (const step of ['Hint', 'Where?', 'Show me']) {
            await page.keyboard.press('h');
            await expect(line(page), `${id}: ${step} says something`).not.toHaveText('');
            expect(await fits(page, `${id}, ${step}`), `${id}: the board stays put after ${step}`).toEqual(was);
          }
        }
        await open(page, 'learn/notes/useit', theme);
        const was = await fits(page, 'Full notes');
        await page.locator('.ask .board-cell.m-fill').first().click();
        await button(page, 'Note 1').click();
        expect(await fits(page, 'Full notes, a note in'), 'the board stays put').toEqual(was);
      });

      test(`${String(w)}x${String(h)} ${theme}: solved, with what it took and the way on`, async ({ page }) => {
        await page.setViewportSize({ width: w, height: h });
        const [key, kept] = solvedUseIt(1);
        await open(page, 'learn/hiddensingle/useit', theme, (s) => {
          s.learn.sessions[key] = kept;
          lesson(s, 'hiddensingle', { ...PASSED, applied: true, applyDone: [key.split(':')[2]] });
        });
        await expect(solved(page)).toBeVisible();
        await expect(page.getByText('1 mistake', { exact: true })).toBeVisible();
        await expect(page.getByRole('link', { name: 'Spot hidden singles' })).toBeVisible();
        await fits(page, 'solved');
      });
    }
});

test('the hint steps; Show me and Do it stop the solve counting, and it says why, after a reload too (T10, A5)', async ({
  page,
}) => {
  test.setTimeout(90_000);
  await open(page, 'learn/scan/useit');
  // nothing about mistakes until there is one
  await expect(mistakes(page)).toHaveCount(0);
  await expect(hintKey(page)).toHaveText('Hint');
  await page.keyboard.press('h');
  await expect(hintKey(page)).toHaveText('Where?');
  await page.keyboard.press('h');
  await expect(hintKey(page)).toHaveText('Show me');
  // the cost is said before the step that has it
  await expect(line(page)).toContainText('If you use Show me, this one won’t count.');
  await page.keyboard.press('h');
  await expect(hintKey(page)).toHaveText('Do it');
  await expect(line(page)).not.toContainText('won’t count');
  for (let k = 0; k < 400 && !(await solved(page).count()); k++) await page.keyboard.press('h');
  const why = 'It doesn’t count: Show me or Do it was used. Hint and Where? are fine.';
  await expect(page.getByText(why)).toBeVisible();
  await expect.poll(async () => (await readSave(page)).today.days.length).toBe(1);
  expect((await readSave(page)).learn.lessons.scan?.applyDone ?? []).toEqual([]);
  await page.reload();
  await expect(solved(page)).toBeVisible();
  await expect(page.getByText(why)).toBeVisible();
  await expect(button(page, 'Start over')).toBeVisible();
});

test('a wrong number is shown, heard and counted, and counts as practice today; Notes comes back on after a reload (A10, A11, D1)', async ({
  page,
}) => {
  await open(page, 'learn/nakedsingle/useit');
  expect((await readSave(page)).today.days).toEqual([]);
  const i = await wrongOnes(page, S.NAKED_SINGLE, 1);
  await expect(cell(page, i)).toHaveClass(/is-wrong/);
  await expect(mistakes(page)).toHaveText('1 of 3 mistakes');
  await expect(page.locator('#app-live')).toHaveText(/^\d is not right\. Mistakes: 1 of 3\.$/);
  // the first one says once what the limit does (R17)
  await expect(line(page)).toContainText('A 4th mistake and this one won’t count.');
  await expect.poll(async () => (await readSave(page)).today.days.length).toBe(1);
  await page.keyboard.press('n');
  await expect(notesKey(page)).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(async () => JSON.stringify((await readSave(page)).learn.sessions)).toContain('"mode":"erase"');
  await page.reload();
  await expect(notesKey(page)).toHaveAttribute('aria-pressed', 'true');
  await expect(mistakes(page)).toHaveText('1 of 3 mistakes');
});

test('the 4th mistake: the words start with it, whole and on screen, and the solve doesn’t count (C11, M12)', async ({
  page,
}) => {
  const [key, kept] = solvedUseIt(3, false);
  const next = nextWrongUseIt(3);
  for (const [w, h] of [
    [402, 874],
    [320, 568],
  ] as const) {
    await page.setViewportSize({ width: w, height: h });
    await open(page, 'learn/hiddensingle/useit', 'light', (s) => {
      s.learn.sessions[key] = kept;
    });
    await expect(mistakes(page)).toHaveText('3 of 3 mistakes');
    await cell(page, next.cell).click();
    await page.keyboard.press(String(next.digits[0]));
    await expect(mistakes(page)).toHaveText('4 mistakes');
    await expect(line(page)).toHaveText(/^That’s 4 mistakes, so this one won’t count\. \S/);
    await expect(line(page)).toBeInViewport({ ratio: 1 });
    await fits(page, `the 4th mistake at ${String(w)}`);
  }
  // opened again, it still says so
  const [k4, over] = solvedUseIt(4, false);
  await open(page, 'learn/hiddensingle/useit', 'light', (s) => {
    s.learn.sessions[k4] = over;
  });
  await expect(line(page)).toHaveText('More than 3 mistakes, so this one won’t count. You can still finish it.');
  // and solved, it isn't recorded
  const [k5, end] = solvedUseIt(4);
  await open(page, 'learn/hiddensingle/useit', 'light', (s) => {
    s.learn.sessions[k5] = end;
  });
  await expect(solved(page)).toBeVisible();
  await expect(button(page, 'Start over')).toBeVisible();
  expect((await readSave(page)).learn.lessons.hiddensingle?.applyDone ?? []).toEqual([]);
});

test('Undo and Redo as in Play; a wrong number stays counted after Undo (M3)', async ({ page }) => {
  await open(page, 'learn/nakedsingle/useit');
  const undo = button(page, 'Undo');
  const redo = button(page, 'Redo');
  await expect(undo).toBeDisabled();
  await expect(redo).toBeDisabled();
  const mine = page.locator('.board-cell.is-user');
  for (let k = 0; k < 4 && !(await mine.count()); k++) await page.keyboard.press('h');
  await expect(mine).toHaveCount(1);
  // the words step aside, and the pad is there again
  if (await button(page, 'Close').count()) await button(page, 'Close').click();
  await undo.click();
  await expect(mine).toHaveCount(0);
  await redo.click();
  await expect(mine).toHaveCount(1);
  await undo.click();
  await wrongOnes(page, S.NAKED_SINGLE, 1);
  await expect(mistakes(page)).toHaveText('1 of 3 mistakes');
  await page.keyboard.press('Control+z');
  await expect(mistakes(page)).toHaveText('1 of 3 mistakes');
});

test('Erase rubs out the picked square’s notes, and Undo brings them back; a held key rubs out one note (M3, parity)', async ({
  page,
}) => {
  await open(page, 'learn/nakedsingle/useit');
  const erase = button(page, 'Erase');
  await expect(erase).toBeDisabled();
  const s = startUseIt(S.NAKED_SINGLE, 0) as UseItBoard;
  const i = s.b.findIndex((v, k) => !v && values(s.m[k] ?? 0).length > 1);
  const list = values(s.m[i] ?? 0);
  const notes = cell(page, i).locator('.board-notes i:not(:empty)');
  await cell(page, i).click();
  await expect(notes).toHaveCount(list.length);
  await erase.click();
  await expect(notes).toHaveCount(0);
  await page.keyboard.press('Control+z');
  await expect(notes).toHaveCount(list.length);
  const key = await page
    .locator('.number-pad-key')
    .nth((list[0] ?? 1) - 1)
    .boundingBox();
  if (!key) throw new Error('no key');
  await page.mouse.move(key.x + key.width / 2, key.y + key.height / 2);
  await page.mouse.down();
  await expect(notes).toHaveCount(list.length - 1);
  await page.mouse.up();
  await expect(cell(page, i)).toHaveAttribute('aria-label', /empty/);
  // still placing numbers: the hold didn't switch it
  await expect(notesKey(page)).toHaveAttribute('aria-pressed', 'false');
});

test('Start over is there after notes alone, and asks first; before anything it’s Another puzzle (A15, B16)', async ({
  page,
}) => {
  await open(page, 'learn/nakedsingle/useit');
  await expect(button(page, 'Start over')).toHaveCount(0);
  await expect(button(page, 'Another puzzle')).toBeVisible();
  const s = startUseIt(S.NAKED_SINGLE, 0) as UseItBoard;
  const i = s.b.findIndex((v, k) => !v && values(s.m[k] ?? 0).length > 1);
  const before = (await cell(page, i).getAttribute('aria-label')) ?? '';
  await cell(page, i).click();
  await page.keyboard.press('n');
  await page.keyboard.press(String(values(s.m[i] ?? 0)[0]));
  await expect(cell(page, i)).not.toHaveAttribute('aria-label', before);
  await button(page, 'Start over').click();
  const dialog = page.getByRole('dialog', { name: 'Start this puzzle over?' });
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: 'Keep going' }).click();
  await expect(dialog).toHaveCount(0);
  await expect(cell(page, i)).not.toHaveAttribute('aria-label', before);
  await button(page, 'Start over').click();
  await dialog.getByRole('button', { name: 'Start over' }).click();
  await expect(cell(page, i)).toHaveAttribute('aria-label', before);
  await expect(button(page, 'Another puzzle')).toBeVisible();
});

test('Another puzzle opens the next one, and that one opens after a reload; a half-finished puzzle comes back as it was', async ({
  page,
}) => {
  // an old save: the second X-Wing puzzle open, two numbers in, one mistake
  let s = startUseIt(S.XWING, 1) as UseItBoard;
  const gaps = [...s.sol.keys()].filter((i) => !s.b[i]);
  for (const i of gaps.slice(0, 2))
    s = updateUseIt({ ...s, sel: i }, { type: 'place', cell: i, digit: s.sol[i] ?? 0 }).board;
  const at = gaps[2] ?? 0;
  s = updateUseIt({ ...s, sel: at }, { type: 'place', cell: at, digit: ((s.sol[at] ?? 1) % 9) + 1 }).board;
  await open(page, 'learn/xwing/useit', 'light', (x) => {
    lesson(x, 'xwing', { applyIdx: 1 });
    x.learn.sessions[applySessionKey(S.XWING, s.p)] = saveUseIt(s);
  });
  await expect(page.locator('.board-cell.is-user')).toHaveCount(2);
  for (const i of gaps.slice(0, 2)) await expect(cell(page, i).locator('.board-digit')).toHaveText(String(s.sol[i]));
  await expect(mistakes(page)).toHaveText('1 of 3 mistakes');
  await open(page, 'learn/xwing/useit', 'light', (x) => {
    x.learn.sessions = {};
    lesson(x, 'xwing', { applyIdx: 0 });
  });
  await button(page, 'Another puzzle').click();
  await expect.poll(async () => (await readSave(page)).learn.lessons.xwing?.applyIdx).toBe(1);
  const second = startUseIt(S.XWING, 1) as UseItBoard;
  const given = second.given.findIndex(Boolean);
  await page.reload();
  await expect(page.locator('.board-cell.is-given')).toHaveCount(second.given.filter(Boolean).length);
  await expect(cell(page, given).locator('.board-digit')).toHaveText(String(second.given[given]));
});

test('Full notes: with every note right, the only button is Check, never a Do it that gives the box away (Codex #5)', async ({
  page,
}) => {
  const s = startUseIt(S.NOTES, 0) as UseItNotes;
  const fit = candidates(s.multi.x.b);
  const notesBy = Object.fromEntries((s.multi.cells ?? []).map((i) => [i, new Set(values(fit[i] ?? 0))]));
  const kept = saveUseIt({ ...s, multi: { ...s.multi, notesBy, hint: hintRungs(s.multi).length } });
  await open(page, 'learn/notes/useit', 'light', (v) => {
    v.learn.sessions[applySessionKey(S.NOTES, s.p)] = kept;
  });
  await expect(button(page, 'Do it')).toHaveCount(0);
  await button(page, 'Check').click();
  await expect(page.locator('.ask-said')).toContainText('Right.');
  await expect.poll(async () => (await readSave(page)).learn.lessons.notes?.applyDone ?? []).toEqual([applyKey(s.p)]);
});

test('the solve that masters a skill goes to Mastered by itself, with no empty page on the way (D6, D11, D13)', async ({
  page,
}) => {
  const last = lastNumber();
  await open(page, 'learn/hiddensingle/useit', 'light', last.seed);
  await cell(page, last.cell).click();
  await page.evaluate(() => {
    const w = window as unknown as { blank: number };
    w.blank = 0;
    new MutationObserver(() => {
      if (![...document.querySelectorAll<HTMLElement>('.stage')].some((e) => e.getClientRects().length)) w.blank++;
    }).observe(document.body, { childList: true, subtree: true, attributes: true });
  });
  await page.keyboard.press(String(last.digit));
  await expect(page).toHaveURL(/hiddensingle\/mastered$/, { timeout: 6000 });
  await expect(page.getByRole('heading', { level: 1, name: 'You’ve mastered Hidden singles.' })).toBeVisible();
  expect(await page.evaluate(() => (window as unknown as { blank: number }).blank)).toBe(0);
  const L = (await readSave(page)).learn.lessons.hiddensingle;
  expect(L?.mastered).toBe(true);
  expect(L?.applyDone).toHaveLength(pool(S.HIDDEN_SINGLE, 'apply').length);
});

test('closed before Mastered came up, the solved puzzle still shows the way there', async ({ page }) => {
  const [key, kept] = solvedUseIt(0);
  await open(page, 'learn/hiddensingle/useit', 'light', (s) => {
    s.learn.sessions[key] = kept;
    lesson(s, 'hiddensingle', { ...MASTERED, cheer: true, applyDone: [key.split(':')[2]] });
  });
  await expect(solved(page)).toBeVisible();
  await expect(page.locator('.stage-buttons').locator('a, button')).toHaveCount(1);
  await button(page, 'See your new skill').click();
  await expect(page).toHaveURL(/#\/learn\/hiddensingle\/mastered$/);
});

// R4-C9: with every skill mastered, a replayed puzzle offered Next skill, which reopened the same skill
test('a puzzle replayed with every skill mastered offers Back to Learn, not Next skill', async ({ page }) => {
  const [key, kept] = solvedUseIt(0);
  await open(page, 'learn/hiddensingle/useit', 'light', (s) => {
    for (const id of Object.keys(s.learn.lessons)) lesson(s, id, MASTERED);
    s.learn.sessions[key] = kept;
    lesson(s, 'hiddensingle', { applyDone: [key.split(':')[2]], cheer: undefined });
  });
  await expect(solved(page)).toBeVisible();
  await expect(page.getByText('Next skill')).toHaveCount(0);
  await page.getByRole('link', { name: 'Back to Learn' }).click();
  await expect(page).toHaveURL(/#\/learn$/);
});

// E7: the shapes setting is off to start with, and nothing ever mentioned it
test('the first mistake mentions the color-blind shapes setting, once, on the line under the board (E7)', async ({
  page,
}) => {
  await open(page, 'learn/hiddensingle/useit');
  const tip = page.locator('.stage-voice', { hasText: 'Color-blind shapes' });
  await wrongOnes(page, S.HIDDEN_SINGLE, 1);
  // what's wrong is said first, and nothing lies over the mistakes or Start over
  await expect(tip).toHaveCount(0);
  await expect(mistakes(page)).toHaveText('1 of 3 mistakes');
  const other = page.locator('.board-cell[aria-label*="empty"], .board-cell[aria-label*="notes"]').last();
  await other.click();
  await expect(tip).toBeVisible();
  await expect(page.locator('.ui-toast')).toHaveCount(0);
  await expect.poll(async () => (await readSave(page)).app.shapesTip).toBe(true);
  await expect(tip).toBeHidden({ timeout: 9000 });
  await wrongOnes(page, S.HIDDEN_SINGLE, 2);
  await expect(mistakes(page)).toHaveText('2 of 3 mistakes');
  await other.click();
  await expect(tip).toHaveCount(0);
});

// ---------------------------------------------------------------- a mastered skill's puzzles, from its sheet on Learn

const sheet = (page: Page) => page.getByRole('dialog');
const mastered = (page: Page, name: string) => page.getByRole('button', { name: new RegExp(`^${name} ?, mastered$`) });

test('a mastered skill’s sheet: Use it goes back to the half-finished puzzle, a solve there takes nothing away, and it’s gone once every puzzle is solved', async ({
  page,
}) => {
  const ps = pool(S.HIDDEN_SINGLE, 'apply');
  const last = lastNumber();
  await open(page, 'learn/hiddensingle/useit', 'light', (x) => {
    last.seed(x);
    // puzzle 1 is one number short; puzzle 2 mastered the skill, and its solved board is still kept
    const two = startUseIt(S.HIDDEN_SINGLE, 1) as UseItBoard;
    if (ps[1])
      x.learn.sessions[applySessionKey(S.HIDDEN_SINGLE, ps[1])] = {
        ...saveUseIt(two),
        b: two.sol.join(''),
        m: [],
        done: true,
      };
    lesson(x, 'hiddensingle', { ...MASTERED, applyDone: ps.slice(1).map(applyKey), applyIdx: 1 });
  });
  await expect(solved(page)).toBeVisible();
  await page.goto('./#/learn');
  await mastered(page, 'Hidden singles').click();
  await expect(sheet(page).getByRole('button')).toHaveText(['Spot hidden singles', 'Watch', 'Practice', 'Use it', '']);
  await sheet(page).getByRole('button', { name: 'Use it' }).click();
  await expect(page).toHaveURL(/learn\/hiddensingle\/useit$/);
  const before = await readSave(page);
  await cell(page, last.cell).click();
  await page.keyboard.press(String(last.digit));
  await expect(solved(page)).toBeVisible();
  // longer than the way to Mastered takes: it stays here
  await page.waitForTimeout(2000);
  await expect(solved(page)).toBeVisible();
  await expect(button(page, 'See your new skill')).toHaveCount(0);
  const was = before.learn.lessons.hiddensingle;
  const now = (await readSave(page)).learn.lessons.hiddensingle;
  expect(now).toMatchObject({ mastered: true, passed: true, learned: true });
  expect(now?.cheer).toBeUndefined();
  expect(now?.attempts).toEqual(was?.attempts);
  expect([...(now?.applyDone ?? [])].sort()).toEqual(ps.map(applyKey).sort());
  await page.goto('./#/learn');
  await mastered(page, 'Hidden singles').click();
  await expect(sheet(page).getByRole('button', { name: 'Use it' })).toHaveCount(0);
  await expect(sheet(page).getByRole('button', { name: 'Spot hidden singles' })).toBeVisible();
});

test.describe('a mastered skill’s sheet fits with Use it on it', () => {
  test.skip(
    ({ browserName, viewport }) => browserName !== 'chromium' || (viewport?.width ?? 0) > 900,
    'the sizes are set here: once is enough',
  );
  for (const theme of ['light', 'dark', 'bigger'] as const)
    test(theme, async ({ page }) => {
      test.setTimeout(60_000);
      await open(page, 'learn/scan/watch', theme === 'dark' ? theme : 'light', (x) => {
        x.settings.textSize = theme === 'bigger' ? 'bigger' : 'default';
        for (const t of ORDER) lesson(x, IDS[t] ?? '', { ...MASTERED, applyDone: [] });
      });
      for (const [w, h] of SIZES) {
        await page.setViewportSize({ width: w, height: h });
        await page.goto('./#/learn');
        // the longest name, a short one, and one with no Spot practice
        for (const name of ['Hidden pairs, triples & quads', 'X-Wing', 'Scanning']) {
          await mastered(page, name).click();
          await expect(sheet(page).getByRole('button', { name: 'Use it' })).toBeVisible();
          const at = await sheet(page).evaluate((el) => {
            return {
              scrolls: el.scrollHeight - el.clientHeight,
              off: [...el.querySelectorAll('button')]
                .filter((b) => {
                  const r = b.getBoundingClientRect();
                  const hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
                  return r.top < 0 || r.bottom > innerHeight || r.height < 43.5 || !hit || !b.contains(hit);
                })
                .map((b) => b.textContent),
              cut: [...el.querySelectorAll('button')]
                .filter((b) => b.scrollWidth > b.clientWidth || b.scrollHeight > b.clientHeight)
                .map((b) => b.textContent),
            };
          });
          expect(at, `${name} at ${String(w)}x${String(h)}`).toEqual({ scrolls: 0, off: [], cut: [] });
          await page.keyboard.press('Escape');
        }
      }
    });
});

// the owner, 12/24: "don't grey out a number if it's done (put that in settings so users can choose)"
for (const [name, route] of [
  ['Use it', 'learn/hiddensingle/useit'],
  ['the first sudoku', 'intro/10'],
] as const)
  test(`${name}: a finished number stays on the pad and can be tapped, unless Dim finished numbers is on`, async ({
    page,
  }) => {
    const last = lastNumber();
    const finished = button(page, /^\d, finished$/).first();
    const go = async (on: boolean) => {
      await open(page, route, 'light', (s) => {
        last.seed(s);
        s.settings.dimFinished = on;
      });
      await page.locator('.board-cell[aria-label*="empty"]').first().click();
    };
    await go(true);
    await expect(finished).toHaveClass(/is-spent/);
    await expect(finished).toHaveAttribute('aria-disabled', 'true');
    await go(false);
    await expect(finished).toBeEnabled();
    await expect(finished).not.toHaveClass(/is-spent/);
    // tapped, it goes in like any number, and it's wrong
    await finished.click();
    await expect(page.locator('.board-cell.is-wrong')).toHaveCount(1);
  });

// the owner, 12/24: "I don't like the look of the strikes when a number is wrong. Just the shake and the color"
for (const theme of ['light', 'dark'] as const)
  for (const [name, route, shapes] of [
    ['Use it', 'learn/hiddensingle/useit', true],
    ['the first sudoku', 'intro/10', false],
    ['Play', 'play', true],
  ] as const)
    test(`${theme}: ${name}: a wrong number flips its square, with no line through it, picked or not`, async ({
      page,
    }) => {
      await open(page, 'learn/hiddensingle/useit', theme, (s) => {
        s.settings.colorBlindShapes = true;
      });
      await page.goto('./#/' + route);
      if (name === 'Play') await button(page, 'Start an Easy puzzle').click();
      const gap = page.locator('.board-cell[aria-label*="empty"]');
      await gap.first().click();
      const wrong = page.locator('.board-cell.is-wrong');
      for (let d = 1; d <= 9 && !(await wrong.count()); d++) {
        await page.keyboard.press(String(d));
        await page.waitForTimeout(60);
        if (await wrong.count()) break;
        await page.keyboard.press('Control+z');
        await gap.first().click();
      }
      const look = () =>
        wrong.evaluate((e) => {
          const digit = e.querySelector('.board-digit') ?? e;
          const css = getComputedStyle(document.documentElement);
          const color = (v: string) => {
            const paint = document.createElement('i');
            paint.style.color = css.getPropertyValue(v);
            document.body.append(paint);
            const c = getComputedStyle(paint).color;
            paint.remove();
            return c;
          };
          return {
            line: getComputedStyle(digit, '::after').content,
            lineBefore: getComputedStyle(digit, '::before').content,
            flipped: getComputedStyle(e, '::after').backgroundColor === color('--bad'),
            number: getComputedStyle(digit).color === color('--bad-ink'),
            x: !!e.querySelector('.board-shape'),
          };
        });
      const plain = { line: 'none', lineBefore: 'none', flipped: true, number: true, x: shapes };
      await expect(wrong).toHaveClass(/is-sel/);
      await expect.poll(look).toEqual(plain);
      // Use it takes a wrong number back when you leave its square
      if (name === 'Use it') return;
      await gap.last().click();
      await expect(wrong).not.toHaveClass(/is-sel/);
      await expect.poll(look).toEqual(plain);
    });
