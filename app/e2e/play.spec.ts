// Play: setup, a puzzle (playing, paused, solved), the new-game dialog, saving and resuming. At 402x874, 375x667,
// 1280x800 and sideways 874x402, in Chromium and WebKit, light and dark, motion off. Every test fails on a console
// error.
import { expect, test, type Page } from '@playwright/test';
import { startPlay } from '../src/engine';
import { contrastAA, focusRings, noRunningAnimations, noSideScroll, nothingUnderPill, targets44 } from './play-checks';

test.beforeEach(async ({ page }) => {
  const errors: string[] = [];
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  page.on('pageerror', (e) => errors.push(e.message));
  (page as Page & { errors: string[] }).errors = errors;
  await page.emulateMedia({ reducedMotion: 'reduce' });
});
test.afterEach(({ page }) => {
  expect((page as Page & { errors: string[] }).errors, 'console errors').toEqual([]);
});

const size = (page: Page) => page.viewportSize() ?? { width: 0, height: 0 };
const sideways = (page: Page) => size(page).width > size(page).height && size(page).height < 500;
const board = (page: Page) => page.getByRole('grid', { name: 'Sudoku board' });
const empties = (page: Page) => board(page).locator('.board-cell:not(.is-given)');
/** The lightbulb: its key names the next step of the hint. */
const hintKey = (page: Page) => page.getByRole('toolbar').locator('[aria-keyshortcuts$="H"]');
/** The words under the board, on their line or over the pad when they're long. */
const line = (page: Page) => page.locator('.stage-words-text, .stage-voice:not([aria-hidden]) p');
const mistakes = (page: Page) => page.locator('.ui-stage-top').getByText(/mistake/);

async function openSetup(page: Page) {
  await page.goto('./#/play');
  await expect(page.getByRole('heading', { level: 1, name: 'Play' })).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}
async function startEasy(page: Page) {
  await openSetup(page);
  await page.getByRole('button', { name: 'Start an Easy puzzle' }).click();
  await expect(board(page)).toBeVisible();
}
/**
 * Change the stored save (as another tab would), then reload. Another tab can write only once this one has let go,
 * so the page hides first: it writes what it has (the clock too) and gives its claim back.
 */
async function patchSave(page: Page, patch: string) {
  await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pagehide')));
  await page.evaluate((src) => {
    const s = JSON.parse(localStorage.getItem('gsnext.save') ?? '{}') as Record<string, unknown> & { rev: number };
    // eslint-disable-next-line @typescript-eslint/no-implied-eval
    (new Function('s', src) as (s: unknown) => void)(s);
    s.rev += 1;
    localStorage.setItem('gsnext.save', JSON.stringify(s));
  }, patch);
  await page.reload();
}
interface Stored {
  play: { cur: number[]; n: number[]; games: Record<string, { paused: boolean; mode: string; data: { b: number[] } }> };
  stats: { solved: number[]; best: (number | null)[] };
  today: unknown;
}
const stored = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem('gsnext.save') ?? '{}') as Stored);
/** Does the first empty square's digit repeat in its row, column or box? */
const clashes = (page: Page, i: number) =>
  page.evaluate((i) => {
    const v = (j: number) => document.querySelector(`.board [data-i="${String(j)}"] .board-digit`)?.textContent ?? '';
    const r = Math.floor(i / 9),
      c = i % 9,
      b = Math.floor(r / 3) * 3 + Math.floor(c / 3);
    for (let j = 0; j < 81; j++) {
      const rj = Math.floor(j / 9),
        cj = j % 9;
      if (j !== i && (rj === r || cj === c || Math.floor(rj / 3) * 3 + Math.floor(cj / 3) === b) && v(j) === v(i))
        return true;
    }
    return false;
  }, i);
/** A wrong digit for the first empty square (the board marks it); with noClash, one that repeats nothing. */
async function placeWrong(page: Page, noClash = false) {
  const sq = empties(page).first();
  await sq.click();
  const i = Number(await sq.getAttribute('data-i'));
  for (let d = 1; d <= 9; d++) {
    await page.keyboard.press(String(d));
    if ((await page.locator('.board-cell.is-wrong').count()) && !(noClash && (await clashes(page, i)))) return d;
    await page.keyboard.press('Control+z');
  }
  throw new Error('no wrong digit found');
}
async function solveWithHints(page: Page) {
  for (let k = 0; k < 400 && !(await page.locator('.is-solved').count()); k++) await page.keyboard.press('h');
  await expect(page.getByRole('heading', { level: 1, name: /^Solved in/ })).toBeVisible();
}

for (const scheme of ['light', 'dark'] as const) {
  test.describe(scheme, () => {
    test.beforeEach(async ({ page }) => {
      await page.emulateMedia({ colorScheme: scheme });
    });

    test('setup: contrast, targets, focus, nothing under the pill', async ({ page }) => {
      test.skip(sideways(page), 'setup is a phone column; sideways checks are for board screens');
      await openSetup(page);
      expect(await page.evaluate(() => document.documentElement.dataset.theme)).toBe(scheme);
      await noSideScroll(page);
      expect(await contrastAA(page)).toBeGreaterThan(10);
      await targets44(page);
      const stops = await focusRings(page);
      expect(stops).toEqual(
        expect.arrayContaining([expect.stringMatching(/^Easy/), 'With a coach', 'Start an Easy puzzle']),
      );
      await nothingUnderPill(page);
    });

    test('playing: board and keys fit, contrast, targets, focus', async ({ page }) => {
      await startEasy(page);
      await empties(page).nth(3).click();
      await noSideScroll(page);
      // the whole puzzle fits the window: no scrolling to reach the keys
      const keysBottom = await page.locator('.number-pad').evaluate((el) => el.getBoundingClientRect().bottom);
      const boardBottom = await board(page).evaluate((el) => el.getBoundingClientRect().bottom);
      expect(keysBottom).toBeLessThanOrEqual(size(page).height + 1);
      expect(boardBottom).toBeLessThanOrEqual(size(page).height + 1);
      await expect(page.locator('nav.tabbar')).toHaveCount(0);
      expect(await contrastAA(page)).toBeGreaterThan(20);
      await targets44(page);
      const stops = await focusRings(page);
      // one stop for the board; tools and keys follow
      expect(stops.filter((s) => s.startsWith('Row ')).length).toBe(1);
      // the order a person reads it: the top bar, the board, the tools, the keys
      expect(stops.slice(0, 3)).toEqual(['Leave puzzle', 'Pause', expect.stringMatching(/^Row /)]);
      expect(stops.at(-1)).toBe('9'); // nothing to erase yet
      await placeWrong(page);
      expect(await contrastAA(page)).toBeGreaterThan(20);
    });

    test('paused: the board is hidden, the clock stops, every way out', async ({ page }) => {
      await startEasy(page);
      const at = async () =>
        (await stored(page)).play.games['play:0:0'] as unknown as { elapsed: number; paused: boolean } | undefined;
      await page.getByRole('button', { name: 'Pause' }).click();
      await expect(page.getByRole('heading', { level: 1, name: 'Paused' })).toBeVisible();
      await expect(page.locator('.board')).toHaveCount(0);
      await expect.poll(async () => (await at())?.paused).toBe(true);
      const t = (await at())?.elapsed;
      await page.waitForTimeout(1500);
      expect((await at())?.elapsed).toBe(t);
      await expect(page.getByText('% done')).toHaveCount(0);
      await noSideScroll(page);
      await contrastAA(page);
      await targets44(page);
      const stops = await focusRings(page);
      expect(stops).toEqual(['Leave puzzle', 'Send puzzle', 'Keep playing', 'Quit puzzle']);
      await noRunningAnimations(page);
      await page.locator('body').press('Escape');
      await expect(board(page)).toBeVisible();
    });

    test('solved: the time, the ways on, and every number to look at', async ({ page }) => {
      test.setTimeout(90_000);
      await startEasy(page);
      await solveWithHints(page);
      await noSideScroll(page);
      await contrastAA(page);
      await targets44(page);
      await focusRings(page);
      await noRunningAnimations(page);
      // the time, and why there's no best
      await expect(page.locator('.stage-time')).toHaveText(/^\d+:\d\d$/);
      await expect(page.getByText('No best time with a hint.')).toBeVisible();
      // every way on is on screen, whatever its size (Solved was cut off at 1280x800). A new player's first lesson is
      // the way to the skill they had hints for (solved.spec.ts has the rest of Solved)
      for (const way of [
        page.getByRole('link', { name: 'Close' }),
        page.getByRole('link', { name: 'Learn scanning' }),
        page.getByRole('button', { name: 'New puzzle' }),
      ]) {
        const b = await way.boundingBox();
        expect(b && b.y >= 0 && b.y + b.height <= size(page).height).toBe(true);
      }
      // tap a number: all nine of it
      const solved = page.getByRole('grid', { name: /^Solved board/ });
      await solved.getByRole('gridcell').first().click();
      await expect(solved.locator('.is-star, .is-last')).toHaveCount(9);
      // the save counted it, ticked Play for today, and keeps the finished game (the live app's rule)
      await expect.poll(async () => (await stored(page)).stats.solved[0]).toBe(1);
      const s = await stored(page);
      const st = s.stats;
      expect(st.best[0]).toBeNull();
      expect(JSON.stringify(s.today)).toContain('play');
      // New puzzle starts the next Easy one, running
      await page.getByRole('button', { name: 'New puzzle' }).click();
      await expect(board(page)).toBeVisible();
      await expect.poll(async () => (await stored(page)).play.cur[0]).toBe(1);
    });
  });
}

