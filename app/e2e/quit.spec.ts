// Quitting a puzzle: the x on each one in Play's row, and Quit puzzle on Paused. With nothing of yours on it one tap is
// enough; else it asks. The next one slides over, the page stays put, and what's quit stays gone.
import { expect, test, type Locator, type Page } from '@playwright/test';
import {
  S,
  dayPuzzle,
  playPuzzle,
  puzzleCode,
  savePlay,
  skillPuzzle,
  solutions,
  startExtraPlay,
  startPlay,
  startSkillPlay,
  type PlayGame,
} from '../src/engine';
import { extraName, setExtraGame, startExtra } from '../src/save/extraPuzzles';
import { freshLesson } from '../src/save/legacy';
import { freshSave } from '../src/save/model';
import { setSkillGame, startSkillPuzzle } from '../src/save/skillPuzzle';
import type { SaveV1 } from '../src/save/types';
import { contrastAA, focusRings, noSideScroll, targets44 } from './play-checks';

test.use({ actionTimeout: 5_000 });
test.skip(({ isMobile }) => !isMobile, 'sizes are set in each test: chromium-phone (the one isMobile project) only');

type Kind = 'Easy' | 'Medium' | 'skill' | 'own' | 'sent' | 'day';
const DAY = '2026-12-09';
const NOON = new Date(`${DAY}T12:00:00`);
const LABEL: Record<Kind, string> = {
  Easy: 'Quit the Easy puzzle',
  Medium: 'Quit the Medium puzzle',
  skill: 'Quit the X-Wing puzzle',
  own: 'Quit your own puzzle',
  sent: 'Quit the puzzle sent to you',
  day: 'Quit the puzzle of the day',
};
const TITLE: Record<Kind, string> = {
  Easy: 'Easy',
  Medium: 'Medium',
  skill: 'X-Wing',
  own: 'Your own puzzle',
  sent: 'Puzzle sent to you',
  day: 'Puzzle of the day',
};
const names: Partial<Record<Kind, string>> = {};
const boardOf = async (kind: Kind) =>
  kind === 'day' ? dayPuzzle(DAY) : (await playPuzzle(0, kind === 'own' ? 9 : 6)).given;

/** With `fill` numbers put in, 42 seconds on the clock. */
const played = (g: PlayGame, fill: number) => {
  let left = fill;
  const b = g.given.map((n, i) => n || (left-- > 0 ? (g.solution[i] ?? 0) : 0));
  return { ...savePlay({ ...g, elapsed: 42_000, data: { ...g.data, b } }), paused: true };
};
/** The puzzles left open, the first one first in the row. */
async function row(kinds: readonly [Kind, number][]): Promise<SaveV1> {
  let s = freshSave(NOON.getTime());
  s.app.welcomed = true;
  s.app.intro = 'done';
  s.app.soundMet = true;
  s.learn.lessons.xwing = { ...freshLesson(), learned: true, seen: true };
  let at = NOON.getTime() - 60_000;
  for (const [kind, fill] of [...kinds].reverse()) {
    at++;
    if (kind === 'Easy' || kind === 'Medium') {
      const L = kind === 'Easy' ? 0 : 1;
      s.play.cur[L] = 0;
      s.play.n[L] = 1;
      s.play.level = L;
      s.play.games[`play:${String(L)}:0`] = played(await startPlay(L, 0), fill);
    } else if (kind === 'skill') {
      const given = await skillPuzzle(S.XWING, 0);
      s = startSkillPuzzle('xwing', given.join(''), 'coach')(s);
      s = setSkillGame('xwing', given.join(''), played(startSkillPlay(S.XWING, given), fill))(s);
    } else {
      const given = await boardOf(kind);
      const name = extraName(puzzleCode(given.join('')), kind === 'day' ? DAY : null);
      names[kind] = name;
      s = startExtra({ name, kind, mode: 'coach', now: at, today: DAY, end: null })(s);
      const g = startExtraPlay(name, { given, solution: solutions(given, 1)[0] ?? [] });
      s = setExtraGame(name, played(g, fill), at)(s);
    }
  }
  return s;
}
async function open(page: Page, s: SaveV1, hash = '#/play', motion: 'reduce' | 'no-preference' = 'reduce') {
  await page.clock.setFixedTime(NOON);
  await page.emulateMedia({ reducedMotion: motion });
  await page.addInitScript(
    ([v, theme]) => {
      localStorage.setItem('gsnext.save', localStorage.getItem('gsnext.save') ?? v);
      // as the app keeps it for the first paint: else dark fades in from light while colors are measured
      localStorage.setItem('gsnext.theme', theme);
    },
    [JSON.stringify(s), s.settings.theme] as const,
  );
  await page.goto('./' + hash);
  await page.evaluate(() => document.fonts.ready);
}
const stored = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem('gsnext.save') ?? '{}') as SaveV1);
const titles = (page: Page) => page.locator('.play-resume h2');
const x = (page: Page, kind: Kind) => page.getByRole('button', { name: LABEL[kind], exact: true });
const ask = (page: Page) => page.getByRole('dialog', { name: 'Quit puzzle?' });
const keep = (page: Page, k: number) =>
  page.locator('.play-resume').nth(k).getByRole('button', { name: 'Keep playing' });
