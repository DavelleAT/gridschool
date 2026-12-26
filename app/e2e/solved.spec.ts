// Play's Solved: the skills a puzzle can use, each played again on the board, and the one pink button.
import { expect, test, type Page } from '@playwright/test';
import { IDS, MAIN, S, playPuzzle, savePlay, startPlay, type Technique } from '../src/engine';
import { freshLesson } from '../src/save/legacy';
import { freshSave } from '../src/save/model';
import type { Level, LessonProgress, SaveV1 } from '../src/save/types';
import { opens, routeOf, why } from '../src/screens/play/route';
import { contrastAA, noSideScroll, targets44 } from './play-checks';

// each test sets its own sizes: once, in one project
test.use({ actionTimeout: 5_000 });
test.skip(({ isMobile }) => !isMobile, 'sizes are set in each test: chromium-phone (the one isMobile project) only');

type Theme = 'light' | 'dark';
const learned = (ts: readonly Technique[]) =>
  Object.fromEntries(
    ts.map((t): [string, LessonProgress] => [
      IDS[t] ?? '',
      { ...freshLesson(), learned: true, passed: true, mastered: true, stage: 'done' },
    ]),
  );
const before = (t: Technique) => MAIN.slice(0, MAIN.indexOf(t));

interface Win {
  L: Level;
  n: number;
  known?: readonly Technique[];
  hints?: { t: number; tier: number }[];
  theme?: Theme;
  change?: (s: SaveV1) => void;
  mode?: 'coach' | 'free';
}
/** A real puzzle with one square left, opened and finished. */
async function finish(page: Page, { L, n, known = [], hints = [], theme = 'light', change, mode = 'coach' }: Win) {
  const g = await startPlay(L, n, mode);
  const last = g.given.lastIndexOf(0);
  const b = g.solution.map((d, i) => (i === last ? 0 : d));
  const s = freshSave();
  s.app.welcomed = true;
  s.settings.theme = theme;
  s.learn.lessons = { ...s.learn.lessons, ...learned(known) };
  s.play.cur[L] = n;
  s.play.n[L] = n + 1;
  s.play.level = L;
  s.play.games[`play:${String(L)}:${String(n)}`] = savePlay({
    ...g,
    elapsed: 877_000,
    data: { ...g.data, b, hints: hints as typeof g.data.hints },
  });
  change?.(s);
  await page.emulateMedia({ colorScheme: theme, reducedMotion: 'reduce' });
  await page.addInitScript((v) => {
    localStorage.setItem('gsnext.save', localStorage.getItem('gsnext.save') ?? v);
  }, JSON.stringify(s));
  await page.goto('./#/play/game');
  await page.evaluate(() => document.fonts.ready);
  await page.getByRole('button', { name: 'Keep playing' }).click();
  await page.locator(`.board [data-i="${String(last)}"]`).click();
  await page.keyboard.press(String(g.solution[last]));
  await expect(page.locator('.is-solved')).toBeVisible();
  return routeOf(g.given);
}
const tiles = (page: Page) => page.getByRole('group', { name: 'This puzzle can use' }).getByRole('button');
const grid = (page: Page, name: RegExp) => page.getByRole('grid', { name });

const XWING: Win = { L: 2, n: 2, known: before(S.COLORING), hints: [{ t: S.XWING, tier: 1 }] };

