// More ways to get a puzzle: typed in, sent by link, and the day's. What's typed is kept, a link saves nothing until
// Play this puzzle, and none of them ends a puzzle that's open.
import { expect, test, type Page } from '@playwright/test';
import { dayPuzzle, playPuzzle, puzzleCode, readBoard, solutions } from '../src/engine';
import { extraName, startExtra } from '../src/save/extraPuzzles';
import { freshSave } from '../src/save/model';
import type { SaveV1 } from '../src/save/types';
import { contrastAA, noSideScroll, targets44 } from './play-checks';

test.use({ actionTimeout: 5_000 });
test.skip(({ isMobile }) => !isMobile, 'sizes are set in each test: chromium-phone (the one isMobile project) only');

const DAY = '2026-12-09';
async function open(page: Page, hash: string, change?: (s: SaveV1) => SaveV1, theme: 'light' | 'dark' = 'light') {
  let s = freshSave();
  s.app.welcomed = true;
  s.app.intro = 'done';
  s.settings.theme = theme;
  s = change?.(s) ?? s;
  await page.emulateMedia({ colorScheme: theme, reducedMotion: 'reduce' });
  await page.addInitScript((v) => {
    localStorage.setItem('gsnext.save', localStorage.getItem('gsnext.save') ?? v);
  }, JSON.stringify(s));
  await page.goto('./' + hash);
  await page.evaluate(() => document.fonts.ready);
}
const stored = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem('gsnext.save') ?? '{}') as SaveV1);
const board = (page: Page) => page.getByRole('grid', { name: 'Sudoku board' });
const digits = (page: Page) => page.locator('.own .board-digit');
const type = async (page: Page, b: readonly number[]) => {
  for (const n of b) await page.keyboard.press(String(n));
};
const easy = async (n: number) => (await playPuzzle(0, n)).given;
const added = (given: readonly number[], kind: 'own' | 'sent' | 'day', now: number, day: string | null = null) =>
  startExtra({ name: extraName(puzzleCode(given.join('')), day), kind, mode: 'coach', now, today: DAY, end: null });

test('typed in: the square moves on, Empty and Undo work, a clash shows, and leaving halfway keeps it', async ({
  page,
}) => {
  await open(page, '#/play');
  await page.getByRole('link', { name: 'Type in a puzzle' }).click();
  const pad = (name: string) => page.getByRole('button', { name, exact: true });
  await expect(pad('Undo')).toBeDisabled();
  await pad('5').click();
  await pad('Empty').click();
  await pad('5').click();
  await expect(page.locator('.stage-voice')).toHaveText('The 5 in its row already sees this square.');
  await pad('Undo').click();
  await expect(page.locator('.stage-voice')).toHaveText('');
  await pad('7').click();
  await expect(page.locator('.own [data-i="3"]')).toHaveAttribute('aria-selected', 'true');
  await page.getByRole('link', { name: 'Close' }).click();
  await page.getByRole('link', { name: 'Type in a puzzle' }).click();
  await expect(digits(page)).toHaveText(['5', '7']);
  await page.reload();
  await expect(digits(page)).toHaveText(['5', '7']);
  // Undo still goes back past the close
  await pad('Undo').click();
  await expect(digits(page)).toHaveText(['5']);
  await page.getByRole('button', { name: 'Start over' }).click();
  await page.getByRole('button', { name: 'Yes, start over' }).click();
  await expect(digits(page)).toHaveCount(0);
});

test('typed in whole: what’s wrong is said, and a right one is played without ending the one open', async ({
  page,
}) => {
  await open(page, '#/play');
  await page.locator('.play-go').click();
  await page.getByRole('button', { name: 'Leave puzzle' }).click();
  await page.getByRole('link', { name: 'Type in a puzzle' }).click();
  // keys pressed before the board is there are lost, and the numbers after them land in the wrong squares
  await expect(page.locator('.own')).toBeVisible();
  const given = await easy(5);
  const at = given.findIndex(
    (n, i) =>
      n > 0 &&
      solutions(
        given.map((x, k) => (k === i ? 0 : x)),
        2,
      ).length === 2,
  );
  await type(
    page,
    given.map((n, i) => (i === at ? 0 : n)),
  );
  await expect(page.locator('.stage-voice')).toHaveText(
    'More than one answer. If you missed a number, it goes in a pink square.',
  );
  await page.locator(`.own [data-i="${String(at)}"]`).click();
  await page.keyboard.press(String(given[at]));
  await expect(page.getByRole('heading', { name: 'This is an Easy puzzle' })).toBeVisible();
  await page.getByRole('button', { name: 'Play this puzzle' }).click();
  await expect(board(page)).toBeVisible();
  await expect(page).toHaveURL(new RegExp(`#/play/x/${puzzleCode(given.join(''))}$`));
  await page.getByRole('button', { name: 'Leave puzzle' }).click();
  await expect(page.locator('.play-resume h2')).toHaveText(['Your own puzzle', 'Easy']);
  await page.getByRole('link', { name: 'Type in a puzzle' }).click();
  await expect(digits(page)).toHaveCount(0);
});

