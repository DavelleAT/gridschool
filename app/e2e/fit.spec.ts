/* eslint-disable @typescript-eslint/no-non-null-assertion -- a missing box should fail the test */
// Round R3 (taps, layers and fit): nothing a question needs is off screen or covered, from 320x568 to 1280x800, held
// sideways, light and dark. Check is always in view; the board is whole and holds still (between questions, as a hint
// or the answer sheet comes and goes); every answer can be reached with nothing left under Check. Where it all fits,
// it fits with 40px to spare (CI's Linux fonts set taller).
import { expect, test, type Locator, type Page } from '@playwright/test';
import type { SaveV1 } from '../src/save';
import { S, startPractice, buildDrillTask, savePractice, type DrillKind, type Technique } from '../src/engine';
import { roundOn } from './round-end';

// each test sets its own sizes: once, in one project (the layout is the same in both engines)
test.skip(({ isMobile }) => !isMobile, 'sizes are set in each test: chromium-phone (the one isMobile project) only');

async function open(page: Page, route: string, theme: 'light' | 'dark', mutate?: (s: SaveV1) => void) {
  await page.emulateMedia({ reducedMotion: 'reduce', colorScheme: theme });
  await page.goto('./');
  await page.waitForFunction(() => !!localStorage.getItem('gsnext.save'));
  const s = await page.evaluate(() => JSON.parse(localStorage.getItem('gsnext.save') ?? '{}') as SaveV1);
  s.settings.theme = theme;
  s.app.welcomed = true;
  mutate?.(s);
  s.rev += 1;
  await page.evaluate(
    ([json, th]) => {
      localStorage.setItem('gsnext.save', json);
      localStorage.setItem('gsnext.theme', th);
    },
    [JSON.stringify(s), theme] as const,
  );
  await page.goto('about:blank');
  await page.goto('./#/' + route);
  await page.locator('#screen-title').waitFor({ state: 'attached' });
  await page.evaluate(() => document.fonts.ready);
}

const box = (page: Page, sel: string) =>
  page
    .locator(sel)
    .first()
    .evaluate((el) => {
      const r = el.getBoundingClientRect();
      return { top: r.top, bottom: r.bottom, left: r.left, right: r.right };
    });

const round = (id: string, t: Technique, kind: DrillKind) => (s: SaveV1) => {
  s.learn.lessons[id] = { ...(s.learn.lessons[id] ?? {}), warm: true } as never;
  s.learn.sessions[`drill:${id}:drill`] = roundOn(t, kind);
};

const SIZES = [
  [320, 568],
  [375, 667],
  [402, 874],
  [874, 402],
  [1280, 800],
] as const;
const CASES = [
  ['hiddensingle', S.HIDDEN_SINGLE, 'explain'],
  ['hiddensingle', S.HIDDEN_SINGLE, 'place'],
  ['hiddensingle', S.HIDDEN_SINGLE, 'find'],
  ['elim', S.ELIM, 'cut'],
  ['notes', S.NOTES, 'notes'],
  ['scan', S.SCAN, 'find'],
  ['strong', S.STRONG, 'explain'],
] as const;

/** The parts that must show, at the top of the page and scrolled to its end. */
async function layout(page: Page) {
  return page.evaluate(() => {
    const r = (sel: string) => document.querySelector(sel)?.getBoundingClientRect() ?? null;
    const board = r('.lesson-board-wrap .board')!;
    const head = r('.lesson-head')!;
    const bar = r('.q-bar')!;
    const check = [...document.querySelectorAll<HTMLElement>('.q-bar .ui-btn')].pop()!.getBoundingClientRect();
    const items = [...document.querySelectorAll('.q-choice, .q-keys .number-pad-key, .ui-hint')].map((e) =>
      e.getBoundingClientRect(),
    );
    // each answer or key wholly between the pinned header (or pinned board) and Check takes a tap at its centre
    // (Codex R3 tests: inside the bounds is not enough)
    const wrap = document.querySelector('.lesson-board-wrap')!;
    const clearTop =
      wrap.hasAttribute('data-over') && board.top <= head.bottom + 5
        ? wrap.getBoundingClientRect().bottom
        : head.bottom;
    const covered = [...document.querySelectorAll<HTMLElement>('.q-choice, .q-keys .number-pad-key')]
      .filter((e) => {
        const b = e.getBoundingClientRect();
        return b.top >= clearTop - 0.5 && b.bottom <= Math.min(bar.top, innerHeight) + 0.5 && b.right <= innerWidth;
      })
      .filter((e) => {
        const b = e.getBoundingClientRect();
        const hit = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2);
        return !hit || !e.contains(hit);
      })
      .map((e) => e.textContent.trim().slice(0, 24));
    const sideways = board.right <= bar.left + 1;
    return {
      board,
      head,
      bar,
      check,
      items,
      sideways,
      covered,
      more: document.querySelector('.q-screen')!.hasAttribute('data-more'),
      scroll: document.documentElement.scrollHeight - innerHeight,
      vh: innerHeight,
    };
  });
}

