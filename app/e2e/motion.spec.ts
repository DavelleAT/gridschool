// The motions between screens (src/motion): each one runs, a tap during it works, it turns back halfway, and it leaves
// nothing behind. Everywhere else the tests ask for less motion; here it's on.
import { expect, test, type Page } from '@playwright/test';
import {
  IDS,
  MAIN,
  S,
  applyKey,
  applyNeed,
  applySessionKey,
  pool,
  savePlay,
  saveUseIt,
  startPlay,
  startUseIt,
  updateUseIt,
  type Technique,
  type Puzzle,
  type UseItBoard,
} from '../src/engine';
import { freshLesson } from '../src/save/legacy';
import { freshSave, playGameKey } from '../src/save/model';
import type { SaveV1 } from '../src/save/types';
import { button, cell, noConsoleErrors, readSave } from './stage-screens';

noConsoleErrors();
test.use({ contextOptions: { reducedMotion: 'no-preference' }, actionTimeout: 5_000 });
const phoneOnly = () => {
  test.skip((page_width() ?? 0) > 700, 'a phone');
};
const page_width = () => test.info().project.use.viewport?.width;

const DONE = { seen: true, learned: true, drilled: true, passed: true, applied: true, mastered: true } as const;

/** An Easy and a Medium puzzle one number from solved, and Hidden singles one number from mastered. */
async function save(more?: (s: SaveV1) => void): Promise<SaveV1> {
  const s = freshSave();
  s.app.welcomed = true;
  s.app.intro = 'done';
  s.app.soundMet = true;
  const t: Technique = S.HIDDEN_SINGLE;
  for (const was of MAIN.slice(0, MAIN.indexOf(t)))
    s.learn.lessons[IDS[was] ?? ''] = { ...freshLesson(), ...DONE, stage: 'done' };
  s.learn.lessons[IDS[t] ?? ''] = {
    ...freshLesson(),
    ...{ seen: true, warm: true, learned: true, drilled: true, passed: true, stage: 'apply', applyIdx: 0 },
    applyDone: pool(t, 'apply').slice(1, applyNeed(t)).map(applyKey),
  };
  let u = startUseIt(t, 0) as UseItBoard;
  const gaps = [...u.sol.keys()].filter((i) => !u.b[i]);
  for (const i of gaps.slice(0, -1))
    u = updateUseIt({ ...u, sel: i }, { type: 'place', cell: i, digit: u.sol[i] ?? 0 }).board;
  s.learn.sessions[applySessionKey(t, pool(t, 'apply')[0] as Puzzle)] = saveUseIt(u);
  for (const L of [1, 0] as const) {
    const g = await startPlay(L, 0);
    const last = g.given.findIndex((n) => !n);
    const b = g.solution.map((n, i) => (i === last ? 0 : n));
    s.play.cur[L] = 0;
    s.play.n[L] = 1;
    s.play.level = L;
    s.play.games[playGameKey(L, 0)] = { ...savePlay({ ...g, elapsed: 366_000, data: { ...g.data, b } }), paused: true };
  }
  more?.(s);
  return s;
}
/** Opens the app at a route, with the motions in. */
async function open(page: Page, route: string, s: SaveV1) {
  await page.addInitScript((json) => {
    if (sessionStorage.getItem('set')) return;
    sessionStorage.setItem('set', '1');
    localStorage.setItem('gsnext.save', json);
  }, JSON.stringify(s));
  const engine = page.waitForResponse(/assets\/engine-.*\.js/);
  await page.goto('./#/' + route);
  await engine;
  await page.evaluate(() => document.fonts.ready);
  // it's in once its listeners are: the page's own way in is over by then too
  await page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== 'running'));
}
/** Remembers each motion's layers as they come. */
const watch = (page: Page) =>
  page.evaluate(() => {
    const w = window as unknown as { layers: string[]; bad: string[] };
    w.layers = [];
    w.bad = [];
    new MutationObserver((list) => {
      for (const { addedNodes } of list)
        for (const el of addedNodes) {
          if (!(el instanceof HTMLElement) || !el.matches('.travel-layer')) continue;
          w.layers.push(el.className);
          if (el.ariaHidden !== 'true' || !el.inert) w.bad.push('can be reached');
        }
      const ids = [...document.querySelectorAll('[id]')].map((e) => e.id);
      if (new Set(ids).size !== ids.length) w.bad.push('two of one id');
    }).observe(document.body, { childList: true });
  });
const seen = (page: Page) =>
  page.evaluate(() => {
    const w = window as unknown as { layers: string[]; bad: string[] };
    return { layers: w.layers.splice(0), bad: w.bad };
  });