const box = async (l: Locator) => (await l.boundingBox()) ?? { x: 0, y: 0, width: 0, height: 0 };
/** What quitting may not touch. */
const rest = (s: SaveV1) => ({ stats: s.stats, today: s.today, lessons: s.learn.lessons, n: s.play.n });

test('with nothing on it one tap is enough; with a number it asks; the next one slides over and the page stays put', async ({
  page,
}) => {
  await open(page, await row([['own', 0], ['sent', 5], ['skill', 0], ['Medium', 0]])); // prettier-ignore
  await expect(titles(page)).toHaveText(['Your own puzzle', 'X-Wing', 'Medium', 'Puzzle sent to you']);
  const before = rest(await stored(page));
  const below = await box(page.locator('.play-new'));
  const first = await box(page.locator('.play-resume').first());
  await x(page, 'own').tap();
  await expect(ask(page)).toHaveCount(0);
  await expect(titles(page)).toHaveText(['X-Wing', 'Medium', 'Puzzle sent to you']);
  await expect(keep(page, 0)).toBeFocused();
  expect(await box(page.locator('.play-resume').first())).toEqual(first);

  await page.waitForTimeout(400); // a tap sooner and nearer than this is the second half of a double tap (guard.ts)
  // the last in the row, with numbers in it: once it's gone, the one before it is what's left
  await x(page, 'sent').tap();
  await expect(ask(page)).toContainText('You’ll lose your numbers and notes in the puzzle sent to you.');
  await page.keyboard.press('Escape');
  await expect(x(page, 'sent')).toBeFocused();
  await page.waitForTimeout(400);
  await x(page, 'sent').tap();
  await ask(page).getByRole('button', { name: 'Yes, quit' }).click();
  await expect(titles(page)).toHaveText(['X-Wing', 'Medium']);
  await expect(keep(page, 1)).toBeFocused();

  await page.waitForTimeout(400);
  await x(page, 'Medium').tap();
  await expect(titles(page)).toHaveText(['X-Wing']);
  await expect(keep(page, 0)).toBeFocused();
  expect(await box(page.locator('.play-new'))).toEqual(below);
  await page.waitForTimeout(400);
  await x(page, 'skill').tap();
  await expect(page.locator('.play-strip')).toHaveCount(0);
  await expect(page.locator('.play-new')).toHaveCount(0);
  await expect(page.getByRole('heading', { level: 1 })).toBeFocused();

  await page.reload();
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(titles(page)).toHaveCount(0);
  expect(rest(await stored(page))).toEqual(before);
});

test('Keep playing, asked from the row, opens that puzzle', async ({ page }) => {
  await open(page, await row([['Easy', 0], ['own', 4]])); // prettier-ignore
  await x(page, 'own').tap();
  await ask(page).getByRole('button', { name: 'Keep playing' }).click();
  await expect(page).toHaveURL(new RegExp(`#/play/x/${names.own ?? '-'}$`));
  await expect(page.locator('.board .is-user')).toHaveCount(4);
});