for (const [w, h] of SIZES) {
  for (const theme of ['light', 'dark'] as const) {
    test(`${String(w)}x${String(h)} ${theme}: every Practice question keeps its board whole and Check in view; nothing is left under Check (B6, C18)`, async ({
      page,
    }) => {
      test.setTimeout(90_000);
      await page.setViewportSize({ width: w, height: h });
      for (const [id, t, kind] of CASES) {
        const what = `${id} ${kind}`;
        await open(page, `learn/${id}/practice`, theme, round(id, t, kind));
        await page.locator('.lesson-board-wrap .board').waitFor();
        // the round's rule is in the hint line, not a line of its own above the board (C18)
        await expect(page.locator('.q-rule')).toHaveCount(0);
        for (const to of ['top', 'end'] as const) {
          await page.evaluate((to) => {
            window.scrollTo(0, to === 'top' ? 0 : document.documentElement.scrollHeight);
          }, to);
          const L = await layout(page);
          expect(L.check.bottom, `${what} ${to}: Check in view`).toBeLessThanOrEqual(h + 0.5);
          expect(L.check.top, `${what} ${to}: Check in view`).toBeGreaterThanOrEqual(0);
          expect(L.board.top, `${what} ${to}: board below the header`).toBeGreaterThanOrEqual(
            L.sideways ? -0.5 : L.head.bottom - 1,
          );
          expect(L.board.bottom, `${what} ${to}: whole board in view`).toBeLessThanOrEqual(
            L.sideways ? h + 0.5 : L.bar.top + 1,
          );
          expect(L.covered, `${what} ${to}: answers in the clear that something else takes the tap of`).toEqual([]);
          if (to === 'end')
            for (const it of L.items)
              expect(it.bottom, `${what}: nothing under Check at the end`).toBeLessThanOrEqual(L.bar.top + 1);
          // anything still under Check shows the rule along its top
          if (to === 'top' && L.items.some((it) => it.top >= L.bar.top - 1))
            expect(L.more, `${what}: more below is marked`).toBe(true);
        }
        // where it all fits: no scroll, with room to spare for taller fonts
        if (h >= 800) {
          const L = await layout(page);
          expect(L.scroll, `${what}: no scroll`).toBeLessThanOrEqual(0);
          const full = await page.locator('.q-screen').evaluate((e) => e.clientWidth);
          if (w < 900)
            expect(L.board.right - L.board.left - full * 0.72, `${what}: board can give 40px`).toBeGreaterThanOrEqual(
              40,
            );
        }
      }
    });
  }
}

// C18: the first Scanning question at 320 had 18.8px squares under its rule line
test('320x568: the first Scanning question has a board of at least 72% of the column, not 60% (C18)', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await open(page, 'learn/scan/practice', 'dark', (s) => {
    s.learn.lessons.scan = { ...(s.learn.lessons.scan ?? {}), warm: true } as never;
  });
  await expect(page.getByText(/Practice, 1 of \d+/)).toBeVisible();
  // the goal in the top line, the hint rule beside Hint (Codex R3 #3)
  await expect(page.getByText(/^Practice, 1 of \d+ · Get 5 of \d+ right first time$/)).toBeVisible();
  await expect(page.locator('.ui-hint-words')).toHaveText('Hints don’t count.');
  // whatever the first question is (it is picked at random): a long one scrolls under the pinned board rather than
  // shrinking it to 60% (18.8px squares); 72% is about 21.7px squares at 320
  const col = (await box(page, '.q-screen')).right - (await box(page, '.q-screen')).left;
  await expect
    .poll(async () => (await page.locator('.lesson-board-wrap .board').boundingBox())?.width ?? 0)
    .toBeGreaterThanOrEqual(Math.floor(col * 0.72));
});

async function answer(page: Page, right: boolean) {
  const n = await page.locator('.q-choice').count();
  for (let k = 0; k < n; k++) {
    await page.locator('.q-choice').nth(k).click();
    await page.getByRole('button', { name: 'Check', exact: true }).click();
    const ok = (await page.locator('.ui-panel-right').count()) > 0;
    if (ok === right) return;
    if (ok) throw new Error('no wrong answer before the right one');
    await page.getByRole('button', { name: 'Try again' }).click();
  }
}

for (const [w, h] of [
  [402, 874],
  [375, 667],
  [320, 568],
] as const) {
  test(`${String(w)}x${String(h)}: the board holds still as the wrong-answer sheet opens and closes (D8)`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: w, height: h });
    await open(page, 'learn/hiddensingle/practice', 'light', round('hiddensingle', S.HIDDEN_SINGLE, 'explain'));
    await page.locator('.lesson-board-wrap .board').waitFor();
    const before = await box(page, '.lesson-board-wrap .board');
    // a wrong reason, known from the question itself (not hoped for in the first place), then the sheet
    const wrong = buildDrillTask(S.HIDDEN_SINGLE, 'explain', 'drill', 0, 0).opts!.all.findIndex((a) => !a.right);
    expect(wrong).toBeGreaterThanOrEqual(0);
    await page.locator('.q-choice').nth(wrong).click();
    await page.getByRole('button', { name: 'Check', exact: true }).click();
    const sheet = page.locator('.ui-panel-wrong');
    await expect(sheet).toBeVisible();
    const open1 = await box(page, '.lesson-board-wrap .board');
    expect(open1.right - open1.left, 'same size with the sheet up').toBeCloseTo(before.right - before.left, 0);
    // the sheet's buttons in view, and the sheet never over the board
    await expect(page.getByRole('button', { name: 'Try again' })).toBeInViewport({ ratio: 1 });
    expect((await box(page, '.ui-panel')).top).toBeGreaterThanOrEqual(open1.bottom - 1);
    await page.getByRole('button', { name: 'Try again' }).click();
    const after = await box(page, '.lesson-board-wrap .board');
    expect(after.right - after.left, 'same size after').toBeCloseTo(before.right - before.left, 0);
  });
}