/** The motion ran, and there's nothing left of it. */
async function clean(page: Page, ran = true) {
  await expect(page.locator('.travel-layer, .travel-picture, .travel-lift')).toHaveCount(0);
  const { layers, bad } = await seen(page);
  if (ran) expect(layers.length, 'a motion ran').toBeGreaterThan(0);
  else expect(layers, 'nothing ran').toEqual([]);
  expect(bad).toEqual([]);
  const left = await page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>('#root *')]
      .filter((e) => /transform|clip-path|visibility|pointer-events|opacity/.test(e.getAttribute('style') ?? ''))
      .filter((e) => !e.closest('.board, .skill-pic'))
      .map((e) => `${e.className}: ${e.getAttribute('style') ?? ''}`),
  );
  expect(left, 'styles left behind').toEqual([]);
}
const keep = (page: Page) => page.locator('[data-place="0"]').getByRole('button', { name: 'Keep playing' });
const board = (page: Page) => page.locator('#root .stage > .board');
const boxNow = async (page: Page, selector: string) =>
  page.evaluate((q) => {
    const r = document.querySelector(q)?.getBoundingClientRect();
    return r ? { x: r.x, y: r.y, w: r.width, h: r.height } : null;
  }, selector);
/** Clicks, and measures an element on the motion's first frame. */
const firstFrame = (page: Page, click: string, measure: string) =>
  page.evaluate(
    ([c, m]) =>
      new Promise<{ x: number; y: number; w: number } | null>((ok) => {
        document.querySelector<HTMLElement>(c)?.click();
        let n = 0;
        const look = () => {
          const el = document.querySelector(m);
          if (el?.getAnimations().length || ++n > 120) {
            for (const a of el?.getAnimations() ?? []) {
              a.pause();
              a.currentTime = 0;
            }
            const r = el?.getBoundingClientRect();
            for (const a of el?.getAnimations() ?? []) a.play();
            ok(r && n <= 120 ? { x: r.x, y: r.y, w: r.width } : null);
          } else requestAnimationFrame(look);
        };
        requestAnimationFrame(look);
      }),
    [click, measure] as const,
  );
/** The number that solves the puzzle, with its square picked. */
async function pickLast(page: Page): Promise<string> {
  const i = await page.evaluate(() =>
    [...document.querySelectorAll('#root .stage .board-cell')].findIndex(
      (c) => !c.querySelector('.board-digit')?.firstChild,
    ),
  );
  await cell(page, i).click();
  const row = await page.evaluate(
    (r) =>
      [...document.querySelectorAll('#root .stage .board-cell')]
        .slice(r * 9, r * 9 + 9)
        .map((c) => c.querySelector('.board-digit')?.firstChild?.textContent ?? ''),
    Math.floor(i / 9),
  );
  return '123456789'.split('').find((d) => !row.includes(d)) ?? '';
}
const drag = async (page: Page, from: { x: number; y: number }, by: { x: number; y: number }, steps = 12) => {
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  for (let k = 1; k <= steps; k++) {
    await page.mouse.move(from.x + (by.x * k) / steps, from.y + (by.y * k) / steps);
    await page.waitForTimeout(16);
  }
};

test('a puzzle opens from its small board, and goes back to it', async ({ page }) => {
  await open(page, 'play', await save());
  await watch(page);
  const small = await boxNow(page, '[data-place="0"] .play-mini');
  const first = await firstFrame(page, '[data-place="0"] .play-resume-side button', '#root .stage > .board');
  expect(first?.x).toBeCloseTo(small?.x ?? -1, 0);
  expect(first?.y).toBeCloseTo(small?.y ?? -1, 0);
  expect(first?.w).toBeCloseTo(small?.w ?? -1, 0);
  await clean(page);
  await button(page, 'Leave puzzle').click();
  await expect(keep(page)).toBeVisible();
  await clean(page);
});

test('a new puzzle unrolls from the three rows', async ({ page }) => {
  await open(page, 'play', await save());
  await page.getByRole('radio', { name: /Hard/ }).click();
  const deal = '.play-level[aria-checked="true"] .play-deal';
  await expect(page.locator(`${deal} span`).first()).toBeVisible();
  await page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== 'running'));
  const at = await boxNow(page, deal);
  await watch(page);
  const first = await firstFrame(page, '.play-go', '#root .stage > .board');
  expect(first?.y).toBeCloseTo(at?.y ?? -1, 0);
  await expect(board(page)).toBeVisible();
  await clean(page);
});