test.describe('behavior', () => {
  test.skip(({ viewport }) => (viewport?.width ?? 0) !== 402, 'once, on the phone projects');

  test('digits, mistakes, undo and redo, erase, notes, a finished number', async ({ page }) => {
    await startEasy(page);
    const d = await placeWrong(page);
    await expect(mistakes(page)).toHaveText('1 mistake');
    const sq = empties(page).first();
    await expect(sq).toHaveAttribute('aria-label', new RegExp(`, ${String(d)}, yours, mistake$`));
    await page.getByRole('button', { name: 'Undo' }).click();
    await expect(sq).toHaveAttribute('aria-label', /empty$/);
    // mistakes count even after undo (the live app)
    await expect(mistakes(page)).toHaveText('1 mistake');
    await page.getByRole('button', { name: 'Redo' }).click();
    await expect(sq).toHaveAttribute('aria-label', /mistake$/);
    await page.getByRole('button', { name: 'Erase' }).click();
    await expect(sq).toHaveAttribute('aria-label', /empty$/);
    // notes: N toggles, digits write notes
    await page.keyboard.press('n');
    await expect(page.getByRole('group', { name: 'Number keys, notes on' })).toBeVisible();
    await page.keyboard.press('1');
    await page.keyboard.press('2');
    await expect(sq).toHaveAttribute('aria-label', /empty, notes 1 2$/);
    await page.keyboard.press('n');
    await expect(page.getByRole('group', { name: 'Number keys', exact: true })).toBeVisible();
    // nothing counts what's left; a number with all nine on the board keeps its key, unless Settings dims it
    await expect(page.locator('.number-pad')).not.toContainText('left');
    const g = await startPlay(0, 0, 'coach');
    await page.keyboard.press('Backspace');
    const n = g.solution[g.given.indexOf(0)] ?? 0;
    await expect(page.getByRole('button', { name: String(n), exact: true })).toBeEnabled();
    for (const [i, v] of g.solution.entries())
      if (v === n && !g.given[i]) {
        await board(page)
          .locator(`[data-i="${String(i)}"]`)
          .click();
        await page.keyboard.press(String(n));
      }
    const key = page.getByRole('button', { name: `${String(n)}, finished` });
    const other = page.locator('.number-pad-key:not(.number-pad-erase)').filter({ hasNotText: String(n) });
    const look = (el: Element) => {
      const c = getComputedStyle(el),
        num = getComputedStyle(el.firstElementChild ?? el);
      return [c.backgroundColor, c.opacity, c.boxShadow, num.color, num.opacity].join();
    };
    const plain = await other.first().evaluate(look);
    expect(await key.evaluate(look)).toBe(plain);
    await expect(key).toBeEnabled();
    // Dim finished numbers, turned on with the puzzle open, and off again
    const dim = async (on: boolean) => {
      await page.goto('./#/settings');
      const sw = page.getByRole('switch', { name: 'Dim finished numbers' });
      await expect(sw).toHaveAttribute('aria-checked', String(!on));
      await sw.click();
      await expect(sw).toHaveAttribute('aria-checked', String(on));
      await page.getByRole('button', { name: 'Back', exact: true }).click();
      await page.getByRole('button', { name: 'Keep playing' }).first().click();
      await expect(board(page)).toBeVisible();
    };
    await dim(true);
    await expect(key).toHaveAttribute('aria-disabled', 'true');
    await expect(key).toHaveClass(/is-spent/);
    expect(await key.evaluate(look)).not.toBe(plain);
    await dim(false);
    await expect(key).toBeEnabled();
    expect(await key.evaluate(look)).toBe(plain);
  });

  test('the coach ladder: Hint, Where?, Show me, Do it, and a wrong digit first', async ({ page }) => {
    await startEasy(page);
    await expect(line(page)).toHaveCount(0); // nothing to say, nothing said
    await placeWrong(page);
    await expect(line(page)).toHaveText(/already sees? this square\.$|^Not \d\. /);
    await hintKey(page).click();
    await expect(line(page)).toHaveText('One of your numbers isn’t right. Fix it and the coach can help again.');
    await page.keyboard.press('Control+z');
    for (const [word, next] of [
      ['Hint', 'Where?'],
      ['Where?', 'Show me'],
      ['Show me', 'Do it'],
    ] as const) {
      await expect(hintKey(page)).toHaveText(word);
      await hintKey(page).click();
      await expect(hintKey(page)).toHaveText(next);
      // plain words first (audit C17); the second rung names the technique only once its Watch is done, and this
      // player has learned nothing yet (C2), so it says where and what to look for
      if (word === 'Hint') await expect(line(page)).toHaveText(/^(One|Some) .+ Find it\?$/);
      if (word === 'Where?') await expect(line(page)).toHaveText(/^Look in [^(]+\. [A-Z][^’(]+\.$/);
    }
    // the last rung: the numbers that prove it, two of them at most with their eyes open, and the one square left
    await expect(board(page).locator('.m-alone')).toHaveCount(1);
    await expect(board(page).locator('.board-eyes')).not.toHaveCount(0);
    expect(await board(page).locator('.board-eyes').count()).toBeLessThanOrEqual(2);
    const filled = await board(page).locator('.is-user').count();
    await hintKey(page).click();
    await expect(board(page).locator('.is-user')).toHaveCount(filled + 1);
    await expect(hintKey(page)).toHaveText('Hint');
    // the key counts the hints used, for screen readers
    await expect(hintKey(page)).toHaveAccessibleName('Hint, 1 hint used');
    // the coach has just said why (T9): only a number you put in yourself has the question
    await expect(page.getByRole('button', { name: 'Why is this number here?' })).toHaveCount(0);
  });

  test('a hint after your own number doesn’t replay its green moment', async ({ page }) => {
    await startEasy(page);
    const g = await startPlay(0, 0, 'coach');
    const i = g.given.indexOf(0);
    const sq = board(page).locator(`[data-i="${String(i)}"]`);
    await sq.click();
    await page.keyboard.press(String(g.solution[i]));
    await expect(sq).toHaveClass(/is-lit/);
    await hintKey(page).click();
    await expect(line(page)).not.toHaveCount(0);
    await expect(sq).not.toHaveClass(/is-lit/);
  });

  test('with Show mistakes off, the coach never offers Why (it would say which numbers are right, Codex C2)', async ({
    page,
  }) => {
    await startEasy(page);
    await patchSave(page, 's.settings.showMistakes = false;');
    await page.getByRole('button', { name: 'Keep playing' }).first().click();
    const sq = empties(page).first();
    await sq.click();
    for (let d = 1; d <= 9; d++) {
      await page.keyboard.press(String(d));
      await expect(page.getByRole('button', { name: 'Why is this number here?' })).toHaveCount(0);
    }
  });

  test('a Hint that points out a wrong number counts as help: no best time, after a reload too (Codex C3)', async ({
    page,
  }) => {
    const g = await startPlay(0, 0, 'coach');
    const last = g.given.findIndex((n) => !n);
    await startEasy(page);
    await placeWrong(page);
    await hintKey(page).click();
    await page.keyboard.press('Control+z');
    const b = g.solution.map((n, i) => (i === last ? 0 : n));
    await patchSave(page, `const q = s.play.games['play:0:0']; q.data.b = ${JSON.stringify(b)};`);
    await page.getByRole('button', { name: 'Keep playing' }).first().click();
    await board(page)
      .locator(`[data-i="${String(last)}"]`)
      .click();
    await page.keyboard.press(String(g.solution[last]));
    await expect(page.locator('.stage-time + p')).toHaveText('No best time with a hint.');
    expect((await stored(page)).stats.best[0]).toBeNull();
  });

  test('screen readers hear a wrong digit, the coach and toasts through one live region (audit D1, D3, D8)', async ({
    page,
  }) => {
    const live = page.locator('#app-live');
    await startEasy(page);
    // in the page from the start, not inserted with its text
    await expect(live).toHaveAttribute('aria-live', 'polite');
    await expect(live).toHaveText('');
    await placeWrong(page);
    await expect(live).toHaveText(/^\d is not right\. .+\. Mistakes: \d+\.$/);
    await expect(board(page).locator('.board-cell.is-wrong')).toHaveAttribute('aria-label', /mistake/);
    await hintKey(page).click();
    await expect(live).toHaveText('One of your numbers isn’t right. Fix it and the coach can help again.');
    await page.keyboard.press('Control+z');
    await page.getByRole('button', { name: 'Leave puzzle' }).click();
    await page.getByRole('button', { name: 'Start an Easy puzzle' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Yes, new puzzle' }).click();
    await expect(live).toHaveText('New Easy puzzle.');
    // heard only: nothing drops over the board's top rows (Codex C5)
    await expect(page.locator('.ui-toast')).toHaveCount(0);
  });

  test('setup: the four levels are one choice, moved by the arrow keys, and the chosen one shows its own next puzzle', async ({
    page,
  }) => {
    await openSetup(page);
    const levels = page.getByRole('radiogroup', { name: 'Level' }).getByRole('radio');
    await expect(levels).toHaveCount(4);
    // the top of a level's next puzzle: rows 1 to 3 from the fourth column on
    const top = async (L: number, n: number, from = 3) => {
      const { given } = await startPlay(L, n, 'free');
      return [0, 1, 2].flatMap((r) =>
        [0, 1, 2, 3, 4, 5, 6, 7, 8].slice(from).map((c) => String(given[r * 9 + c] || '')),
      );
    };
    await expect(levels.nth(0)).toHaveAttribute('aria-checked', 'true');
    await expect(page.locator('.play-deal > i')).toHaveText(await top(0, 0));
    await levels.nth(0).focus();
    await page.keyboard.press('ArrowDown');
    await expect(levels.nth(1)).toBeFocused();
    await expect(levels.nth(1)).toHaveAttribute('aria-checked', 'true');
    await expect(page.locator('.play-deal')).toHaveCount(1);
    await expect(page.locator('.play-deal > i')).toHaveText(await top(1, 0));
    await expect(page.getByRole('button', { name: 'Start a Medium puzzle' })).toBeVisible();
    // and it's the puzzle that opens
    await page.getByRole('button', { name: 'Start a Medium puzzle' }).click();
    const g = await startPlay(1, 0, 'coach');
    await expect(board(page).locator('.is-given')).toHaveCount(g.given.filter(Boolean).length);
    await page.getByRole('button', { name: 'Leave puzzle' }).click();
    // with that one open, the level's next puzzle is the one after it, its three rows whole beside a smaller box
    await expect(page.locator('.play-deal > i')).toHaveText(await top(1, 1, 0));
  });

  test('a new best: the time, the old one struck out beside it, and the best on Play home (P3, P4)', async ({
    page,
  }) => {
    const g = await startPlay(0, 0, 'free');
    const last = g.given.findIndex((n) => !n);
    await openSetup(page);
    await page.getByRole('radio', { name: 'On my own' }).click();
    await page.getByRole('button', { name: 'Start an Easy puzzle' }).click();
    await expect(board(page)).toBeVisible();
    await page.getByRole('button', { name: 'Leave puzzle' }).click();
    // one square left, 4:10 on the clock, and an Easy best of 5:03 to beat
    const b = g.solution.map((n, i) => (i === last ? 0 : n));
    await patchSave(
      page,
      `const q = s.play.games['play:0:0']; q.data.b = ${JSON.stringify(b)}; q.elapsed = 250000; q.paused = false;` +
        `s.stats = { solved: [1, 0, 0, 0], best: [303, null, null, null] };`,
    );
    await expect(page.getByRole('radio', { name: /^Easy, .*best time 5 minutes 3 seconds$/ })).toBeVisible();
    await page.getByRole('button', { name: 'Keep playing' }).click();
    await board(page)
      .locator(`[data-i="${String(last)}"]`)
      .click();
    await page.keyboard.press(String(g.solution[last]));
    await expect(
      page.getByRole('heading', { level: 1, name: /^Solved in 4 minutes .+, beating 5 minutes 3 seconds$/ }),
    ).toBeVisible();
    await expect(page.locator('.stage-time-old')).toHaveText('5:03');
    await expect(page.locator('.stage-time + p')).toHaveText('New best');
    await expect.poll(async () => (await stored(page)).stats.best[0]).toBeLessThan(303);
    await page.goto('./#/play');
    await page.getByRole('radio', { name: 'Medium' }).click();
    await expect(page.getByRole('radio', { name: /^Easy, .*best time/ })).toContainText(/4:1\d$/);
  });

  test('Today’s square opens the puzzle left open; solving it fills the day in, and its number falls in once', async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    const g = await startPlay(0, 0, 'coach');
    const last = g.given.findIndex((n) => !n);
    await startEasy(page);
    await page.getByRole('button', { name: 'Leave puzzle' }).click();
    const b = g.solution.map((n, i) => (i === last ? 0 : n));
    await patchSave(page, `s.app.intro = 'done'; s.play.games['play:0:0'].data.b = ${JSON.stringify(b)};`);
    await page.goto('./#/today');
    await expect(page.locator('.today-list')).toContainText('Easy puzzle 97% done');
    await page.getByRole('button', { name: /^Today.*not done yet\. Keep playing your puzzle$/ }).click();
    await board(page)
      .locator(`[data-i="${String(last)}"]`)
      .click();
    await page.keyboard.press(String(g.solution[last]));
    await expect(page.getByRole('heading', { level: 1, name: /^Solved in/ })).toBeVisible();
    await page.goto('./#/today');
    await expect(page.locator('.today-sq.is-done.is-filling')).toHaveCount(1);
    await expect(page.locator('.today-sq.is-open')).toHaveCount(0);
    // once: coming back again, it's just there
    await page.goto('./#/learn');
    await expect(page.getByRole('heading', { level: 1, name: 'Learn' })).toBeVisible();
    await page.goto('./#/today');
    await expect(page.locator('.today-sq.is-done')).toHaveCount(1);
    await expect(page.locator('.today-sq.is-filling')).toHaveCount(0);
  });

  test('a reload while the clock runs keeps the time played (hunt B11)', async ({ page }) => {
    await startEasy(page);
    await expect(page.getByRole('timer')).toHaveText(/^0?0:0[3-9]$/, { timeout: 8000 });
    await page.reload();
    await expect(page.getByRole('button', { name: 'Keep playing' }).first()).toBeVisible();
    const games = (await stored(page)).play.games as unknown as Record<string, { elapsed?: number }>;
    const elapsed = Math.max(...Object.values(games).map((x) => x.elapsed ?? 0));
    expect(elapsed).toBeGreaterThanOrEqual(3000);
  });

  for (const mode of ['coach', 'free'] as const)
    for (const show of [true, false])
      test(`a full board with a wrong number says so, ${mode}, Show mistakes ${show ? 'on' : 'off'}, after a reload too`, async ({
        page,
      }) => {
        await page.setViewportSize({ width: 320, height: 568 });
        await startEasy(page);
        // saved a moment after it opens
        await expect.poll(async () => Object.keys((await stored(page)).play.games).length).toBe(1);
        const { solution, given } = await startPlay(0, (await stored(page)).play.cur[0] ?? 0);
        const a = given.indexOf(0);
        const z = given.lastIndexOf(0);
        const off = ((solution[a] ?? 0) % 9) + 1;
        // every square but the last, the first of them wrong
        const b = solution.map((d, i) => (i === z ? 0 : i === a ? off : d));
        await patchSave(
          page,
          `s.settings.showMistakes = ${String(show)};
           for (const g of Object.values(s.play.games)) { g.mode = '${mode}'; g.data.b = ${JSON.stringify(b)}; }`,
        );
        const goOn = page.getByRole('button', { name: 'Keep playing' });
        await goOn.click();
        await expect(page.locator('.board-cell.is-wrong')).toHaveCount(show ? 1 : 0);
        const says = show ? 'One of your numbers isn’t right.' : 'Not all of your numbers are right.';
        await expect(page.getByText(says)).toHaveCount(0);
        await page.locator(`.board [data-i="${String(z)}"]`).click();
        await page.keyboard.press(String(solution[z]));
        // on its line, over the pad: it isn't so long that it takes the pad's place
        const line = page.locator('.stage-voice:not([aria-hidden]) p');
        await expect(line).toHaveText(says);
        await expect(page.locator('#app-live')).toContainText(says);
        await page.reload();
        await goOn.click();
        await expect(line).toHaveText(says);
        await expect(page.locator('.board-cell.is-wrong')).toHaveCount(show ? 1 : 0);
        // one of your right numbers, picked: Why is still there with a coach, and the line stays without one, or with
        // Show mistakes off (it would say the number is right)
        await page.locator(`.board [data-i="${String(z)}"]`).click();
        const why = page.getByRole('button', { name: 'Why is this number here?' });
        await expect(why).toHaveCount(mode === 'coach' && show ? 1 : 0);
        await expect(line).toHaveCount(mode === 'coach' && show ? 0 : 1);
        // put right, it's solved
        await page.locator(`.board [data-i="${String(a)}"]`).click();
        await page.keyboard.press(String(solution[a]));
        await expect(page.getByRole('heading', { level: 1, name: /^Solved in/ })).toBeVisible();
      });

  test('a full board that isn’t solved says Board full everywhere, and nothing about a wrong number', async ({
    page,
  }) => {
    const g = await startPlay(0, 0, 'coach');
    const at = g.given.indexOf(0);
    const b = g.solution.map((n, i) => (i === at ? (n % 9) + 1 : n));
    await startEasy(page);
    await page.getByRole('button', { name: 'Leave puzzle' }).click();
    await patchSave(
      page,
      `s.app.intro = 'done'; s.settings.showMistakes = false; s.play.games['play:0:0'].data.b = ${JSON.stringify(b)};`,
    );
    const quiet = async () => {
      await expect(page.getByText(/100%|mistake|wrong|not right|isn’t right|aren’t right/i)).toHaveCount(0);
      await expect(page.locator('.is-wrong')).toHaveCount(0);
    };
    await expect(page.locator('.play-resume')).toContainText('Board full');
    await quiet();
    await page.getByRole('button', { name: 'Start an Easy puzzle' }).click();
    const dlg = page.getByRole('dialog', { name: 'Start a new puzzle?' });
    await expect(dlg).toContainText('Your Easy puzzle has a full board. A new one ends it.');
    await quiet();
    await page.keyboard.press('Escape');
    await page.goto('./#/today');
    await expect(page.locator('.today-list')).toContainText('Easy puzzle Board full');
    await quiet();
    await page.goto('./#/play');
    await page.getByRole('button', { name: 'Keep playing' }).click();
    await page.getByRole('button', { name: 'Pause' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Paused' })).toBeVisible();
    await expect(page.getByRole('status').filter({ hasText: 'Board full' })).toBeVisible();
    await quiet();
  });

  // from the Home Screen an iPhone gives the page 402x812, with 34px of it under the home bar
  test('402x812 from the Home Screen: the new puzzle button is clear with one or two open, and the puzzle, Paused and Solved fit', async ({
    page,
    browserName,
  }) => {
    test.skip(browserName !== 'chromium', 'safe areas are set through Chromium');
    test.setTimeout(60_000);
    await page.setViewportSize({ width: 402, height: 812 });
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: { bottom: 34 } });
    const clear = async (name: string) => {
      const go = page.getByRole('button', { name });
      await expect(go).toBeVisible();
      const [a, bar] = [await go.boundingBox(), await page.locator('nav.tabbar').boundingBox()];
      expect(bar && Math.round(812 - bar.y - bar.height), 'the bar is over the home bar').toBe(34);
      expect(a && bar ? bar.y - (a.y + a.height) : -1, name).toBeGreaterThanOrEqual(4);
    };
    const fits = async (what: string) => {
      const [page_, low] = await page.evaluate(() => [
        document.documentElement.scrollHeight,
        Math.max(
          ...[...document.querySelectorAll('#main :is(button, a)')].map((el) => el.getBoundingClientRect().bottom),
        ),
      ]);
      expect(page_, what).toBeLessThanOrEqual(812);
      expect(low, what).toBeLessThanOrEqual(812 - 34);
    };
    await startEasy(page);
    await fits('the puzzle');
    await page.getByRole('button', { name: 'Pause' }).click();
    await fits('Paused');
    await page.getByRole('button', { name: 'Leave puzzle' }).click();
    await clear('Start an Easy puzzle');
    await page.getByRole('radio', { name: 'Medium' }).click();
    await page.getByRole('button', { name: 'Start a Medium puzzle' }).click();
    await page.getByRole('button', { name: 'Leave puzzle' }).click();
    await expect(page.locator('.play-resume')).toHaveCount(2);
    await clear('Start a Medium puzzle');
    await page.locator('.play-resume', { hasText: 'Easy' }).getByRole('button', { name: 'Keep playing' }).click();
    await solveWithHints(page);
    await fits('Solved');
  });

  test('Show timer off: no time on Solved or beside a level, and both are back when it’s on', async ({ page }) => {
    const g = await startPlay(0, 0, 'free');
    const last = g.given.findIndex((n) => !n);
    await openSetup(page);
    await page.getByRole('radio', { name: 'On my own' }).click();
    await page.getByRole('button', { name: 'Start an Easy puzzle' }).click();
    await page.getByRole('button', { name: 'Leave puzzle' }).click();
    const b = g.solution.map((n, i) => (i === last ? 0 : n));
    await patchSave(
      page,
      `s.settings.showTimer = false; s.play.games['play:0:0'].data.b = ${JSON.stringify(b)};
       s.play.games['play:0:0'].elapsed = 250000; s.stats = { solved: [1, 0, 0, 0], best: [303, null, null, null] };`,
    );
    const noTime = async () => {
      await expect(page.locator('#main').getByText(/\d:\d\d/)).toHaveCount(0);
      await expect(page.locator('#main').getByLabel(/minute|second/)).toHaveCount(0);
    };
    await expect(page.getByRole('radio', { name: /^Easy/ })).not.toHaveAccessibleName(/best/);
    await page.getByRole('radio', { name: 'Medium' }).click();
    await noTime();
    await page.getByRole('button', { name: 'Keep playing' }).click();
    await board(page)
      .locator(`[data-i="${String(last)}"]`)
      .click();
    await page.keyboard.press(String(g.solution[last]));
    await expect(page.getByRole('heading', { level: 1, name: 'Solved', exact: true })).toBeVisible();
    await noTime();
    await expect(page.getByText(/best/i)).toHaveCount(0);
    // still kept: the timer on again, the new best is there
    await expect.poll(async () => (await stored(page)).stats.best[0]).toBeLessThan(303);
    await page.goto('./#/play');
    await patchSave(page, 's.settings.showTimer = true;');
    await page.getByRole('radio', { name: 'Medium' }).click();
    await expect(page.getByRole('radio', { name: /^Easy, .*best time 4 minutes/ })).toContainText(/4:1\d$/);
  });

  for (const [w, h] of [
    [320, 568],
    [375, 667],
    [402, 714],
    [402, 874],
    [768, 1024],
  ] as const)
    test(`${String(w)}x${String(h)}: with a puzzle open, the new puzzle button is clear of the tab bar`, async ({
      page,
    }) => {
      await page.setViewportSize({ width: w, height: h });
      await startEasy(page);
      await page.getByRole('button', { name: 'Leave puzzle' }).click();
      const go = page.getByRole('button', { name: 'Start an Easy puzzle' });
      await expect(page.locator('.play-resume')).toBeVisible();
      const gap = async () => {
        const [a, bar] = [await go.boundingBox(), await page.locator('nav.tabbar').boundingBox()];
        return a && bar ? bar.y - (a.y + a.height) : -1;
      };
      // the shortest phone has no room for it all: there it scrolls clear
      if (h < 600)
        await page.evaluate(() => {
          window.scrollTo(0, document.documentElement.scrollHeight);
        });
      await expect.poll(gap).toBeGreaterThanOrEqual(4);
      await targets44(page);
      await noSideScroll(page);
      // an iPhone's Home Screen: the notch and the home bar take their part of the window
      if (h === 874) {
        await page.evaluate(() => {
          document.documentElement.style.setProperty('--safe-t', '62px');
          document.documentElement.style.setProperty('--safe-b', '34px');
        });
        await expect.poll(gap).toBeGreaterThanOrEqual(4);
      }
    });

  for (const show of [true, false])
    test(`coming back outlines the last number placed for a moment, right or wrong alike, Show mistakes ${show ? 'on' : 'off'}`, async ({
      page,
    }) => {
      const g = await startPlay(0, 0, 'coach');
      const i = g.given.indexOf(0);
      const right = g.solution[i] ?? 0;
      const outline = page.locator('.board-last');
      const back = async () => {
        await page.getByRole('button', { name: 'Pause' }).click();
        await page.getByRole('button', { name: 'Keep playing' }).click();
        await expect(board(page)).toBeVisible();
      };
      await startEasy(page);
      await expect(outline).toHaveCount(0);
      if (!show) {
        await page.getByRole('button', { name: 'Leave puzzle' }).click();
        await patchSave(page, 's.settings.showMistakes = false;');
        await page.getByRole('button', { name: 'Keep playing' }).click();
      }
      const looks: string[] = [];
      for (const n of [right, (right % 9) + 1]) {
        await board(page)
          .locator(`[data-i="${String(i)}"]`)
          .click();
        await page.keyboard.press(String(n));
        await expect(outline).toHaveCount(0); // only on coming back
        await back();
        await expect(outline).toHaveCount(1);
        looks.push(
          await outline.evaluate((el) => {
            const c = getComputedStyle(el);
            const [a, b] = [el.getBoundingClientRect(), el.closest('.board')?.getBoundingClientRect()];
            return JSON.stringify([
              c.boxShadow,
              c.opacity,
              c.animationName,
              a.x - (b?.x ?? 0),
              a.y - (b?.y ?? 0),
              a.width,
            ]);
          }),
        );
        await noRunningAnimations(page);
        await expect(outline).toHaveCount(0, { timeout: 4000 });
      }
      expect(looks[0]).toBe(looks[1]);
      // the page reloaded, and back from another app
      await page.reload();
      await page.getByRole('button', { name: 'Keep playing' }).click();
      await expect(outline).toHaveCount(1);
      // the next tap on the board and it's gone
      await empties(page).last().click();
      await expect(outline).toHaveCount(0);
      const away = (hidden: boolean) =>
        page.evaluate((hidden) => {
          Object.defineProperty(document, 'hidden', { configurable: true, value: hidden });
          document.dispatchEvent(new Event('visibilitychange'));
        }, hidden);
      await away(true);
      await away(false);
      await expect(outline).toHaveCount(1);
      // a note, then an undo: nothing
      await page.keyboard.press('n');
      await page.keyboard.press('5');
      await back();
      await expect(outline).toHaveCount(0);
      await page.keyboard.press('Control+z');
      await back();
      await expect(outline).toHaveCount(0);
    });

  // the owner, 12/24: on your own a wrong number is shown as wrong, but not explained
  for (const [w, h] of [
    [320, 568],
    [402, 874],
  ] as const)
    test(`${String(w)}x${String(h)}: on my own a wrong number is shown and counted, never explained, and the board stays put`, async ({
      page,
    }) => {
      await page.setViewportSize({ width: w, height: h });
      await openSetup(page);
      await page.getByRole('radio', { name: 'On my own' }).click();
      await page.getByRole('button', { name: 'Start an Easy puzzle' }).click();
      await expect(board(page)).toBeVisible();
      const place = await board(page).boundingBox();
      const wrong = page.locator('.board-cell.is-wrong');
      const plain = async () => {
        await expect(wrong).toHaveCount(1);
        await expect(mistakes(page)).toHaveText('1 mistake');
        await expect(line(page)).toHaveCount(0);
        await expect(page.locator('.board :is(.is-awake, .is-lit, .board-eyes, .board-beam:not(.is-off))')).toHaveCount(
          0,
        );
        expect(await board(page).boundingBox()).toEqual(place);
      };
      const { given } = await startPlay(0, 0, 'free');
      const i = given.indexOf(0);
      // a number its row already has
      const d = given.find((n, k) => n && Math.floor(k / 9) === Math.floor(i / 9)) ?? 0;
      const sq = board(page).locator(`[data-i="${String(i)}"]`);
      await sq.click();
      await page.keyboard.press(String(d));
      await plain();
      await expect(page.locator('#app-live')).toHaveText(`${String(d)} is not right. Mistakes: 1.`);
      // tapped again later (the shapes tip has its turn on the line in between)
      await empties(page).last().click();
      await sq.click();
      await plain();
      // a reload opens it paused
      await page.reload();
      await page.getByRole('button', { name: 'Keep playing' }).first().click();
      await sq.click();
      await plain();
    });

  for (const [w, h, home] of [
    [320, 568, 0],
    [375, 667, 0],
    [402, 812, 34],
  ] as const)
    test(`${String(w)}x${String(h)}: Coach, on my own: it becomes Hint, nothing moves, and it’s still there after a reload`, async ({
      page,
    }) => {
      await page.setViewportSize({ width: w, height: h });
      await openSetup(page);
      await page.getByRole('radio', { name: 'On my own' }).click();
      await page.getByRole('button', { name: 'Start an Easy puzzle' }).click();
      await expect(board(page)).toBeVisible();
      await page.evaluate((b) => {
        document.documentElement.style.setProperty('--safe-b', `${String(b)}px`);
      }, home);
      const sq = empties(page).first();
      await sq.click();
      await page.getByRole('button', { name: 'Notes' }).click();
      await page.keyboard.press('4');
      const all = page.getByRole('toolbar').getByRole('button');
      await expect(all).toHaveCount(4);
      const at = async () => [
        await board(page).boundingBox(),
        ...(await Promise.all((await all.all()).map((b) => b.boundingBox()))),
        await page.locator('.puzzle-pad-keys').boundingBox(),
      ];
      const was = await at();
      const coach = page.getByRole('button', { name: 'Bring in the coach' });
      // two quick taps bring the coach, and ask for nothing
      await coach.dblclick();
      await expect(hintKey(page)).toHaveText('Hint');
      await expect(coach).toHaveCount(0);
      await expect(line(page)).toHaveCount(0); // the key says it
      await expect(page.locator('#app-live')).toHaveText('Hint');
      expect(await at()).toEqual(was);
      await targets44(page);
      await noSideScroll(page);
      await sq.click();
      await expect(line(page)).toHaveCount(0);
      await expect.poll(async () => (await stored(page)).play.games['play:0:0']?.mode).toBe('coach');
      await page.reload();
      await page.getByRole('button', { name: 'Keep playing' }).first().click();
      await expect(hintKey(page)).toHaveText('Hint');
      await expect(sq.locator('.board-notes')).toContainText('4');
    });

  test('a held Enter on Hint asks once: no check and no help until a second press (Codex #2)', async ({ page }) => {
    await startEasy(page);
    // on a fresh board a held Enter gives one hint: it doesn't climb to Do it and play a move
    const filled = await board(page).locator('.is-user').count();
    await hintKey(page).focus();
    for (let k = 0; k < 6; k++) await page.keyboard.down('Enter');
    await page.keyboard.up('Enter');
    await expect(hintKey(page)).toHaveText('Where?');
    await expect(board(page).locator('.is-user')).toHaveCount(filled);
    await placeWrong(page, true);
    await patchSave(page, 's.settings.showMistakes = false;');
    await page.getByRole('button', { name: 'Keep playing' }).first().click();
    await hintKey(page).focus();
    // held down: the first keydown asks, the repeats press nothing
    await page.keyboard.down('Enter');
    for (let k = 0; k < 4; k++) await page.keyboard.down('Enter');
    await page.keyboard.up('Enter');
    await expect(line(page)).toHaveText('Check your numbers? This shows which ones are wrong.');
    await expect(page.locator('.board-cell.is-wrong')).toHaveCount(0);
    // no check was charged as help (a check is tier 0)
    const tiers = async () =>
      Object.values((await stored(page)).play.games).flatMap(
        (x) => (x as { data?: { hints?: { tier: number }[] } }).data?.hints?.map((h) => h.tier) ?? [],
      );
    expect(await tiers()).not.toContain(0);
    // a second, separate press is a decision: it checks
    await page.getByRole('button', { name: 'Yes, check' }).press('Enter');
    await expect(line(page)).toHaveText(/^One of your numbers isn’t right\. Fix it/);
    await expect(page.locator('.board-cell.is-wrong')).toHaveCount(1);
    await expect.poll(tiers).toContain(0);
  });

  test('“Check your numbers?”: H, digits, Erase and Undo wait for an answer; Tab, Space and Enter give it (Improve 4 review)', async ({
    page,
  }) => {
    await startEasy(page);
    await placeWrong(page, true);
    await patchSave(page, 's.settings.showMistakes = false;');
    await page.getByRole('button', { name: 'Keep playing' }).first().click();
    const mine = page.locator('.board-cell.is-user').first();
    await mine.click();
    const had = await mine.innerText();
    const asks = 'Check your numbers? This shows which ones are wrong.';
    const quiet = async () => {
      for (const key of ['h', 's', '1', '2', 'Backspace', 'Control+z', 'n']) await page.keyboard.press(key);
      await expect(line(page)).toHaveText(asks);
      await expect(page.locator('.board-cell.is-wrong')).toHaveCount(0);
      expect(await mine.innerText()).toBe(had);
    };
    // from a square, which keeps the focus and has keys of its own; then from an answer
    await page.keyboard.press('h');
    await quiet();
    const no = page.getByRole('button', { name: 'Not now' });
    const yes = page.getByRole('button', { name: 'Yes, check' });
    for (let k = 0; k < 6 && !(await no.evaluate((el) => el === document.activeElement)); k++)
      await page.keyboard.press('Tab');
    await expect(no).toBeFocused();
    await quiet();
    await page.keyboard.press('Space');
    await expect(line(page)).toHaveCount(0);
    await page.keyboard.press('h');
    await expect(line(page)).toHaveText(asks);
    await yes.focus();
    await page.keyboard.press('Enter');
    await expect(line(page)).toHaveText(/^One of your numbers isn’t right\. Fix it/);
    await expect(page.locator('.board-cell.is-wrong')).toHaveCount(1);
  });

  test('a hint asked for in another tab replaces this tab’s old line on Use this tab (Improve 4 review)', async ({
    page,
    context,
  }) => {
    await openSetup(page);
    await page.getByRole('radio', { name: 'On my own' }).click();
    await page.getByRole('button', { name: 'Start an Easy puzzle' }).click();
    await page.getByRole('button', { name: 'Bring in the coach' }).click();
    await page.keyboard.press('5');
    await expect(line(page)).toHaveText('Tap a square first.');
    const other = await context.newPage();
    await other.goto('./#/play');
    await other.getByRole('button', { name: 'Keep playing' }).first().click();
    await hintKey(other).click();
    await expect(hintKey(other)).toHaveText('Where?');
    const said = await line(other).innerText();
    await page.getByRole('button', { name: 'Use this tab' }).click();
    await expect(hintKey(page)).toHaveText('Where?');
    await expect(line(page)).toHaveText(said);
    await other.close();
  });

  // D29: the color-blind shape on a wrong square read as a 6px speck: it's 14 to 18px now, inside its square
  test('color-blind shapes: the warning on a wrong square is at least 14px', async ({ page }) => {
    await startEasy(page);
    await patchSave(page, 's.settings.colorBlindShapes = true;');
    await page.getByRole('button', { name: 'Keep playing' }).first().click();
    await placeWrong(page);
    const shape = page.locator('.board-cell.is-wrong > .board-shape');
    await expect(shape).toHaveCSS('background-image', /linear-gradient/);
    const { w, cell } = await shape.evaluate((el) => ({
      w: el.getBoundingClientRect().width,
      cell: el.parentElement?.getBoundingClientRect().width ?? 0,
    }));
    expect(w).toBeGreaterThanOrEqual(14);
    expect(w).toBeLessThanOrEqual(Math.min(18, cell / 2));
  });

  test('settings: mistakes hidden, shapes, auto-notes; an old save’s Numbers left does nothing', async ({ page }) => {
    await startEasy(page);
    await placeWrong(page, true);
    await patchSave(
      page,
      's.settings.showMistakes = false; s.settings.numbersLeft = false; s.settings.colorBlindShapes = true; s.settings.autoNotes = true;',
    );
    // a reload opens the puzzle paused, as the live app does
    await page.getByRole('button', { name: 'Keep playing' }).first().click();
    await expect(mistakes(page)).toHaveCount(0);
    await expect(page.locator('.board-cell.is-wrong')).toHaveCount(0);
    // A4 (owner Q4): with mistakes hidden, Hint asks before it checks, and says nothing about the number until Yes
    await hintKey(page).click();
    await expect(line(page)).toHaveText('Check your numbers? This shows which ones are wrong.');
    await expect(page.locator('.board-cell.is-wrong')).toHaveCount(0);
    await page.getByRole('button', { name: 'Yes, check' }).click();
    await expect(line(page)).toHaveText(/^One of your numbers isn’t right\. Fix it/);
    await expect(page.locator('.board-cell.is-wrong')).toHaveCount(1);
    await page.keyboard.press('Control+z');
    // auto-notes (set in Settings: the tools have no Auto, D10): every possible digit
    await expect(page.getByRole('button', { name: 'Auto-notes' })).toHaveCount(0);
    await expect(board(page).locator('.board-notes').first()).toBeVisible();
    // with auto-notes, a note only goes when a pattern rules it out
    await empties(page).first().click();
    await page.keyboard.press('n');
    const label = (await empties(page).first().getAttribute('aria-label')) ?? '';
    const note = /notes ([\d ]+)/.exec(label)?.[1]?.split(' ')[0] ?? '1';
    await page.keyboard.press(note);
    // said on the line under the board, where the hints are
    await expect(line(page)).toHaveText(/No pattern rules that note out yet\.|Auto-notes/);
    await expect(page.locator('.ui-toast')).toHaveCount(0);
  });

  for (const [w, h] of [
    [320, 568],
    [375, 667],
    [402, 874],
    [768, 1024],
    [874, 402],
    [1280, 800],
  ] as const)
    test(`${String(w)}x${String(h)}: the color-blind shapes tip is on the line under the board, once what’s wrong has been said, and covers nothing`, async ({
      page,
    }) => {
      await page.setViewportSize({ width: w, height: h });
      await startEasy(page);
      await placeWrong(page);
      await expect(line(page)).toHaveText(/already sees? this square/);
      await expect(page.getByText('1 mistake', { exact: true })).toBeVisible();
      await empties(page).nth(4).click();
      await expect(line(page)).toHaveText('Color-blind shapes are in Settings.');
      await expect(page.locator('.ui-toast')).toHaveCount(0);
      const t = await line(page).boundingBox();
      for (const sel of ['.board', '.puzzle-pad', '.ui-stage-top']) {
        const r = await page.locator(sel).boundingBox();
        if (!t || !r) throw new Error('not on screen');
        const apart =
          t.y + t.height <= r.y + 1 ||
          r.y + r.height <= t.y + 1 ||
          t.x + t.width <= r.x + 1 ||
          r.x + r.width <= t.x + 1;
        expect(apart, `the tip is over ${sel}`).toBe(true);
      }
      // it goes by itself
      await expect(line(page)).toHaveCount(0, { timeout: 9000 });
    });

  test('the first mistake just before the last number: Solved opens without the tip', async ({ page }) => {
    const g = await startPlay(0, 0, 'coach');
    const last = g.given.indexOf(0);
    await startEasy(page);
    const b = g.solution.map((n, i) => (i === last ? 0 : n));
    await patchSave(page, `const q = s.play.games['play:0:0']; q.data.b = ${JSON.stringify(b)};`);
    await page.getByRole('button', { name: 'Keep playing' }).click();
    await board(page)
      .locator(`[data-i="${String(last)}"]`)
      .click();
    const right = g.solution[last] ?? 0;
    await page.keyboard.press(String((right % 9) + 1));
    await page.keyboard.press(String(right));
    await expect(page.locator('.stage-time')).toBeVisible();
    await expect(page.getByText('Color-blind shapes')).toHaveCount(0);
  });

  test('saved and resumed: reload opens paused with the clock kept; back keeps it for Continue', async ({ page }) => {
    await startEasy(page);
    await empties(page).nth(2).click();
    await hintKey(page).click(); // Hint
    await expect(page.getByRole('timer')).toHaveAttribute('aria-label', /^Time [2-9] seconds/, { timeout: 8000 });
    await page.keyboard.press('h');
    await page.keyboard.press('h');
    await page.keyboard.press('h'); // Do it: a digit placed
    const filled = await board(page).locator('.is-user').count();
    expect(filled).toBe(1);
    const givens = await board(page).locator('.is-given').count();
    await expect
      .poll(async () => (await stored(page)).play.games['play:0:0']?.data.b.filter(Boolean).length)
      .toBe(givens + 1);
    await page.reload();
    await expect(page.getByRole('heading', { level: 1, name: 'Paused' })).toBeVisible();
    await page.getByRole('button', { name: 'Keep playing' }).first().click();
    expect(((await page.getByRole('timer').textContent()) ?? '') >= '0:02').toBe(true);
    await expect(board(page).locator('.is-user')).toHaveCount(1);
    await page.getByRole('button', { name: 'Leave puzzle' }).click();
    await expect.poll(async () => (await stored(page)).play.games['play:0:0']?.paused).toBe(true);
    const cont = page.getByRole('button', { name: 'Keep playing' });
    await expect(cont).toBeVisible();
    await expect(page.locator('.play-resume')).toContainText(/\d% done/);
    const s = await stored(page);
    const game = s.play.games['play:0:0'];
    expect(game?.paused).toBe(true);
    expect(game?.mode).toBe('coach');
    await cont.click();
    await expect(board(page)).toBeVisible();
    await expect(page.getByRole('button', { name: 'Pause' })).toBeVisible();
  });

  test('each difficulty keeps its own puzzle: Easy stays open after a Medium starts, each with Continue (P1)', async ({
    page,
  }) => {
    await startEasy(page);
    await empties(page).first().click();
    await placeWrong(page, true); // any digit the player typed keeps the puzzle theirs
    await page.getByRole('button', { name: 'Leave puzzle' }).click();
    await page.getByRole('radio', { name: /^Medium/ }).click();
    await page.getByRole('button', { name: 'Start a Medium puzzle' }).click();
    await expect(board(page)).toBeVisible();
    await page.getByRole('button', { name: 'Leave puzzle' }).click();
    const easy = page.locator('.play-resume', { hasText: 'Easy' }).getByRole('button', { name: 'Keep playing' });
    await expect(easy).toBeVisible();
    // the one played last comes first; the other is beside it, in a strip to swipe
    await expect(page.locator('.play-resume h2')).toHaveText(['Medium', 'Easy']);
    await expect(page.locator('.play-resume').nth(1)).toContainText(/\d+% done/);
    // your numbers show on the small board of each
    await expect(page.locator('.play-mini > i')).toHaveCount(162);
    await expect.poll(async () => (await stored(page)).play.cur.slice(0, 2).every((n) => n >= 0)).toBe(true);
    await easy.click();
    await expect(board(page)).toBeVisible();
    await expect(board(page).locator('.is-user, .is-wrong')).not.toHaveCount(0);
  });

  test('a game saved before modes were kept: coached if it used a hint, else the mode Play is on', async ({ page }) => {
    await openSetup(page);
    await page.getByRole('radio', { name: 'On my own' }).click();
    await page.getByRole('button', { name: 'Start an Easy puzzle' }).click();
    await expect(board(page)).toBeVisible();
    await expect(hintKey(page)).toHaveCount(0);
    // no mode, a hint in the log: coached
    await patchSave(
      page,
      "const g = s.play.games['play:0:0']; delete g.mode; g.data.hints = [{ t: 2, tier: 1 }]; s.play.mode = 'free';",
    );
    await page.getByRole('button', { name: 'Keep playing' }).first().click();
    await expect(hintKey(page)).toBeVisible();
    // no mode, no hints: the mode Play is on
    await patchSave(
      page,
      "const g = s.play.games['play:0:0']; delete g.mode; g.data.hints = []; s.play.mode = 'free';",
    );
    await page.getByRole('button', { name: 'Keep playing' }).first().click();
    await expect(hintKey(page)).toHaveCount(0);
  });

  test('Quit puzzle, on Paused, asks first; Yes goes to Play, and the level gives the next one', async ({ page }) => {
    await startEasy(page);
    await placeWrong(page, true);
    await page.getByRole('button', { name: 'Pause' }).click();
    await expect(page.getByRole('button', { name: 'Start over' })).toHaveCount(0);
    await page.getByRole('button', { name: 'Quit puzzle' }).click();
    const dlg = page.getByRole('dialog', { name: 'Quit puzzle?' });
    await expect(dlg).toContainText('You’ll lose your numbers and notes in the Easy puzzle.');
    await dlg.getByRole('button', { name: 'Keep playing' }).click();
    await expect(board(page).locator('.is-user')).toHaveCount(1);
    await page.getByRole('button', { name: 'Pause' }).click();
    await page.getByRole('button', { name: 'Quit puzzle' }).click();
    await dlg.getByRole('button', { name: 'Yes, quit' }).click();
    await expect(page).toHaveURL(/#\/play$/);
    await expect(page.getByRole('heading', { level: 1, name: 'Play' })).toBeFocused();
    await expect(page.locator('.play-resume')).toHaveCount(0);
    await expect.poll(async () => (await stored(page)).play.cur[0]).toBe(-1);
    expect((await stored(page)).play.games).toEqual({});
    await page.getByRole('button', { name: 'Start an Easy puzzle' }).click();
    await expect(board(page).locator('.is-user')).toHaveCount(0);
    const g = await startPlay(0, 1, 'coach');
    await expect(board(page).locator('.is-given .board-digit')).toHaveText(g.given.filter(Boolean).map(String));
    await expect.poll(async () => (await stored(page)).play.cur[0]).toBe(1);
  });

  test('setup: a level with a puzzle open asks before replacing it', async ({ page }) => {
    await startEasy(page);
    await page.getByRole('button', { name: 'Leave puzzle' }).click();
    await page.getByRole('button', { name: 'Start an Easy puzzle' }).click();
    const dlg = page.getByRole('dialog', { name: 'Start a new puzzle?' });
    await expect(dlg).toContainText('You left an Easy puzzle open. A new one ends it.');
    await dlg.getByRole('button', { name: 'Keep playing' }).click();
    await expect(board(page)).toBeVisible();
    await page.getByRole('button', { name: 'Leave puzzle' }).click();
    // Medium has none: it starts at once, and Easy stays open
    await page.getByRole('radio', { name: /Medium/ }).click();
    await page.getByRole('button', { name: 'Start a Medium puzzle' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Medium puzzle' })).toBeAttached();
    await expect
      .poll(async () => Object.keys((await stored(page)).play.games).sort())
      .toEqual(['play:0:0', 'play:1:0']);
  });

  test('laptop keys: Space pauses and resumes, Ctrl+Z undoes', async ({ page }) => {
    await startEasy(page);
    await placeWrong(page);
    await page.locator('body').click({ position: { x: 1, y: 1 } });
    await page.keyboard.press('Control+z');
    await expect(page.locator('.board-cell.is-wrong')).toHaveCount(0);
    await page.keyboard.press(' ');
    await expect(page.getByRole('heading', { level: 1, name: 'Paused' })).toBeVisible();
    await page.keyboard.press(' ');
    await expect(board(page)).toBeVisible();
  });

  test('another tab: this one reads only, says so, and can take over', async ({ page, context }) => {
    await startEasy(page);
    const other = await context.newPage();
    await other.goto('./#/play');
    await expect(other.getByRole('heading', { level: 1, name: 'Play' })).toBeVisible();
    // the newest tab writes; the first one stays on its board and says why: keys off, the clock stopped
    const said = page.getByText('Gridschool is open in another tab.').filter({ visible: true });
    const take = page.getByRole('button', { name: 'Use this tab' });
    await expect(said.first()).toBeVisible();
    await expect(board(page)).toBeVisible();
    await expect(page.locator('.stage-pad')).toHaveAttribute('inert', '');
    const t = await page.getByRole('timer').textContent();
    await page.waitForTimeout(1500);
    expect(await page.getByRole('timer').textContent()).toBe(t);
    // Paused says it too
    await page.getByRole('button', { name: 'Pause' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Paused' })).toBeVisible();
    await expect(said.first()).toBeVisible();
    await take.click();
    await expect(take).toHaveCount(0);
    await page.getByRole('button', { name: 'Keep playing' }).click();
    await expect(board(page)).toBeVisible();
    await expect(page.locator('.stage-pad')).not.toHaveAttribute('inert', '');
    // and now the other tab is the read-only one, on setup too
    await expect(other.locator('.play-other-tab')).toContainText('Gridschool is open in another tab.');
    await expect(other.getByRole('button', { name: 'Keep playing' })).toBeVisible();
    await other.close();
  });

  test('storage refuses a save: a calm toast, and play goes on', async ({ page }) => {
    await startEasy(page);
    await page.evaluate(() => {
      const proto = Storage.prototype;
      const set = Object.getOwnPropertyDescriptor(proto, 'setItem')?.value as (k: string, v: string) => void;
      proto.setItem = function (this: Storage, k: string, v: string) {
        if (k.startsWith('gsnext.save')) throw new DOMException('full', 'QuotaExceededError');
        set.call(this, k, v);
      };
    });
    await empties(page).first().click();
    await page.keyboard.press('1');
    await expect(page.locator('.ui-toast')).toHaveText(
      'Couldn’t save on this device. Your progress is kept while this tab is open.',
    );
    await expect(board(page)).toBeVisible();
    await expect(page.getByRole('button', { name: 'Pause' })).toBeEnabled();
  });

  test('storage refuses from the first launch: a lasting cover, play without saving, and Try again saves it (review 4, B5)', async ({
    page,
  }) => {
    await page.addInitScript(() => {
      const proto = Storage.prototype;
      const set = Object.getOwnPropertyDescriptor(proto, 'setItem')?.value as (k: string, v: string) => void;
      proto.setItem = function (this: Storage, k: string, v: string) {
        if (!sessionStorage.getItem('let-save') && this === localStorage)
          throw new DOMException('full', 'QuotaExceededError');
        set.call(this, k, v);
      };
    });
    await page.goto('./#/play');
    const cover = page.getByRole('dialog', { name: 'Can’t save on this device.' });
    await expect(cover).toBeVisible();
    // it stays: not a toast that goes
    await page.waitForTimeout(800);
    await expect(cover).toBeVisible();
    // the cover says it: no failed-save toast over Try again as well (Codex R1-lite #6)
    await expect(page.getByText('Your progress is kept while this tab is open.')).toHaveCount(0);
    await cover.getByRole('button', { name: 'Play without saving' }).click();
    await expect(cover).toBeHidden();
    await expect(page.getByText('Not saving. Nothing here is kept.')).toBeVisible();
    await page.getByRole('button', { name: /^Start an? .* puzzle$/ }).click();
    await expect(board(page)).toBeVisible();
    const first = empties(page).first();
    const cell = Number(await first.getAttribute('data-i'));
    await first.click();
    await page.keyboard.press('1');
    // storage works again: Try again (from Play's setup) saves what was played
    await page.evaluate(() => {
      sessionStorage.setItem('let-save', '1');
    });
    await page.goto('./#/play');
    await expect(cover).toBeHidden();
    await page.getByRole('button', { name: 'Try again' }).click();
    await expect(page.getByText('Not saving. Nothing here is kept.')).toBeHidden();
    // the exact game and move, not just a save with a play section (Codex R1 #2)
    const saved = await page.evaluate(
      () =>
        JSON.parse(localStorage.getItem('gsnext.save') ?? '{}') as {
          play: { level: number; cur: number[]; games: Record<string, { data: { b: number[] } }> };
        },
    );
    const level = saved.play.level;
    const n = saved.play.cur[level] ?? -1;
    expect(n).toBeGreaterThanOrEqual(0);
    expect(saved.play.games['play:' + String(level) + ':' + String(n)]?.data.b[cell]).toBe(1);
    // and after a reload the same square still holds the 1
    await page.reload();
    await page.getByRole('button', { name: 'Keep playing' }).click();
    await expect(board(page)).toBeVisible();
    await expect(board(page).locator('[data-i="' + String(cell) + '"]')).toContainText('1');
  });
});

test('Paused: one number rests on an empty grid, and none of yours is drawn', async ({ page }) => {
  await startEasy(page);
  await page.getByRole('button', { name: 'Pause' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Paused' })).toBeVisible();
  await expect(page.locator('.stage-rest')).toHaveText(/^[1-9]$/);
  await expect(page.locator('.board-cell')).toHaveCount(0);
});

test('the board and the pad at every size: DESIGN.md’s keys and tools, all on screen', async ({ page }) => {
  test.skip(!test.info().project.name.endsWith('-phone'), 'sets its own sizes');
  await startEasy(page);
  // the window, a key, a tool, the pad's height
  for (const [w, h, key, tool, pad] of [
    [320, 568, [58, 44], [74, 44], 146],
    [375, 667, [65, 49], [84, 48], 176],
    [402, 714, [71, 57], [90, 53], 196],
    [402, 874, [71, 103], [90, 66], 300],
    [768, 1024, [110, 103], [140, 66], 300],
    [1280, 800, [78, 140], [101, 88], 416],
  ] as const) {
    await page.setViewportSize({ width: w, height: h });
    const at = `${String(w)}x${String(h)}`;
    const box = async (sel: string) => {
      const b = await page.locator(sel).first().boundingBox();
      if (!b) throw new Error('no ' + sel);
      return b;
    };
    for (const [sel, want] of [
      ['.number-pad-key', key],
      ['.ui-tools-btn', tool],
    ] as const) {
      const b = await box(sel);
      expect(Math.abs(b.width - want[0]), `${at} ${sel} width ${String(b.width)}`).toBeLessThanOrEqual(1);
      expect(Math.abs(b.height - want[1]), `${at} ${sel} height ${String(b.height)}`).toBeLessThanOrEqual(1);
    }
    const p = await box('.puzzle-pad');
    expect(Math.abs(p.height - pad), `${at} pad ${String(p.height)}`).toBeLessThanOrEqual(1);
    expect(p.y + p.height).toBeLessThanOrEqual(h + 0.5);
    // the board is square, whole, and as wide as a phone
    const b = await box('.board');
    expect(Math.abs(b.width - b.height)).toBeLessThanOrEqual(1);
    if (w < 700) expect(Math.abs(b.width - w)).toBeLessThanOrEqual(1);
  }
});

test('the pad never moves: words, a Why and a clash come and go above it', async ({ page }) => {
  test.skip(!test.info().project.name.endsWith('-phone'), 'sets its own phone sizes');
  const g = await startPlay(0, 0, 'coach');
  const i = g.given.indexOf(0);
  await startEasy(page);
  const sq = board(page).locator(`[data-i="${String(i)}"]`);
  await sq.click();
  await page.keyboard.press(String(g.solution[i]));
  const why = page.getByRole('button', { name: 'Why is this number here?' });
  for (const [width, height] of [
    [375, 667],
    [320, 568],
  ] as const) {
    await page.setViewportSize({ width, height });
    await board(page).locator('.is-given').first().click();
    await expect(why).toHaveCount(0);
    const before = await page.locator('.puzzle-pad').boundingBox();
    await sq.click();
    await expect(why).toBeVisible();
    expect(await page.locator('.puzzle-pad').boundingBox()).toEqual(before);
    // a long Why takes the pad's place, never the board's, and gives it back
    await why.click();
    await expect(line(page).first()).toHaveText(/\d/);
    const over = page.locator('.stage-words');
    if (await over.count()) {
      const [o, b] = [await over.boundingBox(), await board(page).boundingBox()];
      expect(o && b && o.y >= b.y + b.height - 1).toBe(true);
      await over.getByRole('button', { name: 'Close' }).click();
      await expect(page.getByRole('button', { name: 'Read it again' })).toBeVisible();
    }
    expect(await page.locator('.puzzle-pad').boundingBox()).toEqual(before);
  }
});

test('320x568: long words, closed, then Pause and back: still closed, and the puzzle goes on (it froze here)', async ({
  page,
}) => {
  test.skip(!test.info().project.name.endsWith('-phone'), 'sets its own phone size');
  await page.setViewportSize({ width: 320, height: 568 });
  await startEasy(page);
  // an easy puzzle's hints fit (T10): a number that has just one place left in its column has the longer reason
  const g = await startPlay(0, 0, 'coach');
  await board(page).locator('[data-i="12"]').click();
  await page.keyboard.press(String(g.solution[12]));
  await page.getByRole('button', { name: 'Why is this number here?' }).click();
  await page.locator('.stage-words').getByRole('button', { name: 'Close' }).click();
  await page.getByRole('button', { name: 'Pause' }).click();
  await page.getByRole('button', { name: 'Keep playing' }).click({ timeout: 4000 });
  await expect(page.getByRole('button', { name: 'Read it again' })).toBeVisible();
  await expect(page.locator('.stage-words')).toHaveCount(0);
  await empties(page).first().click();
  await expect(empties(page).first()).toHaveClass(/is-sel/);
});

test('the timer’s spoken name is the time on the clock, not the time it started (T15)', async ({ page }) => {
  await startEasy(page);
  const timer = page.getByRole('timer');
  await expect(timer).toHaveAttribute('aria-label', /^Time [0-2] seconds?$/);
  await expect(timer).toHaveAttribute('aria-label', /^Time [3-9] seconds$/, { timeout: 8000 });
  // the name follows the visible clock (no live region: it isn't read out every second)
  await expect(timer).not.toHaveAttribute('aria-live', /./);
});

// Alive fix 1: on an iPhone each key carries an invisible native switch, so the finger's own tap gives iOS's tick.
// The tick itself needs a real iPhone; here: the switch is there, hidden from screen readers and the tab order,
// and tapping where the key is (on the switch) still places the number.
test.describe('iPhone haptics', () => {
  test.use({
    userAgent:
      'Mozilla/5.0 (iPhone; CPU iPhone OS 26_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.5 Mobile/15E148 Safari/604.1',
  });
  test('a tap on a key lands on its switch and still places the number', async ({ page }) => {
    await page.goto('./#/play');
    // openSetup loads the page again: leaving mid-load, WebKit reports the cancelled CSS as an error
    await page.waitForLoadState('networkidle');
    const hasSwitch = await page.evaluate(() => 'switch' in HTMLInputElement.prototype);
    test.skip(!hasSwitch, 'this browser has no native switch (only Safari does)');
    await openSetup(page);
    await page.getByRole('button', { name: 'Start an Easy puzzle' }).click();
    await expect(board(page)).toBeVisible();
    const cell = empties(page).first();
    await cell.click();
    const key = page.locator('.number-pad-key:not(.number-pad-erase, .is-spent)').first();
    const tick = key.locator('input.haptic-tick');
    await expect(tick).toHaveAttribute('aria-hidden', 'true');
    await expect(tick).toHaveAttribute('tabindex', '-1');
    const digit = (await key.evaluate((k) => k.firstChild?.textContent ?? '')).trim();
    // the point the finger lands on is the switch
    const hit = await key.evaluate((k) => {
      const r = k.getBoundingClientRect();
      return document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)?.className;
    });
    expect(hit).toBe('haptic-tick');
    // a phone taps; the laptop window clicks the same point
    if (test.info().project.use.hasTouch) await key.tap();
    else await key.click();
    await expect(cell.locator('.board-digit')).toHaveText(digit);
    // the key's name is unchanged for screen readers
    await expect(key).toHaveAccessibleName(new RegExp('^' + digit + '\\b'));
  });
});