test('tap a skill: the board goes back to it and plays it, a tap hurries it, and Back is the win again', async ({
  page,
}) => {
  const r = await finish(page, XWING);
  await expect(tiles(page)).toHaveCount(r.uses.length);
  expect((await tiles(page).allInnerTexts()).map((t) => t.split('\n')[0])).toEqual(r.uses.map((u) => u.name));
  const main = page.locator('.play-won-go .ui-btn:not(.ui-btn-line)');
  await expect(main).toHaveText('Spot X-Wings');
  const [box, go] = [await page.locator('.board').boundingBox(), await main.boundingBox()];

  const use = r.uses.find((u) => u.t === S.XWING);
  const step = r.steps[use?.at[0] ?? 0];
  if (!step) throw new Error('no X-Wing');
  await tiles(page).filter({ hasText: 'X-Wing' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'X-Wing' })).toBeVisible();
  await expect(page.locator('.play-won-talk p').first()).toHaveText(why(step));
  // heard: what it is, where it is, and what it rules out
  await expect(page.locator('#app-live')).toHaveText(
    /^X-Wing\. In the .+ The pattern: row \d, .+ It rules out \d from/,
  );
  // the board as it was: the numbers that were in, and nothing moved
  await expect(page.locator('.board-cell.is-given, .board-cell.is-user')).toHaveCount(step.b.filter(Boolean).length);
  expect([await page.locator('.board').boundingBox(), await main.boundingBox()]).toEqual([box, go]);
  await expect(page.locator('.teach-line')).toHaveCount(2);
  // taps take it through each part, to the number it lets in
  const square = grid(page, /^The puzzle at this step/)
    .getByRole('gridcell')
    .first();
  const end = page.locator(opens(r, step) ? '.board-cell[aria-label$="goes in"]' : '.board-cell.m-poof').first();
  for (let k = 0; k < 6 && !(await end.count()); k++) await square.click();
  await expect(end).toBeAttached();

  // Back: the win, green at once, and the tile you came from has the focus
  await page.getByRole('button', { name: 'Back to Solved' }).click();
  await expect(grid(page, /^Solved board/)).toBeVisible();
  await expect(tiles(page).filter({ hasText: 'X-Wing' })).toBeFocused();
  await expect(tiles(page).filter({ hasText: 'X-Wing' })).toHaveAttribute('aria-pressed', 'false');
  // the same tile again, and Escape, go back too
  await tiles(page).first().click();
  await tiles(page).first().click();
  await expect(grid(page, /^Solved board/)).toBeVisible();
  await tiles(page).first().click();
  await page.keyboard.press('Escape');
  await expect(grid(page, /^Solved board/)).toBeVisible();
  await main.click();
  await expect(page).toHaveURL(/#\/learn\/xwing\/spot$/);
});

test('by itself, with motion off, a replay goes through its parts and rests on the number it lets in', async ({
  page,
}) => {
  const r = await finish(page, XWING);
  const use = r.uses.find((u) => u.at.some((k) => opens(r, r.steps[k] as (typeof r.steps)[0]) && !r.steps[k]?.mv.put));
  const step = r.steps[use?.at[0] ?? 0];
  if (!use || !step) throw new Error('nothing opens');
  await tiles(page).filter({ hasText: use.name }).click();
  await expect(page.locator('.board-cell.m-poof')).not.toHaveCount(0, { timeout: 8_000 });
  await expect(page.locator('.play-won-talk p').first()).toHaveText(opens(r, step), { timeout: 4_000 });
});

test('a skill new to them goes to its lesson, or to the next open one on the way; the last solved puzzle still has its skills', async ({
  page,
}) => {
  await finish(page, { ...XWING, known: before(S.NAKED_SUBSET), hints: [] });
  await expect(
    page.locator('.play-won-go').getByRole('link', { name: 'Learn naked pairs, triples & quads' }),
  ).toBeVisible();
  await expect(tiles(page).filter({ hasText: 'X-Wing' })).toContainText('New');
  await tiles(page).filter({ hasText: 'Naked single' }).click();
  await expect(page.locator('.play-won-go').getByRole('link', { name: 'Spot naked singles' })).toBeVisible();
  await page.reload();
  await expect(tiles(page).first()).toBeVisible();
});

