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
const coachBtn = (page: Page) => page.locator('.play-coach .ui-btn');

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
  for (let k = 0; k < 400 && !(await page.locator('.play-solved').count()); k++) await page.keyboard.press('h');
  await expect(page.getByRole('heading', { level: 1, name: 'Solved!' })).toBeVisible();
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
      expect(stops).toEqual(expect.arrayContaining(['Settings', 'Start an Easy puzzle']));
      await nothingUnderPill(page);
    });

    test('playing: board and keys fit, contrast, targets, focus', async ({ page }) => {
      await startEasy(page);
      await empties(page).nth(3).click();
      await noSideScroll(page);
      // the whole puzzle fits the window: no scrolling to reach the keys
      const keysBottom = await page.locator('.play-keys').evaluate((el) => el.getBoundingClientRect().bottom);
      const boardBottom = await board(page).evaluate((el) => el.getBoundingClientRect().bottom);
      expect(keysBottom).toBeLessThanOrEqual(size(page).height + 1);
      expect(boardBottom).toBeLessThanOrEqual(size(page).height + 1);
      await expect(page.locator('nav.tabbar')).toHaveCount(0);
      expect(await contrastAA(page)).toBeGreaterThan(20);
      await targets44(page);
      const stops = await focusRings(page);
      // one stop for the board; tools and keys follow
      expect(stops.filter((s) => s.startsWith('Row ')).length).toBe(1);
      // the order a person reads it: the top bar, the board, the coach, the tools, the keys
      expect(stops.slice(0, 3)).toEqual(['Back to Play', 'New puzzle', 'Pause']);
      expect(stops[3]).toMatch(/^Row /);
      expect(stops.at(-1)).toMatch(/^9, \d left$/);
      await placeWrong(page);
      expect(await contrastAA(page)).toBeGreaterThan(20);
    });

    test('paused: the board is hidden, the clock stops, every way out', async ({ page }) => {
      await startEasy(page);
      await page.getByRole('button', { name: 'Pause' }).click();
      await expect(page.getByRole('heading', { level: 1, name: 'Paused' })).toBeVisible();
      await expect(page.locator('.board')).toHaveCount(0);
      const t = await page.locator('.play-paused .play-timer').textContent();
      await page.waitForTimeout(1500);
      expect(await page.locator('.play-paused .play-timer').textContent()).toBe(t);
      // one way back in, one clock (D10)
      await expect(page.getByRole('button', { name: 'Keep playing' })).toHaveCount(1);
      await expect(page.locator('.play-paused')).not.toContainText('stopped at');
      await expect(page.getByRole('button', { name: 'New puzzle' })).toBeVisible();
      await expect(page.getByRole('link', { name: 'Today' })).toBeVisible();
      await noSideScroll(page);
      await contrastAA(page);
      await targets44(page);
      await focusRings(page);
      await noRunningAnimations(page);
      // Space resumes
      await page.locator('body').press('Escape');
      await expect(board(page)).toBeVisible();
    });

    test('solved: results, then the board, then results again', async ({ page }) => {
      test.setTimeout(90_000);
      await startEasy(page);
      await solveWithHints(page);
      await noSideScroll(page);
      await contrastAA(page);
      await targets44(page);
      await focusRings(page);
      await noRunningAnimations(page);
      // the banner, the time with one line, what you needed a hint for; a hinted solve sets no best
      // (P2, P3; the Alive direction, screen change 2)
      await expect(page.locator('.play-solved-title')).toHaveText('Solved!');
      await expect(page.locator('.play-solved-time b')).toHaveText(/^\d\d:\d\d$/);
      await expect(page.getByText('What you used')).toHaveCount(0);
      await expect(page.locator('.play-solved-line')).toHaveText('Your first Easy solve! Hints on, so no best time.');
      await expect(page.getByRole('heading', { name: 'You needed a hint for' })).toBeVisible();
      // a new player hasn't mastered the skill: their next lesson, never timed Spot drills for it (C1)
      await expect(page.getByRole('link', { name: /Your next lesson/ })).toHaveAttribute('href', /#\/learn\/[a-z]+$/);
      await expect(page.getByRole('link', { name: /Practice what you got stuck on/ })).toHaveCount(0);
      await page.getByRole('button', { name: 'Close and see the board' }).click();
      await expect(page.getByRole('grid', { name: 'Solved board' })).toBeVisible();
      await page.getByRole('button', { name: 'See results' }).click();
      await expect(page.getByRole('heading', { level: 1, name: 'Solved!' })).toBeVisible();
      // the save counted it, ticked Play for today, and keeps the finished game (the live app's rule)
      await expect.poll(async () => (await stored(page)).stats.solved[0]).toBe(1);
      const s = await stored(page);
      const st = s.stats;
      expect(st.best[0]).toBeNull();
      expect(JSON.stringify(s.today)).toContain('play');
      // New puzzle starts the next Easy one, running
      await page.getByRole('button', { name: 'New Easy puzzle' }).click();
      await expect(board(page)).toBeVisible();
      await expect.poll(async () => (await stored(page)).play.cur[0]).toBe(1);
    });
  });
}