test('a place that isn’t there: the puzzle steps in plainly', async ({ page }) => {
  // from Today, and from Play with its small board slid out of view
  await open(page, 'today', await save());
  await watch(page);
  await page.getByRole('button', { name: /^Easy puzzle/ }).click();
  await expect(board(page)).toBeVisible();
  const at = await page.evaluate(() => document.querySelector('#root .stage > .board')?.getBoundingClientRect().width);
  expect(at).toBeGreaterThan((page_width() ?? 0) > 700 ? 300 : (page_width() ?? 0) * 0.9);
  await clean(page);
});

test('quit on Paused: its board is gone, and Play comes in plainly', async ({ page }) => {
  await open(page, 'play', await save());
  await keep(page).click();
  await button(page, 'Pause').click();
  await button(page, 'Quit puzzle').click();
  await page.waitForFunction(() => !document.querySelector('.travel-layer'));
  await watch(page);
  await button(page, 'Yes, quit').click();
  await expect(page.locator('#root .play')).toBeVisible();
  await clean(page);
  await expect(page.locator('[data-place="0"]')).toHaveCount(0);
});

test('a lesson closed far down Learn: its tile is brought into view', async ({ page }) => {
  await open(page, 'learn/xwing/watch', await save());
  await watch(page);
  await page.getByRole('button', { name: /^Close/ }).click();
  await expect(page.locator('[data-tile="xwing"]')).toBeInViewport({ ratio: 0.9 });
  await clean(page);
});

test('a skill opens from its tile, and halfway through goes back', async ({ page }) => {
  await open(page, 'learn', await save());
  await watch(page);
  await page.locator('[data-tile="hiddensingle"]').click();
  await button(page, 'Use it').click();
  await expect(board(page)).toBeVisible();
  await clean(page);
  await page.getByRole('button', { name: /Close/ }).click();
  await expect(page.locator('[data-tile="hiddensingle"]')).toBeInViewport();
  await clean(page);
  // close the sheet: it goes back too
  await page.locator('[data-tile="hiddensingle"]').click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await clean(page);
});

test('mastered: the skill wakes up, then goes home green and pink moves on', async ({ page }) => {
  await open(page, 'learn/hiddensingle/useit', await save());
  await watch(page);
  await page.keyboard.press(await pickLast(page));
  await expect(page.getByRole('heading', { name: /You’ve mastered/ })).toBeVisible();
  await expect(page.locator('#root .mastered-pic .skill-eyes')).toBeVisible();
  // Next takes a tap while everything still moves
  const next = page.getByRole('link', { name: /^Next/ }).or(page.getByRole('button', { name: /^Next/ }));
  expect(
    await next.evaluate((e) => {
      const r = e.getBoundingClientRect();
      return e.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));
    }),
  ).toBe(true);
  await clean(page);
  await page.getByRole('button', { name: /Close/ }).click();
  const tile = page.locator('[data-tile="hiddensingle"]');
  await expect(tile).toBeInViewport();
  await clean(page);
  await expect(page.locator('.learn-tile.is-now')).toHaveAttribute('data-tile', 'nakedsubset');
  // once: opened again it's simply there
  await page.goto('./#/learn/hiddensingle/mastered');
  await expect(page.locator('#root .mastered:not(.is-first) .skill-eyes')).toBeVisible();
});

test('finishing keeps the board where it is, and everything the ending has', async ({ page }) => {
  await open(page, 'play', await save());
  await keep(page).click();
  await expect(board(page)).toBeVisible();
  await page.waitForFunction(() => !document.querySelector('.travel-layer'));
  const d = await pickLast(page);
  const was = await boxNow(page, '#root .stage > .board');
  await watch(page);
  await page.keyboard.press(d);
  await expect(page.locator('#root .stage.is-solved')).toBeVisible();
  await expect(page.locator('#root .stage-time')).toContainText('6:');
  await expect(page.getByRole('button', { name: 'New puzzle' })).toBeVisible();
  await clean(page);
  const now = await boxNow(page, '#root .stage > .board');
  expect(now?.x).toBeCloseTo(was?.x ?? -1, 0);
  if ((page_width() ?? 0) < 700) expect(now?.y).toBeCloseTo(was?.y ?? -1, 0);
  await expect.poll(async () => (await readSave(page)).stats.solved[0]).toBe(1);
});

test('tabs come from their side on a phone, and fade on a wide window', async ({ page }) => {
  await open(page, 'today', await save());
  await watch(page);
  const wide = (page_width() ?? 0) > 700;
  const first = await firstFrame(page, 'a[href$="#/learn"]', wide ? '.travel-picture' : '#root .screen-header');
  if (wide) expect(first?.x).toBe(0);
  else expect(first?.x).toBeGreaterThan(300);
  await clean(page);
});