for (const kind of ['Easy', 'skill', 'own', 'sent', 'day'] as const)
  test(`Paused, ${TITLE[kind]}: its name and time, and Quit puzzle goes to Play`, async ({ page }) => {
    const at = { Easy: 'game', skill: 'skill', own: 'x/', sent: 'x/', day: 'x/' }[kind];
    const s = await row([[kind, 3], ['Medium', 0]]); // prettier-ignore
    s.play.level = kind === 'Easy' ? 0 : 1;
    await open(page, s, `#/play/${at}${names[kind] && at === 'x/' ? names[kind] : ''}`);
    const line = page.locator('.stage-under p');
    await expect(line).toHaveText(`${TITLE[kind]}, 0:42, 42 seconds`);
    await page.getByRole('button', { name: 'Quit puzzle' }).click();
    await ask(page).getByRole('button', { name: 'Yes, quit' }).click();
    await expect(page).toHaveURL(/#\/play$/);
    await expect(page.getByRole('heading', { level: 1, name: 'Play' })).toBeFocused();
    await expect(titles(page)).toHaveText(['Medium']);
    // leaving the page, and coming back to it by its address, brings nothing back
    await page.goBack();
    await expect(page).toHaveURL(/#\/play/);
    await page.reload();
    await page.goto('./#/play');
    await expect(titles(page)).toHaveText(['Medium']);
  });

test('Paused with nothing on it: no question. With Show timer off, only its name', async ({ page }) => {
  const s = await row([['Easy', 0]]);
  s.settings.showTimer = false;
  await open(page, s, '#/play/game');
  await expect(page.locator('.stage-under p')).toHaveText('Easy');
  await page.getByRole('button', { name: 'Quit puzzle' }).click();
  await expect(page).toHaveURL(/#\/play$/);
  await expect(page.locator('.play-strip')).toHaveCount(0);
  await page.getByRole('radio', { name: /^Easy/ }).click();
  await page.getByRole('button', { name: 'Start an Easy puzzle' }).click();
  await expect.poll(async () => (await stored(page)).play.cur[0]).toBe(1);
});

test('the day’s and a sent one open again, fresh', async ({ page }) => {
  await open(page, await row([['day', 6], ['sent', 6]])); // prettier-ignore
  for (const kind of ['day', 'sent'] as const) {
    await x(page, kind).tap();
    await ask(page).getByRole('button', { name: 'Yes, quit' }).click();
  }
  await expect(titles(page)).toHaveCount(0);
  await page.goto('./#/today');
  await page.getByRole('button', { name: 'Puzzle of the day', exact: true }).click();
  await expect(page.locator('.board .is-given').first()).toBeVisible();
  await expect(page.locator('.board .is-user')).toHaveCount(0);
  await page.goto('./#/from/' + puzzleCode((await boardOf('sent')).join('')));
  await page.getByRole('button', { name: 'Play this puzzle' }).click();
  await expect(page.locator('.board .is-given').first()).toBeVisible();
  await expect(page.locator('.board .is-user')).toHaveCount(0);
});

test('quit in one tab, it’s gone from the other, which can’t bring it back', async ({ page, context }) => {
  const s = await row([['Easy', 4], ['Medium', 0]]); // prettier-ignore
  await open(page, s, '#/play/game');
  await page.getByRole('button', { name: 'Keep playing' }).click();
  await expect(page.locator('.board .is-user')).toHaveCount(4);
  const other = await context.newPage();
  await other.goto('./#/play');
  await x(other, 'Easy').click();
  await ask(other).getByRole('button', { name: 'Yes, quit' }).click();
  await expect(titles(other)).toHaveText(['Medium']);
  // the first tab had it on the board: it goes to Play, where the x waits until this tab saves
  await expect(page).toHaveURL(/#\/play$/);
  await expect(titles(page)).toHaveText(['Medium']);
  await expect(x(page, 'Medium')).toBeDisabled();
  await page.getByRole('button', { name: 'Use this tab' }).click();
  await expect(x(page, 'Medium')).toBeEnabled();
  await page.reload();
  await expect(titles(page)).toHaveText(['Medium']);
  expect((await stored(page)).play.games).not.toHaveProperty(['play:0:0']);
});

test('the question closes when another tab takes over, from the row and on Paused, and nothing is quit', async ({
  page,
  context,
}) => {
  await open(page, await row([['Easy', 4]]));
  for (const hash of ['#/play', '#/play/game']) {
    await page.goto('./' + hash);
    await page.getByRole('button', { name: hash === '#/play' ? LABEL.Easy : 'Quit puzzle', exact: true }).click();
    await expect(ask(page)).toBeVisible();
    const other = await context.newPage();
    await other.goto('./#/play');
    await expect(titles(other)).toHaveText(['Easy']);
    await expect(ask(page)).toHaveCount(0);
    expect((await stored(page)).play.cur[0]).toBe(0);
    await other.close();
    await page.getByRole('button', { name: 'Use this tab' }).click();
  }
});

test('a swipe that starts on the x quits none', async ({ page }) => {
  await open(page, await row([['own', 0], ['skill', 0], ['Medium', 0]]), '#/play', 'no-preference'); // prettier-ignore
  // from the second one's x, which shows at the edge, to the left
  const b = await box(x(page, 'skill'));
  const cdp = await page.context().newCDPSession(page);
  const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', dx = 0) =>
    cdp.send('Input.dispatchTouchEvent', {
      type,
      touchPoints: type === 'touchEnd' ? [] : [{ x: b.x + b.width / 2 - dx, y: b.y + b.height / 2 }],
    });
  await touch('touchStart');
  for (const dx of [10, 40, 90, 150, 220]) await touch('touchMove', dx);
  await touch('touchEnd');
  await expect.poll(() => page.locator('.play-strip').evaluate((e) => e.scrollLeft)).toBeGreaterThan(100);
  await expect(titles(page)).toHaveCount(3);
  await expect(ask(page)).toHaveCount(0);
});

test('a double tap quits one, not the one that slides over too; that one slides', async ({ page }) => {
  await open(page, await row([['own', 0], ['skill', 0], ['Medium', 0]]), '#/play', 'no-preference'); // prettier-ignore
  const b = await box(x(page, 'own'));
  const [cx, cy] = [b.x + b.width / 2, b.y + b.height / 2];
  await page.touchscreen.tap(cx, cy);
  const from = await page.locator('.play-resume').first().evaluate((e) =>
    e.getAnimations().flatMap((a) => (a.effect as KeyframeEffect).getKeyframes().map((k) => k.transform)),
  ); // prettier-ignore
  await page.touchscreen.tap(cx, cy);
  expect(from).toContainEqual(expect.stringMatching(/^translateX\(\d+(\.\d+)?px\)$/));
  await page.waitForTimeout(600);
  await expect(titles(page)).toHaveText(['X-Wing', 'Medium']);
});

for (const [w, h, safe, top] of [
  [320, 568, 0, 0],
  [375, 667, 0, 0],
  [402, 812, 34, 0],
  [402, 874, 34, 62],
  [844, 390, 0, 0],
  [1280, 800, 0, 0],
] as const)
  for (const theme of ['light', 'dark'] as const)
    test(`${String(w)}x${String(h)} ${theme}: the x is whole and clear of Keep playing; Paused is centered`, async ({
      page,
    }) => {
      await page.setViewportSize({ width: w, height: h });
      const cdp = await page.context().newCDPSession(page);
      await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: { bottom: safe, top } });
      const s = await row([['sent', 5], ['Easy', 0], ['skill', 0]]); // prettier-ignore
      s.settings.theme = theme;
      for (const size of ['default', 'bigger'] as const) {
        s.settings.textSize = size;
        await page.goto('about:blank');
        if (size === 'default') await open(page, s);
        else {
          await page.goto('./#/play');
          await page.evaluate(() => {
            document.documentElement.dataset.text = 'bigger';
          });
        }
        await expect(titles(page)).toHaveCount(3);
        await noSideScroll(page);
        await targets44(page);
        await contrastAA(page);
        const [quit, button, title, picture] = [
          await box(x(page, 'sent')),
          await box(keep(page, 0)),
          await box(page.locator('#screen-title')),
          await box(page.locator('.play-mini').first()),
        ];
        expect(button.x - quit.x - quit.width, 'room between the x and Keep playing').toBeGreaterThanOrEqual(40);
        expect(quit.x).toBeGreaterThanOrEqual(0);
        // whole: what takes the tap is all inside the row, which cuts off anything past its edge
        expect(quit.y).toBeGreaterThanOrEqual((await box(page.locator('.play-strip'))).y - 0.5);
        expect(picture.y - title.y - title.height, 'room under Play').toBeGreaterThanOrEqual(12);
        if (h >= 667 && w < 1000 && size === 'default') {
          const [go, bar] = [await box(page.locator('.play-go')), await box(page.locator('nav.tabbar'))];
          expect(bar.y - go.y - go.height, 'Start clears the tab bar').toBeGreaterThanOrEqual(4);
        }
      }
      expect(await focusRings(page, 12)).toContain('Quit the puzzle sent to you');

      await page.goto(`./#/play/x/${names.sent ?? ''}`);
      await expect(page.getByRole('heading', { level: 1, name: 'Paused' })).toBeVisible();
      await contrastAA(page);
      await targets44(page);
      const [words, name, line, buttons, grid] = [
        await box(page.locator('.stage-under')),
        await box(page.locator('.stage-under h1')),
        await box(page.locator('.stage-under p')),
        await box(page.locator('.stage-buttons')),
        await box(page.locator('.stage-rest')),
      ];
      const middle = words.x + words.width / 2;
      expect(Math.abs(name.x + name.width / 2 - middle)).toBeLessThanOrEqual(1);
      expect(Math.abs(line.x + line.width / 2 - middle)).toBeLessThanOrEqual(1);
      expect(line.height, 'one line').toBeLessThan(40);
      expect(buttons.y + buttons.height).toBeLessThanOrEqual(h - safe);
      if (h > w) {
        const over = name.y - grid.y - grid.height,
          under = buttons.y - line.y - line.height;
        expect(Math.abs(over - under), 'as much over the words as under them').toBeLessThanOrEqual(1);
        expect(over).toBeGreaterThan(8);
      }
    });