test.describe('behavior', () => {
  test.skip(({ viewport }) => (viewport?.width ?? 0) !== 402, 'once, on the phone projects');

  test('digits, mistakes, undo and redo, erase, notes, numbers left', async ({ page }) => {
    await startEasy(page);
    const d = await placeWrong(page);
    await expect(page.locator('.play-mistakes')).toHaveText('1 mistake');
    const sq = empties(page).first();
    await expect(sq).toHaveAttribute('aria-label', new RegExp(`, ${String(d)}, yours, mistake$`));
    await page.getByRole('button', { name: 'Undo' }).click();
    await expect(sq).toHaveAttribute('aria-label', /empty$/);
    // mistakes count even after undo (the live app)
    await expect(page.locator('.play-mistakes')).toHaveText('1 mistake');
    await page.getByRole('button', { name: 'Redo' }).click();
    await expect(sq).toHaveAttribute('aria-label', /mistake$/);
    await page.getByRole('button', { name: 'Erase' }).click();
    await expect(sq).toHaveAttribute('aria-label', /empty$/);
    // notes: N toggles, digits write notes, keys hide their counts
    await page.keyboard.press('n');
    await expect(page.getByRole('group', { name: 'Number keys, notes mode' })).toBeVisible();
    await expect(page.locator('.play-keys small')).toHaveCount(0);
    await page.keyboard.press('1');
    await page.keyboard.press('2');
    await expect(sq).toHaveAttribute('aria-label', /empty, notes 1 2$/);
    await page.keyboard.press('n');
    await expect(page.locator('.play-keys small')).toHaveCount(9);
  });

  test('the coach ladder: Hint, Where?, Show me, Do it, and a wrong digit first', async ({ page }) => {
    await startEasy(page);
    await expect(page.locator('.play-coach-line')).toHaveText('Stuck? I can point you to the next step.');
    await placeWrong(page);
    await coachBtn(page).click();
    await expect(page.locator('.play-coach-line')).toHaveText(
      'One of your numbers isn’t right (red). Fix it and the coach can help again.',
    );
    await page.keyboard.press('Control+z');
    for (const [word, next] of [
      ['Hint', 'Where?'],
      ['Where?', 'Show me'],
      ['Show me', 'Do it'],
    ] as const) {
      await expect(coachBtn(page)).toHaveText(word);
      await coachBtn(page).click();
      await expect(coachBtn(page)).toHaveText(next);
      // plain words first (audit C17); the second rung names the technique only once its Watch is done, and this
      // player has learned nothing yet (C2), so it says where and what to look for
      if (word === 'Hint') await expect(page.locator('.play-coach-line')).toHaveText(/^(One|Some) .+ Find it\?$/);
      if (word === 'Where?')
        await expect(page.locator('.play-coach-line')).toHaveText(/^Look in .+ \(outlined\)\. [A-Z][^’]+\.$/);
      // one Hint, the coach's (D10): the tools have none
      await expect(page.getByRole('toolbar').getByRole('button', { name: next })).toHaveCount(0);
    }
    await expect(page.locator('.board-cell.m-area').first()).toBeVisible();
    const filled = await board(page).locator('.is-user').count();
    await coachBtn(page).click();
    await expect(board(page).locator('.is-user')).toHaveCount(filled + 1);
    await expect(coachBtn(page)).toHaveText('Hint');
    // the coach's button counts the hints used, for screen readers
    await expect(coachBtn(page)).toHaveAccessibleName('Hint, 1 hint used');
    // why is this digit here? (the digit Do it placed is selected)
    await page.getByRole('button', { name: 'Why is this number here?' }).click();
    await expect(page.locator('.play-coach-line')).not.toHaveText('Stuck? I can point you to the next step.');
  });

  test('a hint after your own number doesn’t replay its green flash', async ({ page }) => {
    await startEasy(page);
    const sq = empties(page).first();
    await sq.click();
    for (let d = 1; d <= 9 && !(await board(page).locator('.board-fx').count()); d++) {
      await page.keyboard.press(String(d));
      if (await page.locator('.board-cell.is-wrong').count()) await page.keyboard.press('Control+z');
    }
    await expect(board(page).locator('.board-fx')).not.toHaveCount(0);
    await coachBtn(page).click();
    await expect(board(page).locator('.board-fx')).toHaveCount(0);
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
    await coachBtn(page).click();
    await page.keyboard.press('Control+z');
    const b = g.solution.map((n, i) => (i === last ? 0 : n));
    await patchSave(page, `const q = s.play.games['play:0:0']; q.data.b = ${JSON.stringify(b)};`);
    await page.getByRole('button', { name: 'Keep playing' }).first().click();
    await board(page)
      .locator(`[data-i="${String(last)}"]`)
      .click();
    await page.keyboard.press(String(g.solution[last]));
    await expect(page.locator('.play-solved-line')).toContainText('Your first Easy solve! Hints on, so no best time.');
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
    await coachBtn(page).click();
    await expect(live).toHaveText('One of your numbers isn’t right (red). Fix it and the coach can help again.');
    await page.keyboard.press('Control+z');
    await page.getByRole('button', { name: 'New puzzle', exact: true }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Yes, new puzzle' }).click();
    await expect(live).toHaveText('New Easy puzzle. Good luck!');
    // heard only: nothing drops over the board's top rows (Codex C5)
    await expect(page.locator('.ui-toast')).toHaveCount(0);
  });

  test('setup: someone new can reach the rules from Play (audit E13)', async ({ page }) => {
    await openSetup(page);
    await page.getByRole('link', { name: 'How sudoku works' }).click();
    await expect(page).toHaveURL(/#\/intro\/1$/);
  });

  test('setup: levels in plain words, and no "Learn Scanning first" nudge on any level (P6)', async ({ page }) => {
    await openSetup(page);
    await expect(page.getByRole('radio', { name: /Easy/ })).toContainText('Scanning and singles');
    await expect(page.getByText('Singles only')).toHaveCount(0);
    for (const level of ['Easy', 'Medium', 'Hard', 'Expert']) {
      await page.getByRole('radio', { name: new RegExp(level) }).click();
      await expect(page.getByText(/Learn .+ first|skills this needs/)).toHaveCount(0);
    }
  });

  test('a new best: its own screen with the time it beat, and the best on Play home (P3, P4)', async ({ page }) => {
    const g = await startPlay(0, 0, 'free');
    const last = g.given.findIndex((n) => !n);
    await openSetup(page);
    await page.getByRole('radio', { name: 'On my own' }).click();
    await page.getByRole('button', { name: 'Start an Easy puzzle' }).click();
    await expect(board(page)).toBeVisible();
    await page.getByRole('button', { name: 'Back to Play' }).click();
    // one square left, 4:10 on the clock, and an Easy best of 5:03 to beat
    const b = g.solution.map((n, i) => (i === last ? 0 : n));
    await patchSave(
      page,
      `const q = s.play.games['play:0:0']; q.data.b = ${JSON.stringify(b)}; q.elapsed = 250000; q.paused = false;` +
        `s.stats = { solved: [1, 0, 0, 0], best: [303, null, null, null] };`,
    );
    await expect(page.locator('.play-bests li').first()).toHaveText(/^Easy\s*05:03$/);
    await page.getByRole('button', { name: /^Continue your Easy puzzle/ }).click();
    await board(page)
      .locator(`[data-i="${String(last)}"]`)
      .click();
    await page.keyboard.press(String(g.solution[last]));
    await expect(page.getByRole('heading', { level: 1, name: 'Solved!' })).toBeVisible();
    await expect(page.getByRole('group', { name: /a new best, beat 05:03$/ })).toBeVisible();
    await expect(page.locator('.play-best-beat')).toHaveText('beat 05:03');
    await expect(page.locator('.play-best-line')).toHaveText(/^\d+ seconds faster than your best\.$/);
    await expect(page.locator('.play-solved-mistakes')).toHaveCount(0); // no mistakes: nothing said
    await expect(page.getByRole('heading', { name: 'You needed a hint for' })).toHaveCount(0); // on my own
    await expect(page.getByRole('link', { name: /Practice what you got stuck on/ })).toHaveCount(0);
    await expect.poll(async () => (await stored(page)).stats.best[0]).toBeLessThan(303);
    await page.goto('./#/play');
    await expect(page.locator('.play-bests li').first()).toHaveText(/^Easy\s*04:1\d$/);
  });

  test('a reload while the clock runs keeps the time played (hunt B11)', async ({ page }) => {
    await startEasy(page);
    await expect(page.locator('.play-timer')).toHaveText(/^0?0:0[3-9]$/, { timeout: 8000 });
    await page.reload();
    await expect(page.getByRole('button', { name: 'Keep playing' }).first()).toBeVisible();
    const games = (await stored(page)).play.games as unknown as Record<string, { elapsed?: number }>;
    const elapsed = Math.max(...Object.values(games).map((x) => x.elapsed ?? 0));
    expect(elapsed).toBeGreaterThanOrEqual(3000);
  });

  test('a held Enter on Hint asks once: no check and no help until a second press (Codex #2)', async ({ page }) => {
    await startEasy(page);
    // on a fresh board a held Enter gives one hint: it doesn't climb to Do it and play a move
    const filled = await board(page).locator('.is-user').count();
    await coachBtn(page).focus();
    for (let k = 0; k < 6; k++) await page.keyboard.down('Enter');
    await page.keyboard.up('Enter');
    await expect(coachBtn(page)).toHaveText('Where?');
    await expect(board(page).locator('.is-user')).toHaveCount(filled);
    await placeWrong(page, true);
    await patchSave(page, 's.settings.showMistakes = false;');
    await page.getByRole('button', { name: 'Keep playing' }).first().click();
    const line = page.locator('.play-coach-line');
    await coachBtn(page).focus();
    // held down: the first keydown asks, the repeats press nothing
    await page.keyboard.down('Enter');
    for (let k = 0; k < 4; k++) await page.keyboard.down('Enter');
    await page.keyboard.up('Enter');
    await expect(line).toHaveText('Check your numbers? This shows which ones are wrong.');
    await expect(page.locator('.board-cell.is-wrong')).toHaveCount(0);
    // no check was charged as help (a check is tier 0)
    const tiers = async () =>
      Object.values((await stored(page)).play.games).flatMap(
        (x) => (x as { data?: { hints?: { tier: number }[] } }).data?.hints?.map((h) => h.tier) ?? [],
      );
    expect(await tiers()).not.toContain(0);
    // a second, separate press is a decision: it checks
    await expect(coachBtn(page)).toHaveText('Yes, check');
    await page.keyboard.press('Enter');
    await expect(line).toHaveText(/isn’t right \(red\)/);
    await expect(page.locator('.board-cell.is-wrong')).toHaveCount(1);
    await expect.poll(tiers).toContain(0);
  });

  // D34: mid-roll, the leaving digit slid up out of the timer and showed above it: each slot clips its digits
  test('the timer: a rolling digit stays inside its slot (D34)', async ({ page }) => {
    // the roll is full motion: the suite runs with motion reduced, where digits only fade
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await startEasy(page);
    const slot = page.locator('.play-timer .roll-char').last();
    await expect(slot).toBeVisible();
    // catch a tick mid-roll, frozen halfway
    const caught = await page.evaluate(
      () =>
        new Promise<{ clip: string; oldTop: number; slotTop: number } | null>((done) => {
          const t0 = Date.now();
          const look = () => {
            const old = [...document.querySelectorAll<HTMLElement>('.play-timer .roll-old[data-old]')].at(-1);
            const a = old?.getAnimations()[0];
            if (old && a) {
              a.pause();
              a.currentTime = 100;
              const slotEl = old.parentElement as HTMLElement;
              done({
                clip: getComputedStyle(slotEl).clipPath,
                oldTop: old.getBoundingClientRect().top,
                slotTop: slotEl.getBoundingClientRect().top,
              });
            } else if (Date.now() - t0 > 3000) done(null);
            else requestAnimationFrame(look);
          };
          look();
        }),
    );
    expect(caught, 'a tick rolls within 3s').not.toBeNull();
    if (!caught) return;
    // the leaving digit is above its slot here, so only the slot's clip keeps it from showing
    expect(caught.oldTop).toBeLessThan(caught.slotTop);
    expect(caught.clip).toMatch(/^inset\(0px -2px/);
  });

  // D29: the color-blind shape on a wrong square read as a 6px speck: it's 14 to 18px now, inside its square
  test('color-blind shapes: the warning on a wrong square is at least 14px', async ({ page }) => {
    await startEasy(page);
    await patchSave(page, 's.settings.colorBlindShapes = true;');
    await page.getByRole('button', { name: 'Keep playing' }).first().click();
    await expect(board(page)).toHaveClass(/board-shapes/);
    await placeWrong(page);
    const size = await page
      .locator('.board-cell.is-wrong')
      .first()
      .evaluate((cell) => {
        const after = getComputedStyle(cell, '::after');
        const size = /^(?:\w+\([^)]*\)|\S+)/.exec(after.backgroundSize)?.[0] ?? '';
        // the background's width, laid on a probe the size of the square (a % is of the square)
        const probe = document.createElement('i');
        probe.style.cssText = `position:absolute;left:0;top:0;height:1px;width:${size}`;
        cell.append(probe);
        const w = probe.getBoundingClientRect().width;
        probe.remove();
        return { w, cell: cell.getBoundingClientRect().width, img: after.backgroundImage };
      });
    expect(size.img).toContain('linear-gradient');
    expect(size.w).toBeGreaterThanOrEqual(14);
    expect(size.w).toBeLessThanOrEqual(Math.min(18, size.cell / 2));
  });

  test('settings: mistakes hidden, numbers left off, shapes, auto-notes', async ({ page }) => {
    await startEasy(page);
    await placeWrong(page, true);
    await patchSave(
      page,
      's.settings.showMistakes = false; s.settings.numbersLeft = false; s.settings.colorBlindShapes = true; s.settings.autoNotes = true;',
    );
    // a reload opens the puzzle paused, as the live app does
    await page.getByRole('button', { name: 'Keep playing' }).first().click();
    await expect(page.locator('.play-mistakes')).toHaveCount(0);
    await expect(page.locator('.board-cell.is-wrong')).toHaveCount(0);
    await expect(page.locator('.play-keys small')).toHaveCount(0);
    await expect(board(page)).toHaveClass(/board-shapes/);
    // A4 (owner Q4): with mistakes hidden, Hint asks before it checks, and says nothing about the number until Yes
    await coachBtn(page).click();
    await expect(page.locator('.play-coach-line')).toHaveText('Check your numbers? This shows which ones are wrong.');
    await expect(page.locator('.board-cell.is-wrong')).toHaveCount(0);
    await page.getByRole('button', { name: 'Yes, check' }).click();
    await expect(page.locator('.play-coach-line')).toHaveText(/isn’t right \(red\)/);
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
    await expect(page.locator('.ui-toast')).toHaveText(/No pattern rules that note out yet\.|Auto-notes/);
    // design review B4: with no tab pill, a toast never covers the keys, the tools or the coach
    const t = await page.locator('.ui-toast').boundingBox();
    for (const sel of ['.number-pad-key', '.play-tools button', '.play-coach']) {
      for (const k of await page.locator(sel).all()) {
        const r = await k.boundingBox();
        if (!t || !r) continue;
        const apart = t.y + t.height <= r.y || r.y + r.height <= t.y || t.x + t.width <= r.x || r.x + r.width <= t.x;
        expect(apart, `toast covers ${sel}`).toBe(true);
      }
    }
  });

  test('saved and resumed: reload opens paused with the clock kept; back keeps it for Continue', async ({ page }) => {
    await startEasy(page);
    await empties(page).nth(2).click();
    await coachBtn(page).click(); // Hint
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
    const t = (await page.locator('.play-paused .play-timer').textContent()) ?? '';
    expect(t >= '00:02').toBe(true);
    await page.getByRole('button', { name: 'Keep playing' }).first().click();
    await expect(board(page).locator('.is-user')).toHaveCount(1);
    await page.getByRole('button', { name: 'Back to Play' }).click();
    await expect.poll(async () => (await stored(page)).play.games['play:0:0']?.paused).toBe(true);
    const cont = page.getByRole('button', { name: /^Continue your Easy puzzle/ });
    await expect(cont).toBeVisible();
    await expect(cont).toContainText(/about 10% done/);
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
    await page.getByRole('button', { name: 'Back to Play' }).click();
    await page.getByRole('radio', { name: /^Medium/ }).click();
    await page.getByRole('button', { name: 'Start a Medium puzzle' }).click();
    await expect(board(page)).toBeVisible();
    await page.getByRole('button', { name: 'Back to Play' }).click();
    const medium = page.getByRole('button', { name: /^Continue your Medium puzzle/ }),
      easy = page.getByRole('button', { name: /^Continue your Easy puzzle/ });
    await expect(medium).toBeVisible();
    await expect(easy).toBeVisible();
    // the one played last is the pink one; the other a compact row under it (Codex C18)
    await expect(page.locator('.play-continue')).toHaveCount(1);
    await expect(page.locator('.play-continue')).toContainText('Medium');
    await expect(page.locator('.play-continue-row')).toHaveCount(1);
    const row = await page.locator('.play-continue-row').boundingBox();
    expect(row && row.height).toBeLessThan(64);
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
    await expect(page.locator('.play-coach')).toHaveCount(0);
    // no mode, a hint in the log: coached
    await patchSave(
      page,
      "const g = s.play.games['play:0:0']; delete g.mode; g.data.hints = [{ t: 2, tier: 1 }]; s.play.mode = 'free';",
    );
    await page.getByRole('button', { name: 'Keep playing' }).first().click();
    await expect(page.locator('.play-coach')).toBeVisible();
    // no mode, no hints: the mode Play is on
    await patchSave(
      page,
      "const g = s.play.games['play:0:0']; delete g.mode; g.data.hints = []; s.play.mode = 'free';",
    );
    await page.getByRole('button', { name: 'Keep playing' }).first().click();
    await expect(page.locator('.play-coach')).toHaveCount(0);
  });

  test('New asks first; the clock stops while it asks; Yes starts the next puzzle', async ({ page }) => {
    await startEasy(page);
    await page.getByRole('button', { name: 'New puzzle', exact: true }).click();
    const dlg = page.getByRole('dialog', { name: 'Start a new puzzle?' });
    await expect(dlg).toContainText('You just started your Easy puzzle. Starting a new one ends it.');
    const t = await page.locator('.play-timer').textContent();
    await page.waitForTimeout(1500);
    expect(await page.locator('.play-timer').textContent()).toBe(t);
    await dlg.getByRole('button', { name: 'Keep playing' }).click();
    await expect(dlg).toBeHidden();
    await page.getByRole('button', { name: 'New puzzle', exact: true }).click();
    await dlg.getByRole('button', { name: 'Yes, new puzzle' }).click();
    await expect(page.locator('#app-live')).toHaveText('New Easy puzzle. Good luck!');
    await expect(page.locator('.ui-toast')).toHaveCount(0);
    await expect.poll(async () => Object.keys((await stored(page)).play.games)).toEqual(['play:0:1']);
    expect((await stored(page)).play.cur[0]).toBe(1);
  });

  test('setup: a level with a puzzle open asks before replacing it', async ({ page }) => {
    await startEasy(page);
    await page.getByRole('button', { name: 'Back to Play' }).click();
    await page.getByRole('button', { name: 'Start an Easy puzzle' }).click();
    const dlg = page.getByRole('dialog', { name: 'Start a new puzzle?' });
    await expect(dlg).toContainText('You just started your Easy puzzle. Starting a new one ends it.');
    await dlg.getByRole('button', { name: 'Keep playing' }).click();
    await expect(board(page)).toBeVisible();
    await page.getByRole('button', { name: 'Back to Play' }).click();
    // Medium has none: it starts at once, and Easy stays open
    await page.getByRole('radio', { name: /Medium/ }).click();
    await page.getByRole('button', { name: 'Start a Medium puzzle' }).click();
    await expect(page.locator('.play-level-chip')).toHaveText('Medium');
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
    const banner = page.locator('.play-other-tab');
    await expect(banner).toContainText('Gridschool is open in another tab.');
    await expect(board(page)).toBeVisible();
    await expect(page.getByRole('button', { name: /^1, \d left$/ })).toBeDisabled();
    const t = await page.locator('.play-timer').textContent();
    await page.waitForTimeout(1500);
    expect(await page.locator('.play-timer').textContent()).toBe(t);
    // Paused says it too
    await page.getByRole('button', { name: 'Pause' }).click();
    await expect(banner).toContainText('Gridschool is open in another tab.');
    await page.getByRole('button', { name: 'Keep playing' }).last().click();
    await banner.getByRole('button', { name: 'Use this tab' }).click();
    await expect(banner).toHaveCount(0);
    await expect(board(page)).toBeVisible();
    await expect(page.getByRole('button', { name: /^1, \d left$/ })).toBeEnabled();
    // and now the other tab is the read-only one, on setup too
    await expect(other.locator('.play-other-tab')).toContainText('Gridschool is open in another tab.');
    await expect(other.getByRole('button', { name: /^Continue your Easy puzzle/ })).toBeVisible();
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
    await expect(page.getByText('Nothing you do here is kept.')).toBeVisible();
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
    await expect(page.getByText('Nothing you do here is kept.')).toBeHidden();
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
    await page.getByRole('button', { name: /^Continue your .* puzzle/ }).click();
    await expect(board(page)).toBeVisible();
    await expect(board(page).locator('[data-i="' + String(cell) + '"]')).toContainText('1');
  });
});

test('Play setup (design review P12): "in Settings." has no gap before the period', async ({ page }) => {
  await openSetup(page);
  const link = page.locator('.play-setup-note .ui-link', { hasText: 'Settings' });
  await expect(link).toHaveCSS('padding-right', '0px');
});

test('Paused: the covered board is nine plain green squares, with no numbers on them', async ({ page }) => {
  await startEasy(page);
  await page.getByRole('button', { name: 'Pause' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Paused' })).toBeVisible();
  await expect(page.locator('.play-cover i')).toHaveCount(9);
  await expect(page.locator('.play-cover')).toHaveText('');
  await expect(page.locator('.board')).toHaveCount(0);
});

test('Play on a laptop (re-check N14): the keys are three across with Erase as a full row; the board stays 40px off the window bottom', async ({
  page,
}) => {
  test.skip(size(page).width < 900, 'a laptop layout');
  await startEasy(page);
  for (const h of [800, 720]) {
    await page.setViewportSize({ width: 1280, height: h });
    const keys = await page
      .locator('.play-keys .number-pad-key:not(.number-pad-erase)')
      .evaluateAll((els) => els.map((e) => e.getBoundingClientRect().width));
    const erase = await page.locator('.play-keys .number-pad-erase').boundingBox();
    const pad = await page.locator('.play-keys').boundingBox();
    expect(erase && pad && Math.abs(erase.width - pad.width) < 1, 'Erase spans the pad').toBe(true);
    expect(erase && erase.height >= 44).toBe(true);
    expect(keys.length).toBe(9);
    const b = await board(page).boundingBox();
    expect(b && b.y + b.height, `board bottom at ${String(h)}`).toBeLessThanOrEqual(h - 40);
  }
});

test('short phones: a right number’s Why keeps the keys where they were, all on screen; 320 tools are icons with names, keys 44px (Codex C7, C15)', async ({
  page,
}) => {
  test.skip(!test.info().project.name.endsWith('-phone'), 'sets its own phone sizes');
  await page.setViewportSize({ width: 375, height: 667 });
  await startEasy(page);
  const sq = empties(page).first();
  await sq.click();
  for (let d = 1; d <= 9 && !(await board(page).locator('.board-fx').count()); d++) {
    await page.keyboard.press(String(d));
    if (await page.locator('.board-cell.is-wrong').count()) await page.keyboard.press('Control+z');
  }
  const why = page.getByRole('button', { name: 'Why is this number here?' });
  const keysBottom = () => page.locator('.play-keys').evaluate((el) => Math.round(el.getBoundingClientRect().bottom));
  for (const [width, height] of [
    [375, 667],
    [320, 568],
  ] as const) {
    await page.setViewportSize({ width, height });
    // a given number: no Why, the coach's idle line
    await board(page).locator('.is-given').first().click();
    await expect(why).toHaveCount(0);
    const before = await keysBottom();
    await sq.click();
    await expect(why).toBeVisible();
    expect(Math.abs((await keysBottom()) - before), `keys stay put at ${String(width)}`).toBeLessThanOrEqual(1);
    expect(await keysBottom()).toBeLessThanOrEqual(height);
    if (height < 600) {
      for (const name of ['Undo', 'Redo', 'Notes']) {
        const label = page.locator('.play-tools .ui-tools-btn', { hasText: name }).locator('.ui-tools-label');
        expect((await label.boundingBox())?.width ?? 0).toBeLessThanOrEqual(1);
        await expect(page.locator('.play-tools').getByRole('button', { name: new RegExp('^' + name) })).toHaveCount(1);
      }
      const keyH = await page
        .locator('.play-keys .number-pad-key')
        .evaluateAll((els) => Math.min(...els.map((e) => e.getBoundingClientRect().height)));
      expect(keyH).toBeGreaterThanOrEqual(44);
    }
  }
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
    const key = page.locator('.play-keys .number-pad-key:not(.number-pad-erase, .is-done)').first();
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