test('on my own, Show timer off: Solved with no time and no best anywhere, and its skills', async ({ page }) => {
  await finish(page, {
    ...XWING,
    hints: [],
    known: MAIN,
    mode: 'free',
    change: (s) => {
      s.settings.showTimer = false;
    },
  });
  await expect(page.getByRole('heading', { level: 1, name: 'Solved' })).toBeVisible();
  await expect(page.locator('.play-won-go').getByRole('button', { name: 'New puzzle' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'New puzzle' })).toHaveCount(1);
  await tiles(page).first().click();
  await expect(page.locator('.ui-stage-top')).not.toContainText(/\d/);
  await expect(page.locator('.play-won')).not.toContainText(/\d:\d\d|best/);
});

// every tone a tile can have (a skill of each level, new or not), at rest, beside a chosen one, and chosen
for (const theme of ['light', 'dark'] as const)
  for (const [who, look] of [
    ['a new player', { L: 3, n: 4 }],
    ['someone who knows them', XWING],
  ] as const)
    test(`${theme}, ${who}: every tile reads, chosen or not, new or not`, async ({ page }) => {
      await finish(page, { ...look, theme });
      await contrastAA(page);
      await targets44(page);
      const count = await tiles(page).count();
      for (let k = 0; k < count; k++) {
        await tiles(page).nth(k).click();
        await expect(tiles(page).nth(k)).toHaveAttribute('aria-pressed', 'true');
        await contrastAA(page);
      }
      await targets44(page);
    });

test('every skill’s longest sentences fit between the board and the tiles, at every size and with larger text', async ({
  page,
}) => {
  test.setTimeout(60_000);
  const by = new Map<string, Set<string>>();
  for (const L of [1, 2, 3])
    for (let n = 0; n < 40; n++) {
      const r = routeOf((await playPuzzle(L, n)).given);
      for (const u of r.uses)
        for (const s of u.at.flatMap((k) => r.steps[k] ?? []))
          by.set(u.name, (by.get(u.name) ?? new Set()).add(why(s)).add(opens(r, s)));
    }
  const longest = [...by].flatMap(([name, all]) =>
    [...all]
      .sort((a, b) => b.length - a.length)
      .slice(0, 8)
      .map((text) => [name, text] as const),
  );
  await finish(page, XWING);
  await tiles(page).first().click();
  const cdp = await page.context().newCDPSession(page);
  for (const [w, h, bottom] of [
    [320, 568, 0],
    [375, 667, 0],
    [402, 714, 0],
    [402, 812, 34],
    [402, 874, 34],
    [768, 1024, 0],
    [1280, 800, 0],
    [874, 402, 0],
  ] as const) {
    await page.setViewportSize({ width: w, height: h });
    await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: { bottom } });
    await noSideScroll(page);
    for (const bigger of [false, true]) {
      const over = await page.evaluate(
        ([list, bigger]) => {
          if (bigger) document.documentElement.dataset.text = 'bigger';
          else delete document.documentElement.dataset.text;
          const q = (s: string) => document.querySelector(s) as HTMLElement;
          const say = q('.play-won-say');
          return list.filter(([name, text]) => {
            q('.play-won-talk h1').textContent = name;
            const p = q('.play-won-talk p');
            p.innerHTML = text.replace(/(the pink squares?)/, '<span class="play-w-open">$1</span>');
            return q('.play-won-talk').offsetHeight > say.clientHeight - parseFloat(getComputedStyle(say).paddingTop);
          });
        },
        [longest, bigger] as const,
      );
      // the one place it can't: larger text on the smallest phone, where the longest ones scroll
      if (w === 320 && bigger) {
        await expect(page.locator('.play-won-say')).toHaveCSS('overflow-y', 'auto');
        continue;
      }
      expect(over, `${String(w)}x${String(h)}${bigger ? ', larger text' : ''}`).toEqual([]);
    }
    await targets44(page);
    const go = await page.locator('.play-won-go .ui-btn:not(.ui-btn-line)').boundingBox();
    expect(go && h - bottom - go.y - go.height, 'the button is clear of the bottom').toBeGreaterThanOrEqual(6);
  }
});