test('an empty board, a full one and too few numbers all answer at once', async ({ page }) => {
  await open(page, '#/type');
  await expect(page.locator('.own')).toBeVisible();
  await type(page, Array<number>(81).fill(0));
  await expect(page.locator('.stage-voice')).toHaveText('That’s 0 numbers. A sudoku needs at least 17.');
  await page.locator('.own [data-i="0"]').click();
  await page.keyboard.press('1');
  await expect(page.locator('.stage-voice')).toHaveText('That’s 1 number. A sudoku needs at least 17.');
  const full = solutions(await easy(5), 1)[0] ?? [];
  for (const [i, n] of full.entries()) {
    await page.locator(`.own [data-i="${String(i)}"]`).click();
    await page.keyboard.press(String(n));
  }
  await expect(page.locator('.stage-voice')).toHaveText('There are no empty squares to solve.');
});

test('one the coach can’t finish says so before it starts, and its hint still gives a right number', async ({
  page,
}) => {
  // needs more than the skills taught here
  const hard = readBoard('800000000003600000070090200050007000000045700000100030001000068008500010090000400');
  await open(page, '#/from/' + puzzleCode(hard.join('')));
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Someone sent you a puzzle');
  await expect(page.locator('.from-foot')).toContainText('The coach can’t explain all of this puzzle.');
  await page.getByRole('button', { name: 'Play this puzzle' }).click();
  const answer = solutions(hard, 1)[0] ?? [];
  const n = hard.filter(Boolean).length;
  await page.getByRole('button', { name: /^Hint/ }).click();
  await page.getByRole('button', { name: 'Do it' }).click();
  await expect(board(page).locator('.board-digit')).toHaveCount(n + 1);
  const now = await board(page)
    .locator('.board-cell')
    .evaluateAll((all) => all.map((c) => c.querySelector('.board-digit')?.textContent ?? ''));
  for (const [i, d] of now.entries()) if (d) expect(d).toBe(String(answer[i]));
});

test('a link saves nothing until Play this puzzle, then keeps what was open', async ({ page }) => {
  const [mine, sent] = [await easy(6), await easy(7)];
  await open(page, '#/from/' + puzzleCode(sent.join('')), added(mine, 'own', 5));
  await expect(page.getByRole('heading', { name: 'Someone sent you an Easy puzzle' })).toBeVisible();
  const before = await stored(page);
  expect(Object.keys(before.learn.sessions).filter((k) => k.startsWith('play:x:'))).toHaveLength(1);
  await page.getByRole('button', { name: 'Play this puzzle' }).click();
  await expect(board(page)).toBeVisible();
  await page.getByRole('button', { name: 'Leave puzzle' }).click();
  await expect(page.locator('.play-resume h2')).toHaveText(['Puzzle sent to you', 'Your own puzzle']);
  // the same link again goes back to it, as it was
  await page.goto('./#/from/' + puzzleCode(sent.join('')));
  await expect(page.getByRole('button', { name: 'Keep playing' })).toBeVisible();
});

