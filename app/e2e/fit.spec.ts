/* eslint-disable @typescript-eslint/no-non-null-assertion -- a missing box should fail the test */
// Round R3 (taps, layers and fit): nothing a question needs is off screen or covered, from 320x568 to 1280x800, held
// sideways, light and dark. Check is always in view; the board is whole and holds still (between questions, as a hint
// or the answer sheet comes and goes); every answer can be reached with nothing left under Check. Where it all fits,
// it fits with 40px to spare (CI's Linux fonts set taller).
import { expect, test, type Locator, type Page } from '@playwright/test';
import type { SaveV1 } from '../src/save';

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

const SIZES = [
  [320, 568],
  [375, 667],
  [402, 874],
  [874, 402],
  [1280, 800],
] as const;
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
    const last = await page.locator('.today-list .ui-item').last().boundingBox();
    expect((last?.y ?? 0) + (last?.height ?? 999)).toBeLessThanOrEqual(bar.top);
  });

// Codex R3 #5: with two puzzles going, the page is longer than a short phone: the levels, the coach choice and Start all
// scroll clear of the bar, and take their taps there
for (const theme of ['light', 'dark'] as const)
  test(`375x667 ${theme}: with two puzzles going, Keep playing is above the bar and the rest scrolls clear of it (Codex R3 #5)`, async ({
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
    await expect(page.locator('.play-others .ui-item')).toHaveCount(1);
    const top = await barTop(page);
    expect((await box(page, '.play-resume .ui-btn')).bottom).toBeLessThanOrEqual(top);
    await page.evaluate(() => {
      window.scrollTo(0, document.documentElement.scrollHeight);
    });
    for (const opt of await page.locator('.play-foot button').all()) {
      const r = await opt.evaluate((e) => {
        const b = e.getBoundingClientRect();
        const hit = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2);
        return { bottom: b.bottom, mine: !!hit && e.contains(hit) };
      });
      const name = (await opt.textContent()) ?? '';
      expect(r.mine, `${name}: its center takes the tap`).toBe(true);
      expect(r.bottom, `${name}: above the bar`).toBeLessThanOrEqual(top);
    }
  });

// B11: held sideways, the button was under the bar; the days are on the left now, what's next beside them
for (const theme of ['light', 'dark'] as const)
  test(`874x402 ${theme}: Today sideways has the days whole on the left, and the button above the tab bar (B11)`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 874, height: 402 });
    await open(page, 'today', theme, learned);
    const go = await box(page, '.today-go');
    const days = await box(page, '.today-row');
    expect(go.left, 'the button beside the days').toBeGreaterThanOrEqual(days.right);
    expect(days.bottom, 'the days whole on screen').toBeLessThanOrEqual(402);
    // with 40px to spare, for fonts that set taller (Linux CI) (Codex R3 tests)
    expect(go.bottom, 'the button above the bar').toBeLessThanOrEqual((await barTop(page)) - 40);
    // a long list scrolls beside the days, which stay
    await page.evaluate(() => {
      window.scrollTo(0, document.documentElement.scrollHeight);
    });
    expect((await box(page, '.today-row')).bottom).toBeLessThanOrEqual(402);
    expect((await box(page, '.today-list')).bottom, 'the list clears the bar').toBeLessThanOrEqual(await barTop(page));
  });

// B11: a row reached with Tab scrolled only just into the window, under the pill
test('402x874: every Today row reached with the keyboard is clear of the tab pill (B11)', async ({ page }) => {
  await page.setViewportSize({ width: 402, height: 874 });
  await open(page, 'today', 'light', learned);
  await expect(page.locator('.today-list .ui-item')).toHaveCount(3);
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
      if (!el?.closest('.today-list')) return null;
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