test('402x874: a right answer scrolls nothing; "Practice, 1 of 6" stays in view (D11)', async ({ page }) => {
  await page.setViewportSize({ width: 402, height: 874 });
  await open(page, 'learn/hiddensingle/practice', 'light', round('hiddensingle', S.HIDDEN_SINGLE, 'explain'));
  await page.locator('.lesson-board-wrap .board').waitFor();
  const before = await box(page, '.lesson-board-wrap .board');
  await answer(page, true);
  await expect(page.locator('.ui-panel-right')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Next', exact: true })).toBeInViewport({ ratio: 1 });
  expect(await page.evaluate(() => window.scrollY)).toBe(0);
  await expect(page.getByText(/^Practice, 1 of \d+/)).toBeInViewport({ ratio: 1 });
  const after = await box(page, '.lesson-board-wrap .board');
  expect(after).toEqual(before);
});

test('402x874: the board starts in the same place on every question (D8)', async ({ page }) => {
  await page.setViewportSize({ width: 402, height: 874 });
  await open(page, 'learn/hiddensingle/practice', 'light', round('hiddensingle', S.HIDDEN_SINGLE, 'explain'));
  const boards: { top: number; size: number }[] = [];
  for (let q = 0; q < 3; q++) {
    await page.locator('.lesson-board-wrap .board').waitFor();
    const b = await box(page, '.lesson-board-wrap .board');
    boards.push({ top: Math.round(b.top), size: Math.round(b.right - b.left) });
    // answer it any way (the answer button after the hints), then on
    for (let k = 0; k < 6 && !(await page.locator('.ui-panel').count()); k++)
      await page.locator('.ui-hint button').click();
    await page.getByRole('button', { name: 'Next', exact: true }).click();
  }
  // it starts in the same place every time (a question of reasons, with four answers under it, may take a smaller
  // board than one with keys; that is measured as the question opens, not a jump while it's up)
  expect(boards.map((b) => b.top)).toEqual(boards.map(() => boards[0]!.top));
});

// B8: Spot practice at 320: Check with no squares picked said so on a new line over the bar, which pushed Skip and
// Check off the bottom and shrank the board. The note takes the instruction's place now, before and after the how line
// has gone (three boards in), and the board, Skip and Check stay where they were.
for (const how of [0, 3])
  test(`320x568: Spot's "first" note moves nothing, ${how ? 'once the how line has gone' : 'in the how line'} (B8)`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 320, height: 568 });
    await open(page, 'learn/xwing/spot', 'light', (s) => {
      (s.learn.how as { spot: number }).spot = how;
    });
    await page.locator('.lesson-board-wrap .board').waitFor();
    const where = async () => ({
      board: await box(page, '.lesson-board-wrap .board'),
      skip: await box(page, '.q-bar-skip'),
      check: await box(page, '.q-bar .ui-btn:last-child'),
    });
    const before = await where();
    expect(before.check.bottom, 'Check in view').toBeLessThanOrEqual(568);
    await page.getByRole('button', { name: 'Check', exact: true }).click();
    await expect(page.locator('.q-issue')).toHaveText('Tap its four squares first.');
    await expect(page.locator('.q-issue')).toBeInViewport({ ratio: 1 });
    await expect(page.locator('#app-live')).toHaveText('Tap its four squares first.');
    expect(await where()).toEqual(before);
    // the first tap takes the note away and the instruction is back
    await page.locator('.lesson-board-wrap .board-cell:not(.is-given)').first().click();
    await expect(page.locator('.q-issue')).toHaveCount(0);
  });

// ---------------------------------------------------------------- the intro

async function openIntro(page: Page, step: number, theme: 'light' | 'dark', kept?: unknown) {
  await page.emulateMedia({ reducedMotion: 'reduce', colorScheme: theme });
  await page.goto('./');
  await page.evaluate(
    ([step, kept, theme]) => {
      localStorage.setItem('gsnext.theme', theme);
      if (kept !== undefined) sessionStorage.setItem('gs.intro.' + String(step), JSON.stringify(kept));
    },
    [step, kept, theme] as const,
  );
  await page.goto('about:blank');
  await page.goto('./#/intro/' + String(step));
  await page.locator('#screen-title').waitFor({ state: 'attached' });
  await page.evaluate(() => document.fonts.ready);
}
const keysBottom = (page: Page) =>
  page.evaluate(() =>
    Math.max(...[...document.querySelectorAll('.number-pad-key')].map((k) => k.getBoundingClientRect().bottom)),
  );
const scrolls = (page: Page) => page.evaluate(() => document.documentElement.scrollHeight - innerHeight);

// B7: "Your first sudoku": at 320 the key the first gap needs was cut in half; on a laptop the keys were below the fold
for (const [w, h] of SIZES)
  for (const theme of ['light', 'dark'] as const)
    test(`${String(w)}x${String(h)} ${theme}: intro 6 has both rows of keys on screen (B7)`, async ({ page }) => {
      await page.setViewportSize({ width: w, height: h });
      await openIntro(page, 6, theme);
      await expect(page.locator('.number-pad-key')).toHaveCount(10);
      expect(await scrolls(page), 'no scroll').toBeLessThanOrEqual(0);
      expect(await keysBottom(page), 'every key in view').toBeLessThanOrEqual(h);
      if (w === 320) {
        // the pad is pinned to the bottom; the line of words has its room above it
        const b = await box(page, '.board');
        const tool = await box(page, '.ui-tools-btn');
        expect(tool.top - b.bottom, 'room for words above the pad').toBeGreaterThanOrEqual(40);
      }
      if (w >= 900) {
        // a laptop: the keys beside the board, with room under them
        const b = await box(page, '.stage .board');
        const k = await box(page, '.number-pad-key');
        expect(k.left, 'keys beside the board').toBeGreaterThanOrEqual(b.right);
        expect(await keysBottom(page)).toBeLessThanOrEqual(h - 24);
      }
    });