test('a broken link says so, and saves nothing', async ({ page }) => {
  const code = puzzleCode((await easy(7)).join(''));
  await open(page, '#/from/' + code.slice(0, 20));
  for (const bad of [code.slice(0, 20), 'x', '', code.slice(0, -1) + (code.endsWith('A') ? 'B' : 'A'), '%E0%A4%A']) {
    await page.goto('./#/from/' + bad);
    await expect(page.getByRole('heading', { name: 'This link doesn’t work' })).toBeVisible();
  }
  // a whole code whose puzzle has more than one answer
  await page.goto('./#/from/' + puzzleCode('123456789' + '0'.repeat(72)));
  await expect(page.getByRole('heading', { name: 'This link doesn’t work' })).toBeVisible();
  expect(Object.keys((await stored(page)).learn.sessions)).toEqual([]);
  await page.getByRole('link', { name: 'Go to Play' }).click();
  await expect(page).toHaveURL(/#\/play$/);
});

test('someone new can open a link, and gets the way to the rules', async ({ page }) => {
  await open(page, '#/from/' + puzzleCode((await easy(7)).join('')), (s) => ({
    ...s,
    app: { ...s.app, welcomed: false },
  }));
  await expect(page.getByRole('link', { name: 'Learn how sudoku works' })).toBeVisible();
  await page.getByRole('button', { name: 'Play this puzzle' }).click();
  await expect(board(page)).toBeVisible();
});

test('Send, unfinished: the name is asked once, then the share sheet gets the link and nothing else; with none, the link is copied', async ({
  page,
  context,
}) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.addInitScript(() => {
    const w = window as unknown as { sent: unknown[]; noShare?: boolean };
    w.sent = [];
    Object.defineProperty(navigator, 'share', {
      configurable: true,
      get: () =>
        w.noShare
          ? undefined
          : (x: unknown) => {
              w.sent.push(x);
              return Promise.reject(new DOMException('closed', 'AbortError'));
            },
    });
  });
  const given = await easy(6);
  const code = puzzleCode(given.join(''));
  await open(page, '#/play/x/' + code, added(given, 'own', 5));
  const link = new RegExp(`/gridschool/#/from/${code}$`);
  await page.getByRole('button', { name: 'Send puzzle' }).click();
  // no name given
  await page.getByRole('dialog', { name: 'Send puzzle' }).getByRole('button', { name: 'Send' }).click();
  const sent = await page.evaluate(() => (window as unknown as { sent: { url: string }[] }).sent);
  expect(sent).toHaveLength(1);
  expect(Object.keys(sent[0] ?? {})).toEqual(['url']);
  expect(sent[0]?.url).toMatch(link);
  await expect(page.getByText('Link copied.')).toHaveCount(0);
  await page.evaluate(() => {
    (window as unknown as { noShare: boolean }).noShare = true;
  });
  await page.getByRole('button', { name: 'Send puzzle' }).click();
  await expect(page.getByText('Link copied.')).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toMatch(link);
});

test('the puzzle of the day: one row, kept when left, done when solved, and a new one tomorrow', async ({ page }) => {
  await page.clock.install({ time: new Date(2026, 11, 9, 9) });
  await open(page, '#/today');
  const given = await dayPuzzle(DAY);
  const row = page.locator('.today-list').getByRole('button', { name: /^Puzzle of the day/ });
  await row.click();
  await expect(board(page)).toBeVisible();
  await expect(board(page).locator('.board-digit')).toHaveCount(given.filter(Boolean).length);
  await page.getByRole('button', { name: 'Leave puzzle' }).click();
  await expect(page.locator('.play-resume h2')).toHaveText('Puzzle of the day');
  await page.goto('./#/today');
  // left with nothing in it: nothing to say yet
  await expect(row).toHaveText('Puzzle of the day');
  await row.click();
  const answer = solutions(given, 1)[0] ?? [];
  for (const [i, n] of given.entries())
    if (!n) {
      await board(page)
        .locator(`[data-i="${String(i)}"]`)
        .click();
      await page.keyboard.press(String(answer[i]));
    }
  await expect(page.locator('.stage').getByRole('button', { name: 'Send puzzle' })).toBeVisible();
  await page.goto('./#/today');
  await expect(row).toHaveText(/done today/);
  await page.clock.setSystemTime(new Date(2026, 11, 10, 9));
  await page.reload();
  await expect(row).toHaveText('Puzzle of the day');
});

test('with ten open, starting another asks first and names what it ends', async ({ page }) => {
  const all = await Promise.all(Array.from({ length: 11 }, (_, k) => easy(k + 1)));
  await open(page, '#/from/' + puzzleCode((all[10] ?? []).join('')), (s) =>
    all.slice(0, 10).reduce((x, g, k) => added(g, k ? 'sent' : 'own', k + 1)(x), s),
  );
  const count = async () =>
    Object.keys((await stored(page)).learn.sessions).filter((k) => k.startsWith('play:x:')).length;
  await page.getByRole('button', { name: 'Play this puzzle' }).click();
  const ask = page.getByRole('dialog', { name: 'Too many puzzles are open' });
  await expect(ask).toContainText('Starting this one ends your own puzzle.');
  expect(await count()).toBe(10);
  await ask.getByRole('button', { name: 'Yes, end it' }).click();
  await expect(board(page)).toBeVisible();
  expect(await count()).toBe(10);
  await page.getByRole('button', { name: 'Leave puzzle' }).click();
  await expect(page.locator('.play-resume')).toHaveCount(10);
  await expect(page.locator('.play-strip')).not.toContainText('Your own puzzle');
});