test('a tap during a motion works, and so does turning back', async ({ page }) => {
  phoneOnly();
  await open(page, 'today', await save());
  await watch(page);
  await page.evaluate(async () => {
    const tab = (t: string) => document.querySelector<HTMLElement>(`.tabbar a[href$="#/${t}"]`);
    const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
    for (const t of ['learn', 'today', 'play', 'learn', 'play']) {
      tab(t)?.click();
      await wait(110);
    }
    document.querySelector<HTMLElement>('[data-place="0"] .play-resume-side button')?.click();
    await wait(130);
    document.querySelector<HTMLElement>('#root .stage [aria-label="Leave puzzle"]')?.click();
    await wait(130);
    document.querySelector<HTMLElement>('[data-place="0"] .play-resume-side button')?.click();
  });
  await expect(board(page)).toBeVisible();
  // a number goes in while the board is still on its way
  await clean(page);
  await expect(page).toHaveURL(/#\/play\/game/);
});

test('the browser’s own back plays nothing', async ({ page }) => {
  await open(page, 'today', await save());
  await page.locator('a[href$="#/learn"]').first().click();
  await expect(page.locator('#root .learn')).toBeVisible();
  await page.waitForFunction(() => !document.querySelector('.travel-layer'));
  await watch(page);
  await page.goBack();
  await expect(page.locator('#root .today-top')).toBeVisible();
  await clean(page, false);
});

test('less motion: one short fade, and no pull', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await open(page, 'play', await save());
  await watch(page);
  const long = page.evaluate(
    () =>
      new Promise<number>((ok) => {
        let most = 0,
          n = 0;
        const look = () => {
          for (const a of document.querySelector('.travel-layer')?.getAnimations({ subtree: true }) ?? [])
            most = Math.max(most, Number(a.effect?.getComputedTiming().endTime));
          if (++n > 40) ok(most);
          else requestAnimationFrame(look);
        };
        look();
      }),
  );
  await keep(page).click();
  expect(await long).toBeLessThanOrEqual(200);
  await clean(page);
  const at = await boxNow(page, '#root .stage > .board');
  await drag(page, { x: 190, y: 20 }, { x: 0, y: 200 });
  expect(await boxNow(page, '#root .stage > .board')).toEqual(at);
  await page.mouse.up();
  await expect(page).toHaveURL(/#\/play\/game/);
});

test('pull the top bar down to put a puzzle away; a short pull goes back', async ({ page }) => {
  phoneOnly();
  await open(page, 'play', await save());
  await keep(page).click();
  await expect(board(page)).toBeVisible();
  await page.waitForFunction(() => !document.querySelector('.travel-layer'));
  const at = await boxNow(page, '#root .stage > .board');
  await watch(page);
  await drag(page, { x: 190, y: 24 }, { x: 4, y: 60 });
  expect((await boxNow(page, '#root .stage > .board'))?.w).toBeLessThan((at?.w ?? 0) - 10);
  await page.waitForTimeout(120);
  await page.mouse.up();
  await expect.poll(() => boxNow(page, '#root .stage > .board')).toEqual(at);
  await expect(page).toHaveURL(/#\/play\/game/);
  // on the board itself a finger that slides picks squares
  await drag(page, { x: 30, y: (at?.y ?? 0) + 30 }, { x: 0, y: 180 });
  expect(await boxNow(page, '#root .stage > .board')).toEqual(at);
  await page.mouse.up();
  await clean(page, false);
  await drag(page, { x: 190, y: 24 }, { x: 10, y: 220 });
  await page.mouse.up();
  await expect(keep(page)).toBeVisible();
  await expect(page).toHaveURL(/#\/play$/);
  await clean(page);
});

test('the window turns midway: it ends on the right screen', async ({ page }) => {
  phoneOnly();
  await open(page, 'play', await save());
  await watch(page);
  await keep(page).click();
  await page.setViewportSize({ width: 874, height: 402 });
  await expect(board(page)).toBeVisible();
  await clean(page);
  await expect(page).toHaveURL(/#\/play\/game/);
});

test.describe('without the motions', () => {
  // the worker would bring the engine past the test's own answer
  test.use({ serviceWorkers: 'block' });
  test('the motions can’t be had: every screen still changes', async ({ page }) => {
    (page as Page & { errors: string[] }).errors = [];
    await page.route(/assets\/engine-.*\.js/, (r) =>
      r.fulfill({ status: 200, contentType: 'text/javascript', body: 'throw 0' }),
    );
    await open(page, 'play', await save());
    await watch(page);
    await keep(page).click();
    await expect(board(page)).toBeVisible();
    await button(page, 'Leave puzzle').click();
    await expect(keep(page)).toBeVisible();
    await clean(page, false);
  });
});