// B17: intro 5 at 320 had 40px keys, and when done its dead keypad cut Next; it fits at every step now, with room
for (const [w, h] of [
  [320, 568],
  [375, 667],
] as const)
  test(`${String(w)}x${String(h)}: intro 5 keeps 44px keys on screen at every step; done, Next takes their place (B17)`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: w, height: h });
    await openIntro(page, 5, 'light');
    const fits = async (what: string) => {
      expect(await scrolls(page), `${what}: no scroll`).toBeLessThanOrEqual(0);
      expect(await keysBottom(page), `${what}: keys with room to spare`).toBeLessThanOrEqual(h - 40);
      const k = await box(page, '.number-pad-key');
      expect(k.bottom - k.top, `${what}: 44px keys`).toBeGreaterThanOrEqual(44);
    };
    await fits('step 1');
    await page.getByRole('button', { name: /^Notes/ }).click();
    await fits('step 2');
    const two = (await page.locator('.intro-step').textContent()) ?? '';
    for (const d of /could be (\d) or (\d)/.exec(two)!.slice(1))
      await page
        .locator('.number-pad-key')
        .nth(Number(d) - 1)
        .click();
    await fits('step 3');
    await page.getByRole('button', { name: /^Notes/ }).click();
    // steps 4 and 5 select their marked square themselves: one press each (C15)
    for (const k of [4, 5]) {
      await fits(`step ${String(k)}`);
      const line = (await page.locator('.intro-step').textContent()) ?? '';
      await page
        .locator('.number-pad-key')
        .nth(Number(/place the (\d)/.exec(line)![1]) - 1)
        .click();
    }
    // done: the tools and keys go, Next is in view and takes the focus the last key had
    await expect(page.locator('.number-pad-key')).toHaveCount(0);
    const next = page.getByRole('button', { name: 'Next: your first sudoku' });
    await expect(next).toBeInViewport({ ratio: 1 });
    await expect(next).toBeFocused();
  });