test('a link opens offline once the app has been opened', async ({ page, context }) => {
  await open(page, '#/today');
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  await page.reload();
  await context.setOffline(true);
  await page.goto('about:blank');
  await page.goto('./#/from/' + puzzleCode((await easy(7)).join('')));
  await expect(page.getByRole('heading', { name: 'Someone sent you an Easy puzzle' })).toBeVisible();
  await page.getByRole('button', { name: 'Play this puzzle' }).click();
  await expect(board(page)).toBeVisible();
  await page.goto('./#/type');
  await expect(page.getByRole('heading', { name: 'Type in a puzzle' })).toBeVisible();
  await page.goto('./#/today');
  await page.getByRole('button', { name: /^Puzzle of the day/ }).click();
  await expect(board(page)).toBeVisible();
  await context.setOffline(false);
});

for (const [w, h, safe] of [
  [320, 568, 0],
  [375, 667, 0],
  [402, 714, 0],
  [402, 812, 34],
  [402, 874, 0],
  [874, 402, 0],
  [768, 1024, 0],
  [1280, 800, 0],
] as const)
  for (const theme of ['light', 'dark'] as const)
    test(`${String(w)}x${String(h)} ${theme}: every new screen fits, with its buttons whole`, async ({ page }) => {
      await page.setViewportSize({ width: w, height: h });
      const cdp = await page.context().newCDPSession(page);
      await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: { bottom: safe } });
      const given = await easy(6);
      const code = puzzleCode(given.join(''));
      const two = (s: SaveV1) =>
        added(given, 'sent', 6)(added(solutions(given, 1)[0]?.map((n, i) => (i % 2 ? n : 0)) ?? [], 'own', 5)(s));
      await open(page, '#/type', two, theme);
      const check = async (what: string, whole = true) => {
        await noSideScroll(page);
        await targets44(page);
        await contrastAA(page);
        if (!whole) return;
        const low = await page.evaluate(() =>
          Math.max(
            ...[...document.querySelectorAll('#main :is(button, a)')].map((e) => e.getBoundingClientRect().bottom),
          ),
        );
        expect(low, `${what}: its lowest button`).toBeLessThanOrEqual(h - safe);
      };
      await expect(page.locator('.own')).toBeVisible();
      // nothing lies over the board or runs off the window
      const clear = async (what: string) => {
        const hidden = await page.locator('.board-cell').evaluateAll((all) =>
          all
            .filter((c) => {
              const r = c.getBoundingClientRect();
              const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
              return !hit || !(c === hit || c.contains(hit));
            })
            .map((c) => c.getAttribute('data-i')),
        );
        expect(hidden, `${what}: squares covered or off the window`).toEqual([]);
      };
      const top = async () => (await page.locator('.own .board').boundingBox())?.y;
      const was = await top();
      await check('empty');
      await clear('empty');
      const at = given.findIndex(
        (n, i) =>
          n > 0 &&
          solutions(
            given.map((x, k) => (k === i ? 0 : x)),
            2,
          ).length === 2,
      );
      await type(
        page,
        given.map((n, i) => (i === at ? 0 : n)),
      );
      await expect(page.locator('.stage-voice')).toContainText('More than one answer');
      expect(await top(), 'the board stays put').toBe(was);
      await check('more than one answer');
      await page.locator(`.own [data-i="${String(at)}"]`).click();
      await page.keyboard.press(String(given[at]));
      await expect(page.getByRole('button', { name: 'Play this puzzle' })).toBeVisible();
      expect(await top(), 'the board stays put').toBe(was);
      await check('ready');
      await page.goto('./#/from/' + code);
      await expect(page.locator('.from-title')).toBeVisible();
      await check('a link');
      // (a board that's only shown takes no taps, so it's measured)
      const [b, foot] = [
        await page.locator('.from .board').boundingBox(),
        await page.locator('.from-foot').boundingBox(),
      ];
      expect(b && b.x >= 0 && b.y >= 0 && b.x + b.width <= w && b.y + b.height <= h, 'the board is whole').toBe(true);
      expect(b && foot && (foot.y >= b.y + b.height - 1 || foot.x >= b.x + b.width - 1), 'and clear').toBe(true);
      await page.goto('./#/from/abc');
      await check('a broken link');
      await page.goto('./#/play/x/' + code);
      await expect(page.getByRole('button', { name: 'Send puzzle' })).toBeVisible();
      await check('Paused');
      await page.goto('./#/play');
      await expect(page.locator('.play-resume').first()).toBeVisible();
      await check('Play', false);
      if (h >= 667) {
        const [a, bar] = [await page.locator('.play-go').boundingBox(), await page.locator('nav.tabbar').boundingBox()];
        if (a && bar) expect(bar.y - a.y - a.height, 'Start clears the tab bar').toBeGreaterThanOrEqual(4);
      }
    });