// B17: revisiting intro 3 once it's done showed "Which number is missing?" under a full box, and Next off the screen
test('320x568: intro 3, done and opened again, shows Next in place of the question and keys (B17)', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await openIntro(page, 3, 'light', { part: 2, solved: true });
  await expect(page.getByText('Which number is missing?')).toHaveCount(0);
  await expect(page.getByRole('group', { name: 'Number keys' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Next: a square follows all three' })).toBeInViewport({ ratio: 1 });
  expect(await scrolls(page)).toBeLessThanOrEqual(0);
});

// B18: on a laptop, typed numbers did nothing once a toolbar button (Notes) had focus; Play takes them
test('1280x800: in the intro, numbers typed after clicking Notes go to the selected square (B18)', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await openIntro(page, 6, 'light');
  // the first gap, row 2 column 1 (it takes a 6)
  await page.locator('.board [data-i="9"]').click();
  await page.getByRole('button', { name: /^Notes/ }).click();
  await expect(page.getByRole('button', { name: /^Notes/ })).toBeFocused();
  await page.keyboard.press('6');
  await expect(page.locator('.board [data-i="9"] .board-notes')).toContainText('6');
  // Notes off again, then a typed 6 places it
  await page.getByRole('button', { name: /^Notes/ }).click();
  await page.keyboard.press('6');
  await expect(page.locator('.board [data-i="9"] .board-digit')).toHaveText('6');
  // and in intro 5: Notes on, a typed number is a note in the marked square
  await openIntro(page, 5, 'light');
  await page.getByRole('button', { name: /^Notes/ }).click();
  const two = (await page.locator('.intro-step').textContent()) ?? '';
  const d = /could be (\d) or/.exec(two)![1]!;
  await page.keyboard.press(d);
  await expect(page.locator('.board-cell.is-sel .board-notes')).toContainText(d);
});

// ---------------------------------------------------------------- sideways: Mastered and Welcome

const SIDEWAYS = [
  [874, 402],
  [844, 390],
  [667, 375],
  [568, 320],
] as const;

/** In view is not enough: nothing may sit over it (Codex R3 tests). */
const takesItsTap = (el: Locator) =>
  el.evaluate((e) => {
    const r = e.getBoundingClientRect();
    const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    return !!hit && e.contains(hit);
  });

// B12: Mastered held sideways was the phone's column, its buttons below the fold; now Watch's split, all on screen.
// 874x402 and 844x390 keep 40px to spare (CI's fonts set taller); 667x375 and 568x320 fit with less, so there the
// test asks only that everything can be reached. The same for Welcome (B19)
for (const [w, h] of SIDEWAYS)
  for (const theme of ['light', 'dark'] as const)
    test(`${String(w)}x${String(h)} ${theme}: Mastered sideways has the replay on the left and both buttons on screen (B12)`, async ({
      page,
    }) => {
      await page.setViewportSize({ width: w, height: h });
      await open(page, 'learn/scan/mastered', theme, (s) => {
        Object.assign(s.learn.lessons.scan ?? {}, { mastered: true, passed: true, applyDone: ['x'] });
      });
      await expect(page.locator('.mst-replay .rp')).toBeVisible();
      const board = await box(page, '.mst-replay');
      const title = await box(page, '.mst-hx');
      expect(title.left, 'the title beside the replay').toBeGreaterThanOrEqual(board.right);
      expect(board.bottom, 'the whole replay in view').toBeLessThanOrEqual(h);
      expect(board.top).toBeGreaterThanOrEqual(0);
      if (h >= 390) {
        expect(
          await page.locator('.mst').evaluate((e) => e.scrollHeight - e.clientHeight),
          'no scroll',
        ).toBeLessThanOrEqual(0);
        // the room between the shelf and the buttons is what's to spare
        const spare = (await box(page, '.mst-act')).top - (await box(page, '.mst-shelf-wrap')).bottom;
        expect(spare, '40px to spare').toBeGreaterThanOrEqual(40);
      } else
        await page.locator('.mst').evaluate((e) => {
          e.scrollTo(0, e.scrollHeight);
        });
      for (const name of [/^Next skill: /, /^Back to Today$/]) {
        const link = page.getByRole('link', { name });
        await expect(link).toBeInViewport({ ratio: 1 });
        expect(await takesItsTap(link), `${String(name)}: its centre takes the tap`).toBe(true);
      }
    });

// B19: Welcome held sideways was the phone's column: a squeezed board, and its choices below the fold
for (const [w, h] of SIDEWAYS)
  for (const theme of ['light', 'dark'] as const)
    test(`${String(w)}x${String(h)} ${theme}: Welcome sideways has the board on the left and all three choices on screen (B19)`, async ({
      page,
    }) => {
      await page.setViewportSize({ width: w, height: h });
      await page.emulateMedia({ reducedMotion: 'reduce', colorScheme: theme });
      await page.goto('./');
      await page.evaluate((th) => {
        localStorage.clear();
        localStorage.setItem('gsnext.theme', th);
      }, theme);
      await page.goto('about:blank');
      await page.goto('./#/welcome');
      await page.locator('.welcome-acts').waitFor();
      await page.evaluate(() => document.fonts.ready);
      const board = await box(page, '.welcome-board');
      const title = await box(page, '.welcome-title');
      expect(title.left, 'the words beside the board').toBeGreaterThanOrEqual(board.right);
      expect(Math.abs(board.right - board.left - (board.bottom - board.top)), 'a square board').toBeLessThanOrEqual(12);
      expect(board.bottom).toBeLessThanOrEqual(h);
      if (h >= 390) {
        expect(await scrolls(page), 'no scroll').toBeLessThanOrEqual(0);
        // the room between the title and the words under it is what's to spare
        const spare = (await box(page, '.welcome-sub')).top - (await box(page, '.welcome-title')).bottom;
        expect(spare, '40px to spare').toBeGreaterThanOrEqual(40);
      } else
        await page.evaluate(() => {
          window.scrollTo(0, document.documentElement.scrollHeight);
        });
      for (const [role, name] of [
        ['button', 'Start with the basics'],
        ['link', 'I know sudoku'],
      ] as const) {
        const btn = page.getByRole(role, { name });
        await expect(btn).toBeInViewport({ ratio: 1 });
        expect(await takesItsTap(btn), `${name}: its centre takes the tap`).toBe(true);
      }
      await expect(page.getByRole('link', { name: 'Restore your progress from a backup code' })).toBeInViewport({
        ratio: 1,
      });
    });

// ---------------------------------------------------------------- the tab bar (B11)

const learned = (s: SaveV1) => {
  for (const id of ['scan', 'corner', 'nakedsingle', 'hiddensingle'])
    Object.assign(s.learn.lessons[id] ?? {}, {
      mastered: true,
      passed: true,
      learned: true,
      drilled: true,
      seen: true,
    });
  s.app.intro = 'done';
};
const barTop = (page: Page) => page.locator('nav.tabbar').evaluate((e) => e.getBoundingClientRect().top);

// The tab bar floats at every size, as in the approved design; the end of the page still clears it
for (const theme of ['light', 'dark'] as const)
  test(`375x667 ${theme}: the tab bar floats, and the last row of Today's list scrolls clear of it`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 375, height: 667 });
    await open(page, 'today', theme, learned);
    const bar = await box(page, 'nav.tabbar');
    expect(Math.round(bar.bottom)).toBe(667 - 14);
    expect(Math.abs((bar.left + bar.right) / 2 - 375 / 2)).toBeLessThanOrEqual(1);
    await page.evaluate(() => {
      window.scrollTo(0, document.documentElement.scrollHeight);
    });
    const last = await page.locator('.today-three .ui-row').last().boundingBox();
    expect((last?.y ?? 0) + (last?.height ?? 999)).toBeLessThanOrEqual(bar.top);
  });

// Codex R3 #5: with two puzzles going, Play's coach choice sat under the docked bar at 375x667 (both centres hit the
// bar). The level rows are a step shorter on short phones: the choice is above the bar with room to spare
for (const theme of ['light', 'dark'] as const)
  test(`375x667 ${theme}: with two puzzles going, Play's coach choice is whole above the docked bar (Codex R3 #5)`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 375, height: 667 });
    await open(page, 'play', theme, learned);
    for (const level of ['Easy', 'Hard']) {
      await page.goto('./#/play');
      await page.getByRole('radio', { name: new RegExp(`^${level}`) }).click();
      await page.getByRole('button', { name: `Start ${level === 'Easy' ? 'an' : 'a'} ${level} puzzle` }).click();
      await expect(page.getByRole('grid', { name: 'Sudoku board' })).toBeVisible();
    }
    await page.goto('./#/play');
    await expect(page.locator('.play-continue-row')).toHaveCount(1);
    await page.evaluate(() => {
      window.scrollTo(0, 0);
    });
    const top = await barTop(page);
    for (const opt of await page.locator('.play-setup-card .ui-seg-opt').all()) {
      const r = await opt.evaluate((e) => {
        const b = e.getBoundingClientRect();
        const hit = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2);
        return { bottom: b.bottom, mine: !!hit && e.contains(hit) };
      });
      const name = (await opt.textContent()) ?? '';
      expect(r.mine, `${name}: its centre takes the tap`).toBe(true);
      // 40px to spare, for fonts that set taller (Linux CI)
      expect(r.bottom, `${name}: above the bar with room`).toBeLessThanOrEqual(top - 40);
    }
  });

// B11: held sideways, Keep going was under the bar; Next up is beside the list now
for (const theme of ['light', 'dark'] as const)
  test(`874x402 ${theme}: Today sideways has Next up beside the list, Keep going above the tab bar (B11)`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 874, height: 402 });
    await open(page, 'today', theme, learned);
    const go = await box(page, '.today-next-go');
    const list = await box(page, '.today-three');
    expect(list.left, 'the list beside Next up').toBeGreaterThanOrEqual(go.right);
    // with 40px to spare, for fonts that set taller (Linux CI) (Codex R3 tests)
    expect(go.bottom, 'Keep going above the bar').toBeLessThanOrEqual((await barTop(page)) - 40);
    expect((await box(page, '.today-three .ui-row')).bottom, 'the first task too').toBeLessThanOrEqual(
      (await barTop(page)) - 40,
    );
  });

// B11: a row reached with Tab scrolled only just into the window, under the pill
test('402x874: every Today row reached with the keyboard is clear of the tab pill (B11)', async ({ page }) => {
  await page.setViewportSize({ width: 402, height: 874 });
  await open(page, 'today', 'light', learned);
  await expect(page.locator('.today-three .ui-row')).toHaveCount(3);
  // a shorter window, so the last rows start under the pill
  await page.setViewportSize({ width: 402, height: 640 });
  await page.evaluate(() => {
    window.scrollTo(0, 0);
  });
  const top = await barTop(page);
  for (let k = 0; k < 20; k++) {
    await page.keyboard.press('Tab');
    const r = await page.evaluate(() => {
      const el = document.activeElement;
      if (!el?.closest('.today-three')) return null;
      const b = el.getBoundingClientRect();
      return { name: el.textContent.trim().slice(0, 20), bottom: b.bottom };
    });
    if (r) expect(r.bottom, `${r.name}: clear of the pill`).toBeLessThanOrEqual(top);
  }
});

// ---------------------------------------------------------------- zoom (B9)

const sideScroll = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
const inWindow = async (page: Page, sel: string, w: number) => {
  for (const b of await page
    .locator(sel)
    .evaluateAll((els) => els.map((e) => [e.getBoundingClientRect().left, e.getBoundingClientRect().right]))) {
    expect(b[0], `${sel}: inside the left edge`).toBeGreaterThanOrEqual(-0.5);
    expect(b[1], `${sel}: inside the right edge`).toBeLessThanOrEqual(w + 0.5);
  }
};

// B9: 200% zoom on a phone (201px wide) scrolled Today, Learn and Play sideways and ran the tab bar off both edges;
// 200% on a laptop (640x400) put Pause past the edge of the puzzle's side column; the coach wrapped one word a line
for (const [w, h] of [
  [201, 437],
  [640, 400],
] as const)
  for (const theme of ['light', 'dark'] as const)
    test(`${String(w)}x${String(h)} ${theme}: zoomed in, no page scrolls sideways and the puzzle's head is on screen (B9)`, async ({
      page,
    }) => {
      await page.setViewportSize({ width: w, height: h });
      for (const route of ['today', 'learn', 'play']) {
        await open(page, route, theme, (s) => {
          s.app.intro = 'done';
        });
        expect(await sideScroll(page), `${route}: no sideways scroll`).toBeLessThanOrEqual(0);
        await inWindow(page, 'nav.tabbar .tabbar-tab', w);
      }
      // a puzzle: every button of the head in the window
      await page.getByRole('button', { name: /^Start an Easy puzzle/ }).focus();
      await page.keyboard.press('Enter');
      await page.getByRole('grid', { name: 'Sudoku board' }).waitFor();
      expect(await sideScroll(page), 'puzzle: no sideways scroll').toBeLessThanOrEqual(0);
      await inWindow(page, '.ui-stage-top button', w);
      await inWindow(page, '.puzzle-pad button', w);
      await expect(page.getByRole('button', { name: 'Pause' })).toBeInViewport({ ratio: 1 });
      // a hint's words have the column's width, not one word a line
      await page.keyboard.press('h');
      const words = page.locator('.stage-words-text, .stage-voice:not([aria-hidden]) p');
      await expect(words.first()).toBeVisible();
      const line = await words.first().boundingBox();
      expect(line?.width, 'the words are not a sliver').toBeGreaterThanOrEqual(Math.min(150, w / 2));
      await expect(page.getByRole('button', { name: 'Pause' })).toBeInViewport({ ratio: 1 });
    });

// ---------------------------------------------------------------- Codex's R3 review

/** Where an answer can be seen on an upright phone: under the pinned header (and the pinned board, while it is
 *  pinned there), above the pinned bar. */
const windowOf = (page: Page) =>
  page.evaluate(() => {
    const r = (sel: string) => document.querySelector(sel)?.getBoundingClientRect() ?? null;
    const head = r('.lesson-head')!;
    const wrap = r('.lesson-board-wrap')!;
    const bar = r('.q-bar, .q-screen > .ui-panel')!;
    const pinned = !!document.querySelector('.lesson-board-wrap[data-over]') && wrap.top <= head.bottom + 1;
    return { top: pinned ? wrap.bottom : head.bottom, bottom: bar.top, wrap, head, pinned };
  });

const Q_FIXTURES = [
  ['hiddensingle', S.HIDDEN_SINGLE, 'explain'],
  ['hiddensingle', S.HIDDEN_SINGLE, 'place'],
  ['notes', S.NOTES, 'notes'],
] as const;

// #2: the pinned board's band covered only the board's width: answers scrolled past on both sides of it, and a tap
// there (40,240) chose the answer under it. #4: Tab took focus under the pinned Check bar
for (const [w, h] of [
  [320, 568],
  [375, 667],
] as const)
  for (const theme of ['light', 'dark'] as const)
    test(`${String(w)}x${String(h)} ${theme}: nothing shows or takes a tap beside the pinned board; Tab and a tap reach every answer in the clear (Codex R3 #2, #4)`, async ({
      page,
    }) => {
      test.setTimeout(60_000);
      await page.setViewportSize({ width: w, height: h });
      for (const [id, t, kind] of Q_FIXTURES) {
        const what = `${id} ${kind}`;
        await open(page, `learn/${id}/practice`, theme, round(id, t, kind));
        await page.locator('.lesson-board-wrap .board').waitFor();
        expect(await page.locator('.lesson-board-wrap[data-over]').count(), `${what}: the board is pinned`).toBe(1);
        // every point of the pinned band, across the whole window, is the band's own, at every scroll
        const max = await page.evaluate(() => document.documentElement.scrollHeight - innerHeight);
        for (let y = 0; y <= max + 36; y += 36) {
          await page.evaluate((y) => {
            window.scrollTo(0, y);
          }, y);
          const stray = await page.evaluate(() => {
            const head = document.querySelector('.lesson-head')!.getBoundingClientRect();
            const wrap = document.querySelector('.lesson-board-wrap')!;
            const r = wrap.getBoundingClientRect();
            const out: string[] = [];
            for (const py of [Math.max(r.top, head.bottom) + 2, (r.top + r.bottom) / 2, r.bottom - 2])
              for (let x = 1; x < innerWidth; x += 13) {
                const hit = document.elementFromPoint(x, py);
                if (py > head.bottom && (!hit || !wrap.contains(hit)))
                  out.push(`(${String(x)},${py.toFixed(0)}) ${hit?.className.toString() ?? 'nothing'}`);
              }
            return out;
          });
          expect(stray, `${what} at scroll ${String(y)}: points of the band that hit something else`).toEqual([]);
        }
        // Tab from the top through every answer: each lands in the clear, between the board and Check
        await page.evaluate(() => {
          window.scrollTo(0, 0);
        });
        const answers = page.locator('.q-choice, .q-keys .number-pad-key:not(:disabled)');
        const n = await answers.count();
        await answers.first().focus();
        const seen = new Set<string>();
        for (let k = 0; k < 40 && seen.size < n; k++) {
          if (k) await page.keyboard.press('Tab');
          const f = await page.evaluate(() => {
            const el = document.activeElement as HTMLElement | null;
            if (!el?.matches('.q-choice, .q-keys .number-pad-key:not(:disabled)')) return null;
            const b = el.getBoundingClientRect();
            const hit = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2);
            const all = [...document.querySelectorAll('.q-choice, .q-keys .number-pad-key:not(:disabled)')];
            return { i: all.indexOf(el), top: b.top, bottom: b.bottom, mine: !!hit && el.contains(hit) };
          });
          if (!f) continue;
          seen.add(String(f.i));
          const win = await windowOf(page);
          expect(f.top, `${what}: answer ${String(f.i)} focused, clear of the board`).toBeGreaterThanOrEqual(
            win.top - 0.5,
          );
          expect(f.bottom, `${what}: answer ${String(f.i)} focused, clear of Check`).toBeLessThanOrEqual(
            win.bottom + 0.5,
          );
          expect(f.mine, `${what}: answer ${String(f.i)} focused, its centre takes the tap`).toBe(true);
        }
        expect(seen.size, `${what}: Tab reached every answer`).toBe(n);
        // a reason chosen with Space, and each by a tap (keys are left alone: a tap there writes in the square)
        if (kind === 'explain') {
          await page.keyboard.press('Space');
          await expect(page.locator('.q-choice[aria-checked="true"]')).toHaveCount(1);
          for (let k = 0; k < n; k++) {
            await answers.nth(k).tap();
            await expect(answers.nth(k), `${what}: answer ${String(k)} tapped`).toHaveAttribute('aria-checked', 'true');
          }
        }
      }
    });

// #3: Check on an untouched question said "Pick an answer first" under the pinned bar, so it seemed to do nothing; and
// the round's rule, in that same line, started out of sight. The note is seen now, wherever it goes, and question 1
// says the goal in its top line
for (const [w, h] of SIZES.slice(0, 4))
  for (const theme of ['light', 'dark'] as const)
    test(`${String(w)}x${String(h)} ${theme}: Check on an untouched question shows its note in the clear; question 1 says the goal at the start (Codex R3 #3)`, async ({
      page,
    }) => {
      await page.setViewportSize({ width: w, height: h });
      for (const [id, t, kind] of Q_FIXTURES) {
        const what = `${id} ${kind}`;
        await open(page, `learn/${id}/practice`, theme, round(id, t, kind));
        await page.locator('.lesson-board-wrap .board').waitFor();
        // the goal, on one line at the top, in view before anything is done
        const top = page.locator('.q-ask .lesson-micro');
        await expect(top).toHaveText(/^Practice, 1 of 6 · Get 5 of 6 right first time$/);
        await expect(top, `${what}: the goal in view at the start`).toBeInViewport({ ratio: 1 });
        const lines = await top.evaluate(
          (e) => e.getBoundingClientRect().height / parseFloat(getComputedStyle(e).lineHeight),
        );
        expect(lines, `${what}: the top line is one line`).toBeLessThan(1.5);
        await expect(page.locator('.ui-hint-words')).toHaveText('Hints don’t count.');
        const size = async () => {
          const b = await box(page, '.lesson-board-wrap .board');
          return Math.round(b.right - b.left);
        };
        const before = await size();
        await page.getByRole('button', { name: 'Check', exact: true }).click();
        const note = page.locator('.q-issue');
        await expect(note).toHaveText(kind === 'explain' ? 'Pick an answer first.' : /first\.$/);
        // in the clear: between the pinned header/board and the pinned bar, and its centre is its own
        await expect
          .poll(async () => {
            const n = await box(page, '.q-issue');
            const win = await windowOf(page);
            const sideways = win.wrap.right <= (await box(page, '.q-bar')).left + 1;
            return (
              n.top >= (sideways ? win.head.bottom : win.top) - 0.5 &&
              n.bottom <= (sideways ? h : win.bottom) + 0.5 &&
              (await note.evaluate((e) => {
                const b = e.getBoundingClientRect();
                const hit = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2);
                return !!hit && (e.contains(hit) || hit.contains(e));
              }))
            );
          }, `${what}: the note in the clear`)
          .toBe(true);
        expect(await size(), `${what}: the board keeps its size`).toBe(before);
        // Hint is still in reach beside it
        if (kind === 'explain')
          await expect(page.locator('.ui-hint .ui-btn'), `${what}: Hint in view`).toBeInViewport({ ratio: 1 });
      }
    });

// #6: a board that scrolls keeps 72% of the window's width (re-check N6, owner OK), and every board 72% of the column;
// each of the Scanning round's six questions, dealt as Practice deals them (not one picked at random)
for (const [w, h] of [
  [320, 568],
  [375, 667],
] as const)
  test(`${String(w)}x${String(h)}: every board keeps 72% of the column, and a pinned one 72% of the window (Codex R3 #6)`, async ({
    page,
  }) => {
    test.setTimeout(60_000);
    await page.setViewportSize({ width: w, height: h });
    const plan = startPractice(S.SCAN, 1000).round.plan;
    const fixtures = [
      ...plan.map(([pt, kind], qi) => ['scan', pt, kind, qi] as const),
      ...Q_FIXTURES.map(([id, t, kind]) => [id, t, kind, 0] as const),
    ];
    for (const [id, t, kind, qi] of fixtures) {
      await open(page, `learn/${id}/practice`, 'light', (s) => {
        s.learn.lessons[id] = { ...(s.learn.lessons[id] ?? {}), warm: true } as never;
        // the round's own question qi, dealt as its first (so it carries the goal line too)
        s.learn.sessions[`drill:${id}:drill`] =
          id === 'scan'
            ? savePractice({ ...startPractice(S.SCAN, 1000).round, task: buildDrillTask(t, kind, 'drill', qi, 0) })
            : roundOn(t, kind, qi);
      });
      await page.locator('.lesson-board-wrap .board').waitFor();
      const b = await box(page, '.lesson-board-wrap .board');
      const col = await page.locator('.q-screen').evaluate((e) => e.clientWidth);
      const pinned = await page.locator('.lesson-board-wrap[data-over]').count();
      const floor = pinned ? Math.min(col, w * 0.72) : col * 0.72;
      expect(
        b.right - b.left,
        `${id} ${kind} ${String(qi)}${pinned ? ' (pinned)' : ''}: board size`,
      ).toBeGreaterThanOrEqual(Math.floor(floor));
    }
  });

// D33: the lesson board sat right on the tabs' rule. The header band keeps a few px under it (padding, so what scrolls
// under the band stays hidden); Use it has its own row there instead (R6 Codex #7: no test measured the gap)
for (const [w, h] of [
  [320, 568],
  [375, 667],
  [402, 874],
] as const)
  test(`${String(w)}x${String(h)}: a lesson's Watch board sits a few px below the tabs, not on them; Use it's board is below them too (D33)`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: w, height: h });
    await open(page, 'learn/hiddensingle/watch', 'light'); // one still in the old player
    await page.locator('.lesson-stages').waitFor();
    const tabs = await box(page, '.lesson-stages');
    const board = await box(page, '.board');
    expect(board.top - tabs.bottom, 'Watch: the gap under the tabs').toBeGreaterThanOrEqual(4);
    expect(board.top - tabs.bottom, 'Watch: a gap, not a band').toBeLessThanOrEqual(12);
    await open(page, 'learn/scan/useit', 'light', (s) => {
      s.learn.lessons.scan = { ...(s.learn.lessons.scan ?? {}), learned: true, seen: true } as never;
    });
    await page.locator('.lesson-useit .lesson-stages').waitFor();
    const tabsU = await box(page, '.lesson-stages');
    const boardU = await box(page, '.board');
    expect(boardU.top, 'Use it: the board is below the tabs').toBeGreaterThanOrEqual(tabsU.bottom);
  });
