// Screens A (Welcome, the intro, Today, Settings and its pages, the app-wide states), in every project: Chromium and
// WebKit, phone (402x874) and laptop (1280x800), plus the short phone (375x667) inside the tests. For each screen,
// light and dark: no console errors, no sideways scroll, nothing under the tab pill, AA text contrast computed against
// the real colors behind it, 44px targets, a visible focus ring on every Tab stop. Then the hands-on parts.
//
// Saves are seeded as the live app's save (stillgrid-training, v7) in a fresh test browser: the new app imports it
// on first run, as it will for a real visitor. Nothing here touches a real browser's storage.
import { addBoardLayers, type BoardLayers } from './board-layers';
import { expect, test, type Browser, type Page } from '@playwright/test';
import { buildLearnTask, saveWarmStep, tIndex } from '../src/engine';
import { showEvery } from './round-end';

test.beforeEach(({ page }) => {
  const errors: string[] = [];
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  page.on('pageerror', (e) => errors.push(e.message));
  (page as Page & { errors: string[] }).errors = errors;
});
test.afterEach(({ page }) => {
  expect((page as Page & { errors: string[] }).errors, 'console errors').toEqual([]);
});

const isLaptop = (page: Page) => (page.viewportSize()?.width ?? 0) >= 900;
const day = (d: number) => {
  const x = new Date();
  x.setDate(x.getDate() - d);
  return `${String(x.getFullYear())}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`;
};
const L = (o: object) => ({
  stage: 'learn',
  step: 0,
  attempts: [],
  mastered: false,
  applied: false,
  passed: false,
  seen: false,
  recent: [],
  ...o,
});
const DONE = L({
  stage: 'done',
  mastered: true,
  learned: true,
  passed: true,
  seen: true,
  applied: true,
  attempts: [{ ok: true, time: Date.now() - 86400000 }],
});
type Seed = Record<string, unknown> | null;
const FRESH: Seed = null;
const WELCOMED: Seed = { v: 7, welcomed: true };
const MID: Seed = {
  v: 7,
  welcomed: true,
  lessons: {
    scan: DONE,
    corner: DONE,
    center: DONE,
    notes: DONE,
    elim: L({ stage: 'drill', learned: true, seen: true }),
  },
  last: { id: 'elim' },
  days: [day(2), day(1)],
  streak: { days: [day(2), day(1), day(0)], did: { [day(0)]: ['keep'] } },
};

/** Opens a screen with a seeded save, a theme and (by default) motion off. */
async function open(page: Page, hash: string, seed: Seed, opts: { theme?: 'light' | 'dark'; motion?: boolean } = {}) {
  const theme = opts.theme ?? 'light';
  await page.emulateMedia({ colorScheme: theme, reducedMotion: opts.motion ? 'no-preference' : 'reduce' });
  await page.addInitScript(
    ({ seed, theme }) => {
      if (sessionStorage.getItem('a-seeded')) return;
      sessionStorage.setItem('a-seeded', '1');
      localStorage.clear();
      localStorage.setItem('stillgrid-training', JSON.stringify(seed ? { ...seed, theme } : { v: 7, theme }));
    },
    { seed, theme },
  );
  await page.goto('./' + hash);
  await expect(page.locator('#screen-title')).toBeAttached();
  await page.evaluate(() => document.fonts.ready);
}

// ---------------------------------------------------------------- shared checks

async function addColorMath(page: Page) {
  await addBoardLayers(page);
  await page.evaluate(() => {
    type RGBA = [number, number, number, number];
    const w = window as unknown as Record<string, unknown>;
    if (w.__cm) return;
    const parse = (c: string): RGBA => {
      let m = /^rgba?\(([^)]+)\)$/.exec(c);
      if (m?.[1]) {
        const p = m[1]
          .split(/[\s,/]+/)
          .filter(Boolean)
          .map(Number);
        return [(p[0] ?? 0) / 255, (p[1] ?? 0) / 255, (p[2] ?? 0) / 255, p[3] ?? 1];
      }
      m = /^color\(srgb ([^)]+)\)$/.exec(c);
      if (m?.[1]) {
        const p = m[1]
          .split(/[\s/]+/)
          .filter(Boolean)
          .map(Number);
        return [p[0] ?? 0, p[1] ?? 0, p[2] ?? 0, p[3] ?? 1];
      }
      throw new Error('unparsed color ' + c);
    };
    const over = (top: RGBA, under: RGBA): RGBA => {
      const a = top[3] + under[3] * (1 - top[3]);
      if (a === 0) return [0, 0, 0, 0];
      const ch = (i: number) => ((top[i] ?? 0) * top[3] + (under[i] ?? 0) * under[3] * (1 - top[3])) / a;
      return [ch(0), ch(1), ch(2), a];
    };
    const lum = (c: RGBA) => {
      const f = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
      return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]);
    };
    const ratio = (a: RGBA, b: RGBA) => {
      const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p) as [number, number];
      return (x + 0.05) / (y + 0.05);
    };
    const bgOf = (el: Element): RGBA => {
      const layers: RGBA[] = [];
      for (let e: Element | null = el; e; e = e.parentElement) {
        // a chosen option's color is the cover that slides behind it
        const c = parse(
          e.matches('.ui-seg-opt[aria-checked="true"]')
            ? getComputedStyle(e.parentElement as Element, '::before').backgroundColor
            : getComputedStyle(e).backgroundColor,
        );
        if (e.matches('.board-cell'))
          layers.push(...(window as unknown as { __boardLayers: BoardLayers }).__boardLayers(e, parse));
        else if (c[3] > 0) layers.push(c);
        if (layers.some((l) => l[3] >= 1)) break;
      }
      // the page itself (body's color is the canvas)
      let acc: RGBA = parse(getComputedStyle(document.body).backgroundColor);
      if (acc[3] < 1) acc = [1, 1, 1, 1];
      for (const l of layers.reverse()) acc = over(l, acc);
      return acc;
    };
    const opacityOf = (el: Element) => {
      let o = 1;
      for (let e: Element | null = el; e; e = e.parentElement) o *= Number(getComputedStyle(e).opacity);
      return o;
    };
    const exempt = (el: Element) =>
      !!el.closest('[aria-hidden="true"], :disabled, [aria-disabled="true"], .sr-only, svg, .confetti') ||
      // there for the keyboard: it shows when it has the focus
      el.matches('.ui-dialog-close');
    w.__cm = { parse, over, ratio, bgOf, opacityOf, exempt };
  });
}

async function contrastFails(page: Page): Promise<string[]> {
  await addColorMath(page);
  return page.evaluate(() => {
    type CM = {
      parse: (c: string) => [number, number, number, number];
      over: (a: number[], b: number[]) => [number, number, number, number];
      ratio: (a: number[], b: number[]) => number;
      bgOf: (el: Element) => [number, number, number, number];
      opacityOf: (el: Element) => number;
      exempt: (el: Element) => boolean;
    };
    // gentle motion fades colors, and a page's first squares, in 150-180ms: measure where they end
    for (const a of document.getAnimations()) if (a.effect?.getComputedTiming().iterations !== Infinity) a.finish();
    const cm = (window as unknown as { __cm: CM }).__cm;
    const seen = new Set<Element>();
    const out: string[] = [];
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      const el = n.parentElement;
      if (!el || seen.has(el) || !n.textContent?.trim()) continue;
      seen.add(el);
      if (cm.exempt(el)) continue;
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) continue;
      const cs = getComputedStyle(el);
      if (cs.visibility === 'hidden') continue;
      const bg = cm.bgOf(el);
      const fg0 = cm.parse(cs.color);
      const fg = cm.over([fg0[0], fg0[1], fg0[2], fg0[3] * cm.opacityOf(el)], bg);
      const size = parseFloat(cs.fontSize);
      const large = size >= 24 || (size >= 18.66 && Number(cs.fontWeight) >= 700);
      const need = large ? 3 : 4.5;
      const ratio = cm.ratio(fg, bg);
      if (ratio < need)
        out.push(`${ratio.toFixed(2)} < ${String(need)}: "${n.textContent.trim().slice(0, 30)}" (${el.className})`);
    }
    return out;
  });
}

const smallTargets = (page: Page) =>
  page.evaluate(() =>
    [...document.querySelectorAll('body :is(button, a[href], [role="switch"], [role="radio"], input, textarea)')]
      .filter((el) => !el.closest('.board, .sr-only, [aria-hidden="true"]'))
      .map((el) => ({ el, r: el.getBoundingClientRect() }))
      .filter(({ r }) => r.width > 0 && (r.width < 44 - 0.5 || r.height < 44 - 0.5))
      .map(
        ({ el, r }) =>
          `${el.getAttribute('aria-label') ?? el.textContent.trim().slice(0, 24)}: ${String(Math.round(r.width))}x${String(Math.round(r.height))}`,
      ),
  );

/** Tabs through the page: every stop shows a focus ring of 3:1 or more, and the order runs down the page. */
async function focusWalk(page: Page, browser: string): Promise<{ bad: string[]; stops: number }> {
  // Safari's Tab reaches only fields by default; Option+Tab reaches every button and link
  const key = browser === 'webkit' ? 'Alt+Tab' : 'Tab';
  await addColorMath(page);
  await page.evaluate(() => {
    window.scrollTo(0, 0);
    (document.activeElement as HTMLElement | null)?.blur();
  });
  const bad: string[] = [];
  const seen = new Set<string>();
  let stops = 0;
  for (let k = 0; k < 60; k++) {
    await page.keyboard.press(key);
    const res = await page.evaluate(() => {
      type CM = {
        parse: (c: string) => number[];
        ratio: (a: number[], b: number[]) => number;
        bgOf: (el: Element) => number[];
      };
      const cm = (window as unknown as { __cm: CM }).__cm;
      const el = document.activeElement as HTMLElement | null;
      if (!el || el === document.body) return { id: 'body', err: null };
      el.dataset.walk ??= String(Math.random());
      const name = el.getAttribute('aria-label') ?? el.textContent.trim().slice(0, 24);
      const cs = getComputedStyle(el);
      // the board is one stop; its selected square carries the ring
      if (el.closest('.board')) return { id: el.dataset.walk, err: null };
      if (cs.outlineStyle === 'none' || parseFloat(cs.outlineWidth) < 2)
        return { id: el.dataset.walk, err: `${name}: no ring` };
      // a ring drawn inside a square (a board's, Today's, Learn's) is on the square's own color
      const inside = el.matches('.board-cell') || parseFloat(cs.outlineOffset) <= -parseFloat(cs.outlineWidth);
      const r = cm.ratio(cm.parse(cs.outlineColor), cm.bgOf(inside ? el : (el.parentElement ?? el)));
      return { id: el.dataset.walk, err: r < 3 ? `${name}: ring ${r.toFixed(2)}:1` : null };
    });
    if (res.id === 'body' || seen.has(res.id)) break;
    seen.add(res.id);
    stops++;
    if (res.err) bad.push(res.err);
  }
  return { bad, stops };
}

async function noSideScroll(page: Page) {
  const { scroll, client } = await page.evaluate(() => ({
    scroll: document.documentElement.scrollWidth,
    client: document.documentElement.clientWidth,
  }));
  expect(scroll, 'page is wider than the window').toBeLessThanOrEqual(client);
}

/** Scrolled to the bottom, no text or control of the screen sits under the tab pill. */
async function clearOfPill(page: Page) {
  const under = await page.evaluate(() => {
    window.scrollTo(0, document.documentElement.scrollHeight);
    const pill = document.querySelector('nav.tabbar');
    if (!pill || getComputedStyle(pill).display === 'none') return [];
    const p = pill.getBoundingClientRect();
    return [...document.querySelectorAll('#main :is(p, h1, h2, h3, button, a, b, li, textarea, input)')]
      .filter((el) => !el.closest('[aria-hidden="true"], .sr-only'))
      .map((el) => ({ el, r: el.getBoundingClientRect() }))
      .filter(
        ({ r }) => r.width > 0 && r.bottom > p.top + 1 && r.top < p.bottom && r.right > p.left && r.left < p.right,
      )
      .map(({ el }) => el.textContent.trim().slice(0, 30));
  });
  expect(under, 'under the pill').toEqual([]);
}

// ---------------------------------------------------------------- every screen, both themes

const SCREENS: [string, string, Seed][] = [
  ['Welcome', '#/welcome', FRESH],
  ['Start where?', '#/welcome/where', FRESH],
  ['Today, first run', '#/today', WELCOMED],
  ['Today', '#/today', MID],
  // How sudoku works: a board to read, one to tap, a question, notes, the first sudoku
  ['Intro 1', '#/intro/1', WELCOMED],
  ['Intro 2', '#/intro/2', WELCOMED],
  ['Intro 3', '#/intro/3', WELCOMED],
  ['Intro 7', '#/intro/7', WELCOMED],
  ['Intro 10', '#/intro/10', WELCOMED],
  ['Settings', '#/settings', MID],
  ['Back up', '#/settings/backup', MID],
  ['Restore', '#/settings/restore', MID],
  ['About', '#/settings/about', MID],
];

for (const theme of ['light', 'dark'] as const) {
  for (const [name, hash, seed] of SCREENS) {
    test(`${name} (${theme}): fits, contrast, targets, focus`, async ({ page, browserName }) => {
      await open(page, hash, seed, { theme });
      await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
      await noSideScroll(page);
      expect(await contrastFails(page), 'AA contrast').toEqual([]);
      expect(await smallTargets(page), '44px targets').toEqual([]);
      const { bad, stops } = await focusWalk(page, browserName);
      expect(stops, 'Tab stops').toBeGreaterThan(0);
      expect(bad, 'focus rings').toEqual([]);
      if (!isLaptop(page)) {
        await clearOfPill(page);
        // the short phone
        await page.setViewportSize({ width: 375, height: 667 });
        await noSideScroll(page);
        await clearOfPill(page);
      }
    });
  }
}

// ---------------------------------------------------------------- Welcome and the intro

test('Welcome: "Start with the basics" starts How sudoku works; "I know sudoku", then Basics, skips it to Scanning, and Today’s three are open (L2, C3)', async ({
  page,
}) => {
  await open(page, '', FRESH);
  await expect(page).toHaveURL(/#\/welcome$/);
  await page.getByRole('button', { name: 'Start with the basics' }).click();
  await expect(page).toHaveURL(/#\/intro\/1$/);
  await page.goto('./#/welcome');
  await page.getByRole('link', { name: 'I know sudoku' }).click();
  await expect(page).toHaveURL(/#\/welcome\/where$/);
  // a sheet over Welcome: one tap on a level starts there
  const where = page.getByRole('dialog', { name: 'Start where?' });
  await expect(where).toBeVisible();
  await where.getByRole('button', { name: 'Basics' }).click();
  await expect(page).toHaveURL(/#\/learn\/scan/);
  await expect(page.getByRole('heading', { level: 1, name: 'Scanning' })).toBeVisible();
  // no placement test, and Today isn't waiting on the intro
  await page.goto('./#/today');
  await expect(page.getByRole('heading', { name: 'How sudoku works' })).toHaveCount(0);
  await expect(page.locator('.today-list')).toBeVisible();
  await expect(page.locator('.today-next').getByRole('heading', { level: 2, name: 'Scanning' })).toBeVisible();
  await expect(page.locator('.today-next').getByRole('link', { name: /^(Start lesson|Keep watching)$/ })).toBeVisible();
});

test('Start where? (C3): a later level is reached by the check from the level before; a miss starts you there; it closes back to Welcome', async ({
  page,
}) => {
  await open(page, '#/welcome/where', FRESH);
  const where = page.getByRole('dialog', { name: 'Start where?' });
  await expect(where.locator('.ui-row-text')).toHaveText(['Basics', 'Intermediate', 'Advanced', 'Expert']);
  await expect(where.getByText('To skip ahead, pass a short check.')).toBeVisible();
  await where.getByRole('button', { name: 'Intermediate' }).click();
  await expect(page).toHaveURL(/#\/learn\/checkpoint\/basics\/start$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Basics check' })).toBeAttached();
  // close goes back to the choice
  await page.getByRole('button', { name: 'Close the check' }).click();
  await expect(page).toHaveURL(/#\/welcome\/where$/);
  await where.getByRole('button', { name: 'Intermediate' }).click();
  // every answer shown, none right first time: a miss
  await showEvery(page, 4);
  await expect(page.getByRole('heading', { level: 1, name: '0 of 4 right.' })).toBeVisible();
  await expect(page.locator('.round-end-say').getByText('Get 3 to open Intermediate.', { exact: true })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Practice scanning', exact: true })).toHaveAttribute(
    'href',
    '#/learn/scan/practice',
  );
  await expect(page.getByRole('button', { name: 'Try again' })).toBeVisible();
  // a tap outside the sheet, or Escape, goes back to Welcome
  await page.goto('./#/welcome/where');
  await expect(where).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page).toHaveURL(/#\/welcome$/);
  await page.getByRole('link', { name: 'I know sudoku' }).click();
  await expect(where).toBeVisible();
  await page.mouse.click(8, 8);
  await expect(page).toHaveURL(/#\/welcome$/);
});

/** The backup code of what's saved now. */
async function backupCode(page: Page) {
  await page.goto('./#/settings/backup');
  const box = page.getByRole('dialog', { name: 'Your backup code' }).locator('textarea');
  await expect(box).toHaveValue(/^GS1\./);
  return box.inputValue();
}

test('Welcome: a returning player can restore a backup code straight away (hunt B6)', async ({ page }) => {
  await open(page, '#/settings', MID);
  const code = await backupCode(page);
  // a new phone: nothing saved yet, Welcome first
  await page.evaluate(() => {
    localStorage.clear();
  });
  await page.goto('./');
  await expect(page).toHaveURL(/#\/welcome$/);
  // Restore is its own button beside the logo (C3)
  await page.locator('.welcome').getByRole('link', { name: 'Restore progress' }).click();
  const sheet = page.getByRole('dialog', { name: 'Restore progress' });
  await sheet.locator('textarea').fill(code);
  await sheet.getByRole('button', { name: 'Restore', exact: true }).click();
  // nothing to replace on a new phone, so it doesn't ask
  await expect(page).toHaveURL(/#\/today$/);
  // Today shows it: only a screen reader is told
  await expect(page.locator('#app-live')).toHaveText('Progress restored.');
  await expect(page.locator('#root .ui-toast')).toHaveCount(0);
  await page.goto('./');
  await expect(page).not.toHaveURL(/#\/welcome$/);
});

// ---- How sudoku works

const pick = (page: Page, name: string) => page.locator('.teach-foot').getByRole('button', { name, exact: true });
const said = (page: Page) => page.locator('.teach-say > .ask-words .ask-said > *');

test('How sudoku works: Skip goes to Learn, says where it is, and Today moves on', async ({ page }) => {
  await open(page, '#/intro/3', WELCOMED);
  await page.getByRole('button', { name: 'Skip How sudoku works' }).click();
  await expect(page).toHaveURL(/#\/learn$/);
  await expect(page.locator('.ui-toast')).toHaveText('How sudoku works is in Settings.');
  await page.goto('./#/today');
  await expect(page.getByRole('heading', { name: 'How sudoku works' })).toHaveCount(0);
  // opened again from Settings there's nothing left to skip, and Close goes back there, past its own steps
  await page.goto('./#/settings');
  await page.getByRole('link', { name: 'How sudoku works' }).click();
  await expect(page.getByRole('button', { name: 'Skip How sudoku works' })).toHaveCount(0);
  await pick(page, 'Next').click();
  await pick(page, 'Next').click();
  await expect(page).toHaveURL(/#\/intro\/3$/);
  await page.getByRole('button', { name: 'Close How sudoku works' }).click();
  await expect(page).toHaveURL(/#\/settings$/);
});

test('How sudoku works by hand: the grid, the rule, a row, a column, a box, all three, then notes', async ({
  page,
}) => {
  // the next step's numbers are where Next was, and a tap there right after it is a double tap: wait, as a reader does
  const next = async () => {
    await pick(page, 'Next').click();
    await page.waitForTimeout(400);
  };
  await open(page, '#/intro/1', WELCOMED);
  await expect(page.getByRole('img', { name: 'Step 1 of 10' })).toBeVisible();
  await expect(
    page.getByText('A sudoku starts with empty squares. Fill them all and it looks like this.'),
  ).toBeVisible();
  await expect(page.locator('.board-cell:not(:has(.board-digit))')).toHaveCount(0);
  await next();

  // 2: any square shows its row, column and box
  await expect(page.getByText('Every row, column and box gets 1 to 9, once each.').first()).toBeVisible();
  await page.locator('.board-cell[data-i="10"]').click();
  await expect(page.locator('.board-beam:not(.is-off)')).toHaveCount(3);
  await next();

  // 3 to 5: a row, a column, a box, each with one number missing. A wrong one is named, and the number it repeats
  // looks at the square, as in Play (D1)
  for (const [wrong, right, where] of [
    [2, 4, 'row'],
    [5, 3, 'column'],
    [7, 5, 'box'],
  ] as const) {
    const asked = page.getByRole('img', { name: /^Sudoku board\. The pink square is row \d, column \d\.$/ });
    await expect(asked).toBeVisible();
    await expect(page.locator('.board-cell.is-open')).toHaveCount(1);
    await pick(page, String(wrong)).click();
    await expect(said(page)).toHaveText([
      `This ${String(wrong)} is in the same ${where}.`,
      `A ${where} can have only one ${String(wrong)}.`,
    ]);
    const awake = page.locator('.board-cell.is-awake');
    await expect(awake).toHaveCount(1);
    await expect(awake.locator('.board-digit')).toHaveText(String(wrong));
    await expect(awake.locator('.board-eyes')).toHaveCount(1);
    await expect(
      page.getByRole('img', { name: new RegExp(`The ${String(wrong)} it sees is in row \\d, column \\d\\.$`) }),
    ).toBeVisible();
    await pick(page, String(right)).click();
    await expect(said(page).first()).toHaveText(`It’s ${String(right)}.`);
    await expect(page.locator('.board-eyes')).toHaveCount(0);
    // the number buttons have gone: Next has the focus the last one had
    await expect(pick(page, 'Next')).toBeFocused();
    await next();
  }

  // 6: all three at once, with "sees" and what it means (C32)
  await pick(page, '5').click();
  await expect(said(page).first()).toHaveText('This 5 is in the same row.');
  await page.keyboard.press('8');
  await expect(said(page)).toHaveText([
    'It’s 8.',
    'Every other number is already in its row, column or box. We say the square sees them.',
  ]);
  await next();

  // 7: notes. A number before Notes is on says so instead of doing nothing (C25)
  await expect(said(page).first()).toHaveText('Write a note when you’re not sure.');
  await pick(page, '1').click();
  await expect(said(page).first()).toHaveText('Turn on Notes first.');
  await expect(page.locator('.board-cell[data-i="14"] .board-notes')).toHaveCount(0);
  await pick(page, 'Notes').click();
  await expect(pick(page, 'Notes')).toHaveAttribute('aria-pressed', 'true');
  await pick(page, 'Note 1').click();
  await expect(pick(page, 'Note 1')).toHaveAttribute('aria-pressed', 'true');
  await pick(page, 'Note 9').click();
  await expect(said(page).nth(1)).toHaveText('A note is a number the square could be.');
  await expect(page.locator('.board-cell[data-i="14"] .board-notes')).toHaveText('19');
  await next();

  // 8: Notes are still on. Off, then the square beside it can only be 9, and the note 9 goes
  await pick(page, 'Note 9').click();
  await expect(said(page).first()).toHaveText('Turn off Notes first.');
  await pick(page, 'Notes').click();
  await pick(page, '1').click();
  await expect(said(page).first()).toHaveText('This 1 is in the same row.');
  await pick(page, '9').click();
  await expect(said(page)).toHaveText(['It’s 9.', 'The square with your notes sees it, so the note 9 goes.']);
  await next();

  // 9: one note left
  await expect(page.locator('.board-cell[data-i="14"] .board-notes')).toHaveText('1');
  await pick(page, '1').click();
  await expect(said(page)).toHaveText(['It’s 1.', 'Notes help you keep track.']);
  await pick(page, 'Finish a puzzle').click();
  await expect(page.getByRole('grid', { name: 'Your first sudoku' })).toBeVisible();
});

test('How sudoku works keeps its place on a reload; from step 1 it starts again (T19)', async ({ page }) => {
  await open(page, '#/intro/6', WELCOMED);
  await pick(page, '8').click();
  await page.reload();
  await expect(said(page).first()).toHaveText('It’s 8.');
  await pick(page, 'Next').click();
  await pick(page, 'Notes').click();
  await pick(page, 'Note 1').click();
  await page.reload();
  await expect(page.locator('.board-cell[data-i="14"] .board-notes')).toHaveText('1');
  await expect(pick(page, 'Notes')).toHaveAttribute('aria-pressed', 'true');
  // Back shows the step before as it was left
  await page.goto('./#/intro/6');
  await expect(said(page).first()).toHaveText('It’s 8.');
  await page.goto('./#/intro/1');
  await expect(pick(page, 'Next')).toBeVisible();
  await page.goto('./#/intro/6');
  await expect(said(page).first()).toHaveText('What goes in the pink square?');
});

/** The first sudoku's gaps and their numbers. */
const FIRST: readonly (readonly [number, number])[] = [
  [2, 9],
  [13, 4],
  [37, 5],
  [43, 6],
];
async function solveFirst(page: Page) {
  for (const [i, d] of FIRST) {
    await page.locator(`.board-cell[data-i="${String(i)}"]`).click();
    await page.getByRole('button', { name: String(d), exact: true }).click();
  }
}

test('the first sudoku: a wrong number, a hint, then solved: Today moves on', async ({ page }) => {
  await open(page, '#/intro/10', WELCOMED);
  const words = page.locator('.stage-voice:not([aria-hidden]) p');
  await expect(words).toHaveText('Finish this one. Tap a square, then a number.');
  await page.locator('.board-cell[data-i="13"]').click();
  await page.getByRole('button', { name: '9', exact: true }).click();
  await expect(words).toHaveText(/9.*sees? this square\.$/);
  await expect(page.locator('.board-cell.is-awake').first().locator('.board-digit')).toHaveText('9');
  // with a wrong number in, the hint is about that first
  const hint = page.getByRole('toolbar').getByRole('button', { name: /^Hint/ });
  await hint.click();
  await expect(words).toHaveText(/^Fix this first\. .*9/);
  await page.getByRole('button', { name: 'Erase' }).first().click();
  await expect(page.locator('.board-cell.is-wrong')).toHaveCount(0);
  await expect(page.locator('.board-eyes')).toHaveCount(0);
  // then it points, and only the second press says the number
  await hint.click();
  await expect(words).toHaveText(/^This (row|column|box) is missing just one number\.$/);
  await expect(page.locator('.board-beam')).toHaveCount(1);
  await hint.click();
  await expect(words).toHaveText(/^It’s \d: the one number this (row|column|box) is missing\.$/);
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await solveFirst(page);
  // the first solve: no sheet and no scrim; the board goes green, and two ways on take the pad's place
  await expect(page.getByRole('heading', { level: 1, name: 'Solved' })).toBeFocused();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.locator('.board-solved')).toHaveCount(1);
  await expect(page.locator('.number-pad')).toHaveCount(0);
  const vp = page.viewportSize() ?? { width: 402, height: 874 };
  for (const name of ['Start Scanning', 'Today']) {
    const b = await page.getByRole('link', { name, exact: true }).boundingBox();
    expect(b && b.y + b.height, `${name} on screen (D10)`).toBeLessThanOrEqual(vp.height);
  }
  await expect(page.getByRole('link', { name: 'Start Scanning' })).toHaveAttribute('href', /#\/learn\/scan$/);
  await page.getByRole('link', { name: 'Today' }).click();
  await expect(page).toHaveURL(/#\/today$/);
  await expect(page.getByRole('heading', { name: 'How sudoku works' })).toHaveCount(0);
  await expect(page.locator('.board-solved')).toHaveCount(0);
  // opened again: a fresh board (R6 Codex #4)
  await page.goto('./#/intro/10');
  await expect(page.getByRole('grid', { name: 'Your first sudoku' })).toBeVisible();
  await expect(page.locator('.board-cell[data-i="13"] .board-digit')).toHaveCount(0);
  await expect(page.locator('.number-pad')).toBeVisible();
});

test('the first sudoku: a reload keeps the numbers and notes entered so far (T19)', async ({ page }) => {
  await open(page, '#/intro/10', WELCOMED);
  await page.locator('.board-cell[data-i="13"]').click();
  await page.getByRole('button', { name: '4', exact: true }).click();
  await page.locator('.board-cell[data-i="37"]').click();
  await page.getByRole('button', { name: /^Notes/ }).click();
  await page.getByRole('button', { name: 'Note 5', exact: true }).click();
  await page.reload();
  await expect(page.locator('.board-cell[data-i="13"] .board-digit')).toHaveText('4');
  await expect(page.locator('.board-cell[data-i="37"]')).toHaveAttribute('aria-label', /notes 5$/);
});

test('the first sudoku: full, with a wrong number: the line says so, after a reload too, until it’s fixed', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await open(page, '#/intro/10', WELCOMED);
  const words = page.locator('.stage-voice:not([aria-hidden]) p');
  const put = async (i: number, d: number) => {
    await page.locator(`.board-cell[data-i="${String(i)}"]`).click();
    await page.getByRole('button', { name: String(d), exact: true }).click();
  };
  await put(2, 4);
  for (const [i, d] of FIRST.slice(1)) {
    await expect(page.getByText('One of your numbers')).toHaveCount(0);
    await put(i, d);
  }
  await expect(words).toHaveText('One of your numbers isn’t right.');
  await expect(page.locator('#app-live')).toContainText('One of your numbers isn’t right.');
  await expect(page.locator('.board-cell.is-wrong')).toHaveCount(1);
  await page.reload();
  await expect(words).toHaveText('One of your numbers isn’t right.');
  // a right number picked says nothing of its own; the wrong one says why
  await page.locator('.board-cell[data-i="13"]').click();
  await expect(words).toHaveText('One of your numbers isn’t right.');
  await page.locator('.board-cell[data-i="2"]').click();
  await expect(words).toHaveText(/4.*sees? this square\.$|^Not 4\./);
  // put right, it's solved
  await page.getByRole('button', { name: 'Erase' }).first().click();
  await expect(words).toHaveCount(0);
  await page.getByRole('button', { name: '9', exact: true }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Solved' })).toBeVisible();
});

test('the first sudoku: a right number puts the square down; the next tap is yours to make (E6)', async ({ page }) => {
  await open(page, '#/intro/10', WELCOMED, { motion: true });
  await page.locator('.board-cell[data-i="13"]').click();
  await page.getByRole('button', { name: '4', exact: true }).click();
  await expect(page.locator('.board-cell[data-i="13"]')).not.toHaveClass(/is-sel/);
  await page.locator('.board-cell[data-i="37"]').click();
  await page.waitForTimeout(700);
  await expect(page.locator('.board-cell[data-i="37"]')).toHaveClass(/is-sel/);
  await expect(page.locator('.board-cell.is-sel')).toHaveCount(1);
});

test('the first sudoku, solved with motion on: the board goes green outward from the last square, as in Play (R6 Codex #8)', async ({
  page,
}) => {
  await open(page, '#/intro/10', WELCOMED, { motion: true });
  await solveFirst(page);
  const at = (i: number) =>
    page.locator(`.board-solved .board-cell[data-i="${String(i)}"]`).evaluate((e) => {
      const cs = getComputedStyle(e, '::after');
      return { name: cs.animationName, delay: parseFloat(cs.animationDelay) };
    });
  const [near, far] = [await at(42), await at(72)];
  expect(near.name).toBe('board-tile');
  expect(far.name).toBe('board-tile');
  expect(far.delay).toBeGreaterThan(near.delay);
});

// ---------------------------------------------------------------- Today

test('Today: the run of days, what’s next with its picture, its parts and one button, then the rest', async ({
  page,
}) => {
  await open(page, '#/today', MID);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Day 3');
  await expect(page.locator('.today-num')).toHaveText(['1', '2', '3']);
  await expect(page.locator('.today-sq.is-done')).toHaveCount(3);
  const next = page.locator('.today-next');
  await expect(next.getByRole('heading', { level: 2, name: 'Elimination' })).toBeVisible();
  await expect(next.locator('.skill-pic')).toBeVisible();
  await expect(next.locator('.ui-parts li')).toHaveText([/^Watch/, /^Practice/, /^Use it/]);
  // the button says what's left and opens that step (A13, C10)
  await expect(next.getByRole('link', { name: 'Practice' })).toHaveAttribute('href', '#/learn/elim/practice');
  await expect(page.locator('.today-list .ui-item')).toHaveText(['Puzzle of the day', 'Easy puzzle']);
  await expect(page.locator('.today-board')).toHaveCount(0);
});

test('Today, first run: day 1, and one thing to do, the rules', async ({ page }) => {
  await open(page, '#/today', WELCOMED);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Day 1');
  await expect(page.locator('.today-sq')).toHaveCount(3);
  await expect(page.locator('.today-sq.is-later')).toHaveCount(2);
  await expect(page.getByRole('heading', { level: 2, name: 'How sudoku works' })).toBeVisible();
  await expect(page.locator('.today-list')).toHaveCount(0);
  // today's square goes to the same place as the button
  await expect(page.locator('.today-sq.is-open')).toHaveAttribute('href', '#/intro/1');
  await page.getByRole('link', { name: 'Start lesson' }).click();
  await expect(page).toHaveURL(/#\/intro\/1$/);
});

/** This many days in a row, today too, with everything on Today's list done. */
const dayDone = (days: number): Seed => ({
  ...MID,
  days: Array.from({ length: days }, (_, i) => day(i)).reverse(),
  streak: {
    days: Array.from({ length: days }, (_, i) => day(i)).reverse(),
    did: { [day(0)]: ['play', 'lesson'] },
  },
});
for (const days of [9, 38, 100, 388])
  test(`Today, day ${String(days)}: the real number fits its square at every size (F3)`, async ({ page }) => {
    test.skip(isLaptop(page), 'the sizes are set here: once is enough');
    await open(page, '#/today', dayDone(days));
    await expect(page.locator('.today-num').last()).toHaveText(String(days));
    for (const [w, h] of [
      [320, 568],
      [375, 667],
      [402, 812],
      [844, 390],
      [1280, 800],
    ] as const) {
      await page.setViewportSize({ width: w, height: h });
      const over = await page.locator('.today-num').evaluateAll(
        (all) =>
          all.filter((e) => {
            const [n, sq] = [e.getBoundingClientRect(), (e.parentElement ?? e).getBoundingClientRect()];
            return n.left < sq.left + 4 || n.right > sq.right - 4 || n.top < sq.top || n.bottom > sq.bottom;
          }).length,
      );
      expect(over, `${String(w)}x${String(h)}`).toBe(0);
    }
  });
test('Today: nothing moves once the day is done: the title stays (F8)', async ({ page }) => {
  const did = dayDone(5) as { streak: { days: string[] } };
  await open(page, '#/today', { ...did, streak: { days: did.streak.days.slice(0, -1), did: {} } });
  const top = (p: Page) => p.locator('.today-row').evaluate((e) => e.getBoundingClientRect().bottom);
  await expect(page.locator('.today-sq.is-open')).toHaveCount(1);
  const before = await top(page);
  const later = await page.context().newPage();
  await open(later, '#/today', did);
  await expect(later.locator('.today-sq.is-open')).toHaveCount(0);
  expect(await top(later)).toBe(before);
});
for (const [days, filled, boards, numbers] of [
  [3, 3, 0, ['1', '2', '3']],
  [81, 81, 0, ['79', '80', '81']],
  [82, 1, 1, ['80', '81', '82']],
] as const)
  test(`Today, day ${String(days)} all done: nothing is left open, and the run is a board of days`, async ({
    page,
  }) => {
    await open(page, '#/today', dayDone(days));
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(`Day ${String(days)}`);
    await expect(page.locator('.today-num')).toHaveText([...numbers]);
    await expect(page.locator('.today-board > i')).toHaveCount(81);
    await expect(page.locator('.today-board > .is-on')).toHaveCount(filled);
    await expect(page.locator('.today-boards > i')).toHaveCount(boards);
    // no pink: no open day, no main button
    await expect(page.locator('.today-sq.is-open, .today .ui-btn')).toHaveCount(0);
    // what's next is the first row
    await expect(page.locator('.today-list .ui-item').first()).toHaveText('Elimination');
  });

// C21: "An easy puzzle" opened Play's setup form, one more tap than it promised
test('Today: the puzzle item opens the puzzle itself, and picks it up again later', async ({ page }) => {
  await open(page, '#/today', MID);
  const list = page.getByRole('navigation', { name: 'More for today' });
  await list.getByRole('button', { name: 'Easy puzzle' }).click();
  await expect(page).toHaveURL(/#\/play\/game$/);
  await expect(page.locator('.board-cell').first()).toBeVisible();
  await expect(page.locator('.play-paused')).toHaveCount(0);
  await expect(page.locator('.play-column')).toHaveCount(0);
  await page.goto('./#/today');
  await list.getByRole('button', { name: 'Easy puzzle', exact: true }).click();
  await expect(page).toHaveURL(/#\/play\/game$/);
  await expect(page.locator('.play-paused')).toHaveCount(0);
});

// B13: an open Today kept yesterday's date past midnight until a reload
test('Today: an open Today moves to the new day at midnight, and when the app comes back to the front', async ({
  page,
}) => {
  await page.clock.install({ time: new Date(2026, 11, 14, 23, 59, 30) });
  await open(page, '#/today', MID);
  const title = page.getByRole('heading', { level: 1 });
  // nothing done these days, so it's day 1 on each: the squares name the days to come
  const names = page.locator('.today-name');
  await expect(title).toHaveText('Day 1');
  await expect(names).toHaveText(['Today', 'Tuesday', 'Wednesday']);
  await page.clock.fastForward('01:30');
  await expect(names).toHaveText(['Today', 'Wednesday', 'Thursday']);
  // asleep in the background over the next midnight (no timer ran): back to the front, it's the new day
  await page.clock.setSystemTime(new Date(2026, 11, 16, 7, 0, 0));
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await expect(names).toHaveText(['Today', 'Thursday', 'Friday']);
});

// ---------------------------------------------------------------- Settings

test('Settings: switches save, and theme is a radio group', async ({ page }) => {
  await open(page, '#/settings', MID);
  const shapes = page.getByRole('switch', { name: 'Color-blind shapes' });
  await expect(shapes).toHaveAttribute('aria-checked', 'false');
  await shapes.click();
  await expect(shapes).toHaveAttribute('aria-checked', 'true');
  const motion = page.getByRole('switch', { name: 'Motion' });
  await page.reload();
  await expect(page.getByRole('switch', { name: 'Color-blind shapes' })).toHaveAttribute('aria-checked', 'true');
  await expect(page.getByText(/numbers left/i)).toHaveCount(0);
  await expect(page.getByRole('radio', { name: 'Auto' })).toBeVisible();
  await expect(motion).toBeVisible();
  await expect(page.getByRole('link', { name: /Send feedback/ })).toHaveAttribute('target', '_blank');
  await page.getByRole('link', { name: /How sudoku works/ }).click();
  await expect(page).toHaveURL(/#\/intro\/1$/);
});

test('Settings: Bigger text, Note style and row/column/box highlighting are back, and they work (hunt B5)', async ({
  page,
}) => {
  await open(page, '#/settings', MID);
  const bodySize = () => page.evaluate(() => parseFloat(getComputedStyle(document.body).fontSize));
  const before = await bodySize();
  const bigger = page.getByRole('switch', { name: 'Bigger text' });
  await expect(bigger).toHaveAttribute('aria-checked', 'false');
  await bigger.click();
  await expect(page.locator('html')).toHaveAttribute('data-text', 'bigger');
  expect(await bodySize()).toBeGreaterThan(before);
  // note style: full notes or corner and center notes; Auto-notes only works with full notes
  await expect(page.getByRole('radio', { name: 'Full', exact: true })).toHaveAttribute('aria-checked', 'true');
  await page.getByRole('radio', { name: 'Corner and center' }).click();
  await expect(page.getByRole('switch', { name: 'Auto-notes' })).toBeDisabled();
  const peers = page.getByRole('switch', { name: 'Highlight row, column and box' });
  await expect(peers).toHaveAttribute('aria-checked', 'true');
  await peers.click();
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-text', 'bigger');
  await expect(page.getByRole('radio', { name: 'Corner and center' })).toHaveAttribute('aria-checked', 'true');
  await expect(page.getByRole('switch', { name: 'Highlight row, column and box' })).toHaveAttribute(
    'aria-checked',
    'false',
  );
  // in Play: the corner and center tools, and no peer tint
  await page.goto('./#/play');
  await page.getByRole('button', { name: 'Start an Easy puzzle' }).click();
  await expect(page.getByRole('button', { name: /Corner/ })).toBeVisible();
  await page.getByRole('grid', { name: 'Sudoku board' }).locator('.board-cell:not(.is-given)').first().click();
  await expect(page.locator('.board-cell.is-peer')).toHaveCount(0);
});

test.describe('Bigger text (hunt B5): no screen scrolls sideways and no text is cut off', () => {
  test.use({ viewport: { width: 375, height: 667 } });
  for (const route of [
    '#/today',
    '#/learn',
    '#/settings',
    '#/learn/xwing/watch',
    '#/learn/scan/useit',
    '#/play',
    '#/welcome',
    '#/welcome/where',
    '#/settings/restore',
    '#/settings/backup',
    '#/intro/2',
    '#/intro/7',
    '#/intro/8',
  ])
    test(route, async ({ page }) => {
      await open(page, route, MID);
      await page.evaluate(() => {
        document.documentElement.dataset.text = 'bigger';
      });
      await page.evaluate(async () => {
        await document.fonts.ready;
        await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      });
      const bad = await page.evaluate(() => {
        const out: string[] = [];
        if (document.documentElement.scrollWidth > document.documentElement.clientWidth)
          out.push('page scrolls sideways');
        for (const el of document.querySelectorAll<HTMLElement>('main *')) {
          const cs = getComputedStyle(el);
          if (!el.textContent.trim() || el.closest('.sr-only, .board, svg') || cs.display === 'none') continue;
          const clips = /hidden|clip/.test(cs.overflowX + cs.overflowY) || cs.textOverflow === 'ellipsis';
          if (clips && (el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 2))
            out.push(`${el.className || el.tagName}: ${el.textContent.trim().slice(0, 40)}`);
        }
        return out;
      });
      expect(bad).toEqual([]);
    });
});

test.describe('About on an iPhone browser', () => {
  test.use({
    userAgent:
      'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1',
  });
  test('says how to install: Share, then Add to Home Screen (hunt B8)', async ({ page }) => {
    await open(page, '#/settings/about', MID);
    await expect(page.getByText('Install the app')).toBeVisible();
    await expect(page.getByText('Tap Share, then Add to Home Screen.')).toBeVisible();
  });
});

test('About on a laptop browser: no iPhone install steps', async ({ page }) => {
  await open(page, '#/settings/about', MID);
  await expect(page.getByRole('heading', { level: 1, name: 'Hi, I’m Davelle.' })).toBeVisible();
  await expect(page.getByText('Install the app')).toHaveCount(0);
});

test('motion off: the switch stills the app', async ({ page }) => {
  await open(page, '#/settings', MID, { motion: true });
  await page.getByRole('switch', { name: 'Motion' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-motion', 'off');
  await page.goto('./#/intro/1');
  await expect(page.locator('.intro-fill')).toBeVisible();
  const running = await page.evaluate(
    () =>
      document
        .getAnimations()
        .filter((a) => a.playState === 'running' && !(a.effect?.getComputedTiming().duration === 0)).length,
  );
  expect(running).toBe(0);
});

test('Back up: one tap copies the code and says so; where it can’t copy, the code is there to copy by hand', async ({
  page,
  browserName,
}) => {
  test.skip(browserName !== 'chromium', 'clipboard permission is Chromium-only in Playwright');
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  await open(page, '#/settings', MID);
  await page.getByRole('button', { name: 'Back up' }).click();
  await expect(page.locator('#root .ui-toast')).toHaveText('Backup code copied. Keep it safe.');
  await expect(page).toHaveURL(/#\/settings$/);
  const clip = await page.evaluate(() => navigator.clipboard.readText());
  expect(clip).toMatch(/^GS1\./);
  // the phone says no: the sheet with the code
  await page.evaluate(() => {
    navigator.clipboard.writeText = () => Promise.reject(new Error('no'));
  });
  await page.getByRole('button', { name: 'Back up' }).click();
  const sheet = page.getByRole('dialog', { name: 'Your backup code' });
  await expect(sheet.locator('textarea')).toHaveValue(clip);
  await sheet.getByRole('button', { name: 'Close' }).click();
  await expect(page).toHaveURL(/#\/settings$/);
});

const NEWER = 'GS0.' + Buffer.from(JSON.stringify({ v: 99, lessons: {} })).toString('base64url');

test('Restore: empty, bad and newer codes each say so; nothing changes', async ({ page }) => {
  await open(page, '#/settings/restore', MID);
  const go = page.getByRole('button', { name: 'Restore', exact: true });
  await go.click();
  await expect(page.getByRole('alert')).toHaveText('Paste a backup code first.');
  await page.locator('textarea').fill('GS1-7KQ2-M9XA');
  await go.click();
  await expect(page.getByRole('alert')).toHaveText('That code doesn’t work. Check that you copied all of it.');
  // one error, under the field (D12)
  await expect(page.getByText(/went missing|doesn’t work/)).toHaveCount(1);
  await expect(page.locator('textarea')).toHaveAttribute('aria-invalid', 'true');
  await page.locator('textarea').fill(NEWER);
  await go.click();
  await expect(page.getByRole('alert')).toHaveText(
    'This code is from a newer Gridschool. Close and reopen the app to update it, then try again.',
  );
  await expect(page.getByText(/ahead of this app|newer Gridschool/)).toHaveCount(1);
});

test('Restore: asks first, then Today with the code’s progress', async ({ page }) => {
  await open(page, '#/settings', MID);
  const code = await backupCode(page);
  await page.goto('./#/settings/restore');
  await page.locator('textarea').fill(code);
  await page.getByRole('button', { name: 'Restore', exact: true }).click();
  const ask = page.getByRole('dialog', { name: 'Replace your progress?' });
  await expect(ask).toBeVisible();
  // a plain Cancel goes back to the code field, with the code and this phone's progress kept (review2 #5)
  const before = await page.evaluate(() => localStorage.getItem('gsnext.save'));
  await ask.getByRole('button', { name: 'Cancel', exact: true }).click();
  await expect(ask).toBeHidden();
  await expect(page.locator('textarea')).toHaveValue(code);
  await expect(page).toHaveURL(/#\/settings\/restore$/);
  expect(await page.evaluate(() => localStorage.getItem('gsnext.save'))).toBe(before);
  await page.getByRole('button', { name: 'Restore', exact: true }).click();
  await expect(ask).toBeVisible();
  await ask.getByRole('button', { name: 'Yes, replace' }).click();
  await expect(page).toHaveURL(/#\/today$/);
  // Today shows it: only a screen reader is told
  await expect(page.locator('#app-live')).toHaveText('Progress restored.');
  await expect(page.locator('#root .ui-toast')).toHaveCount(0);
  await expect(page.locator('.today-next').getByRole('heading', { level: 2, name: 'Elimination' })).toBeVisible();
});

test('Restore asks with what changes, and the sheet fits a phone held sideways (review 4, A9)', async ({ page }) => {
  await page.setViewportSize({ width: 874, height: 402 });
  await open(page, '#/settings/restore', MID);
  const code = 'GS0.' + Buffer.from(JSON.stringify({ v: 7, lessons: { scan: { seen: true } } })).toString('base64url');
  await page.locator('textarea').fill(code);
  await page.getByRole('button', { name: 'Restore', exact: true }).click();
  const ask = page.getByRole('dialog', { name: 'Replace your progress?' });
  await expect(ask).toBeVisible();
  await expect(ask.locator('.restore-swap li').first()).toContainText('Skills mastered');
  await expect(ask.locator('.restore-swap li').first()).toContainText('→ 0');
  const sheet = await ask.boundingBox();
  const cancel = await ask.getByRole('button', { name: 'Cancel', exact: true }).boundingBox();
  expect(sheet && sheet.y).toBeGreaterThanOrEqual(0);
  expect(cancel && cancel.y + cancel.height).toBeLessThanOrEqual(402 - 40);
});

/** Kite's first warm-up step, answered nothing yet, as the warm-up saves it */
function kiteWarmStep() {
  const task = buildLearnTask(tIndex('kite') as never, 1);
  if (!task) throw new Error('no warm-up step');
  return saveWarmStep(task, 1);
}

for (const [w, h] of [
  [874, 402],
  [568, 320],
  [320, 568],
  [375, 667],
] as const)
  for (const theme of ['light', 'dark'] as const)
    test(`Restore's question with every count changed fits ${String(w)}x${String(h)} ${theme}: rows inside the sheet, Cancel reachable (Codex R1 #11)`, async ({
      page,
    }) => {
      await page.setViewportSize({ width: w, height: h });
      await open(page, '#/settings/restore', MID, { theme });
      const code =
        'GS0.' +
        Buffer.from(
          JSON.stringify({
            v: 7,
            lessons: { scan: { seen: true } },
            stats: { solved: [1234, 0, 0, 0], best: [null, null, null, null] },
            // a real warm-up step (an empty one carries nothing: Restore leaves it out, Codex R1-lite #3)
            learnSessions: { 'warm:kite': { steps: { 1: kiteWarmStep() } } },
          }),
        ).toString('base64url');
      await page.locator('textarea').fill(code);
      await page.getByRole('button', { name: 'Restore', exact: true }).click();
      const ask = page.getByRole('dialog', { name: 'Replace your progress?' });
      await expect(ask).toBeVisible();
      const rows = ask.locator('.restore-swap li');
      await expect(rows).toHaveCount(5);
      await expect(rows.filter({ hasText: 'Puzzles solved' })).toContainText('0 → 1234');
      const sheet = await ask.boundingBox();
      if (!sheet) throw new Error('no sheet');
      expect(sheet.y).toBeGreaterThanOrEqual(0);
      for (const box of await Promise.all(
        (await ask.locator('.restore-swap li, .restore-swap b').all()).map((r) => r.boundingBox()),
      )) {
        if (!box) throw new Error('a row has no box');
        expect(box.x).toBeGreaterThanOrEqual(sheet.x);
        expect(box.x + box.width).toBeLessThanOrEqual(sheet.x + sheet.width);
      }
      // nothing scrolls sideways
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(w);
      // Cancel can be reached (scrolled to, if the sheet is taller than the screen) and tapped
      const cancel = ask.getByRole('button', { name: 'Cancel', exact: true });
      await cancel.scrollIntoViewIfNeeded();
      const c = await cancel.boundingBox();
      expect(c && c.y).toBeGreaterThanOrEqual(0);
      expect(c && c.y + c.height).toBeLessThanOrEqual(h);
      await cancel.click();
      await expect(ask).toBeHidden();
    });

test('About: the maker’s note; Start over is in Settings under Your progress (C36), asks first, then opens Welcome', async ({
  page,
}) => {
  await open(page, '#/settings/about', MID);
  await expect(page.getByRole('heading', { level: 1, name: 'Hi, I’m Davelle.' })).toBeVisible();
  await expect(page.getByText(/^I’m a college senior\. Gridschool started as a project/)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Erase all progress' })).toHaveCount(0);
  await page.goto('./#/settings');
  // the last row under Your progress, after Back up and Restore
  const progress = page.locator('h2.settings-h', { hasText: 'Your progress' }).locator('xpath=following-sibling::*[1]');
  await expect(progress.locator('.ui-row-text')).toHaveText(['Back up', 'Restore', 'Erase all progress']);
  await page.getByRole('button', { name: 'Erase all progress' }).click();
  const ask = page.getByRole('dialog', { name: 'Erase all progress?' });
  await expect(ask).toBeVisible();
  // a plain Cancel leaves everything as it was (T20)
  await ask.getByRole('button', { name: 'Cancel', exact: true }).click();
  await expect(ask).toBeHidden();
  await expect(page).toHaveURL(/#\/settings$/);
  await page.getByRole('button', { name: 'Erase all progress' }).click();
  await ask.getByRole('button', { name: 'Erase everything' }).click();
  await expect(page).toHaveURL(/#\/welcome$/);
  // the visible toast (the same words also go to the screen-reader live region, #app-live, outside #root)
  await expect(page.locator('#root').getByText('All progress erased.')).toBeVisible();
  await page.goto('./#/today');
  await expect(page.getByRole('heading', { level: 1, name: 'Day 1' })).toBeVisible();
});

test('Settings: Start over with the old app’s copy refused erases here and says the save failed, not “Fresh start!” (Codex re-review #6)', async ({
  page,
}) => {
  await open(page, '#/settings', MID);
  await page.evaluate(() => {
    const proto = Storage.prototype;
    const set = Object.getOwnPropertyDescriptor(proto, 'setItem')?.value as (k: string, v: string) => void;
    proto.setItem = function (this: Storage, k: string, v: string) {
      if (k === 'stillgrid-training') throw new DOMException('full', 'QuotaExceededError');
      set.call(this, k, v);
    };
  });
  await page.getByRole('button', { name: 'Erase all progress' }).click();
  await page
    .getByRole('dialog', { name: 'Erase all progress?' })
    .getByRole('button', { name: 'Erase everything' })
    .click();
  await expect(page).toHaveURL(/#\/welcome$/);
  await expect(page.locator('#root .ui-toast')).toHaveText(
    'Couldn’t save on this device. Your progress is kept while this tab is open.',
  );
  await expect(page.locator('#root').getByText('All progress erased.')).toHaveCount(0);
});

// ---------------------------------------------------------------- app-wide states

async function secondTab(browser: Browser, page: Page) {
  const other = await page.context().newPage();
  await other.goto(page.url().replace(/#.*/, '#/today'));
  return { other, browser };
}

test('another tab: the older one shows "open in another tab" and can take over', async ({ page, browser }) => {
  await open(page, '#/today', MID);
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  const { other } = await secondTab(browser, page);
  await expect(other.locator('#screen-title')).toBeAttached();
  // one of the two tabs writes; the other one says so
  const cover = (p: Page) => p.getByRole('dialog', { name: 'Gridschool is open in another tab.' });
  await expect.poll(async () => (await cover(page).count()) + (await cover(other).count()), { timeout: 8000 }).toBe(1);
  const blocked = (await cover(page).count()) ? page : other;
  await blocked.getByRole('button', { name: 'Use this tab' }).click();
  await expect(cover(blocked)).toHaveCount(0);
  await other.close();
});

test('offline: a calm banner on Today, Learn and Settings', async ({ page, context }) => {
  await open(page, '#/today', MID);
  // offline works once the screens' code is saved: the worker controls the page (CI is slow to get there)
  await page.waitForFunction(() => !!navigator.serviceWorker.controller, null, { timeout: 15_000 });
  await context.setOffline(true);
  await expect(page.getByText('Offline', { exact: true })).toBeVisible();
  await page.goto('./#/settings');
  await expect(page.getByText(/^Offline$/)).toBeVisible();
  await context.setOffline(false);
  await expect(page.getByText(/^Offline$/)).toHaveCount(0);
});

test('offline, held sideways: the note is beside Today’s days, which still fit the screen', async ({
  page,
  context,
}) => {
  await page.setViewportSize({ width: 874, height: 402 });
  await open(page, '#/today', MID);
  // as above: offline only once the app is saved for it
  await page.waitForFunction(() => !!navigator.serviceWorker.controller, null, { timeout: 15_000 });
  await context.setOffline(true);
  await expect(page.getByText(/^Offline$/)).toBeVisible();
  const days = await page.locator('.today-row').boundingBox();
  const note = await page.locator('.state-note').boundingBox();
  expect((days?.y ?? 999) + (days?.height ?? 999)).toBeLessThanOrEqual(402);
  expect(note?.x ?? 0).toBeGreaterThanOrEqual((days?.x ?? 0) + (days?.width ?? 999));
  await context.setOffline(false);
});

test('offline before a screen’s code arrived: it waits and opens when back online, no error screen (CI 12/9)', async ({
  page,
  context,
}) => {
  // the Settings code can't arrive (as offline with no saved copy yet), so opening Settings has to wait
  await context.route(/SettingsScreen-[^/]*\.js$/, (r) => r.abort('internetdisconnected'));
  await open(page, '#/today', MID);
  await context.setOffline(true);
  await page.goto('./#/settings');
  await expect(page.getByText(/^Offline$/)).toBeVisible();
  await page.waitForTimeout(500);
  await expect(page.getByText(/Something went wrong|LOAD-/)).toHaveCount(0);
  await context.unroute(/SettingsScreen-[^/]*\.js$/);
  await context.setOffline(false);
  await expect(page.getByRole('heading', { level: 1, name: 'Settings' })).toBeVisible();
  // the browser logs each refused file; nothing else may fail
  const errs = (page as Page & { errors: string[] }).errors;
  const rest = errs.filter((e) => !/Failed to load resource/.test(e));
  errs.length = 0;
  errs.push(...rest);
});

test('keys: T, L and P switch tabs, not while typing', async ({ page }) => {
  test.skip(!isLaptop(page), 'laptops');
  await open(page, '#/today', MID);
  await page.keyboard.press('l');
  await expect(page).toHaveURL(/#\/learn$/);
  await page.keyboard.press('t');
  await expect(page).toHaveURL(/#\/today$/);
  await page.goto('./#/settings/restore');
  await page.locator('textarea').focus();
  await page.keyboard.press('p');
  await expect(page).toHaveURL(/#\/settings\/restore$/);
});

// ---------------------------------------------------------------- phones held sideways (board screens)

for (const step of [1, 2, 6, 7, 10]) {
  test(`intro ${String(step)} sideways (874x402): the board and the keys fit beside each other`, async ({ page }) => {
    test.skip(isLaptop(page), 'phones');
    await page.setViewportSize({ width: 874, height: 402 });
    await open(page, `#/intro/${String(step)}`, WELCOMED, { theme: 'dark' });
    await noSideScroll(page);
    const board = await page.locator('.board').first().boundingBox();
    expect(board).toBeTruthy();
    if (!board) return;
    expect(board.y + board.height, 'board fits the height').toBeLessThanOrEqual(402 + 1);
    expect(board.x).toBeGreaterThanOrEqual(0);
    const keys = page.locator('.number-pad-key, .teach-foot .ui-btn');
    if (await keys.count()) {
      const last = await keys.last().boundingBox();
      expect(last && last.y + last.height <= 402 + 1, 'keys fit the height').toBe(true);
      expect(last && last.x >= board.x + board.width, 'keys sit beside the board').toBe(true);
    }
    expect(await contrastFails(page), 'AA contrast').toEqual([]);
    expect(await smallTargets(page), '44px targets').toEqual([]);
  });
}

test('Settings at 375 (design review P10): "Auto" stays on one line in the theme switch', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 667 });
  await open(page, '#/settings', MID);
  const opt = page.getByRole('radio', { name: 'Auto' });
  const h = await opt.evaluate((e) => {
    const r = document.createRange();
    r.selectNodeContents(e);
    return r.getClientRects().length;
  });
  expect(h).toBe(1);
});

test('Restore (design review P8): one pink ring on a bad code', async ({ page }) => {
  await open(page, '#/settings/restore', MID);
  const field = page.locator('textarea');
  await field.fill('not a code');
  await page.getByRole('button', { name: 'Restore', exact: true }).click();
  await expect(field).toHaveAttribute('aria-invalid', 'true');
  await field.focus();
  await page.keyboard.press('End');
  const ring = await field.evaluate((e) => {
    const cs = getComputedStyle(e);
    const probe = document.createElement('i');
    probe.style.color = 'var(--open)';
    document.body.append(probe);
    return { outline: cs.outlineColor, shadow: cs.boxShadow, pink: getComputedStyle(probe).color };
  });
  expect(ring.outline).toBe(ring.pink);
  expect(ring.shadow).toBe('none');
});

test('Header top (design review P11): the first header button sits where its screen puts it: Settings, About, a question and the intro', async ({
  page,
}) => {
  test.skip((page.viewportSize()?.width ?? 0) >= 900, 'phones: the laptop has its own top bar');
  for (const [route, top, left] of [
    ['#/settings', 8, null],
    ['#/settings/about', 11, null],
    // a question's Close is 48px, in the middle of its 54px top row, 6px from the side
    ['#/learn/swordfish/practice', 3, 6],
    ['#/learn/checkpoint/basics', 3, 6],
    ['#/intro/2', 3, 6],
  ] as const) {
    await open(page, route, route.includes('intro') ? WELCOMED : MID);
    const btn = page.locator(':is(.screen-header, .ui-stage-top) .icon-btn').first();
    await expect(btn).toBeVisible();
    const box = await btn.boundingBox();
    expect(Math.round(box?.y ?? -1), route).toBe(top);
    if (left !== null) expect(Math.round(box?.x ?? -1), route).toBe(left);
  }
});

// re-check N5: the owner's bar is "no cut-offs", so on a short phone Welcome and every step of How sudoku works fit with
// no scroll, and what's under the board is whole
for (const [w, h] of [
  [320, 568],
  [375, 667],
] as const)
  for (const theme of ['light', 'dark'] as const)
    test(`${String(w)}x${String(h)} ${theme}: Welcome and How sudoku works fit with nothing cut (N5, B7, B17)`, async ({
      page,
    }) => {
      await page.setViewportSize({ width: w, height: h });
      const fits = async (what: string) => {
        const m = await page.evaluate(() => {
          const low = [...document.querySelectorAll('.welcome-go > *, .teach-foot button, .number-pad-key')];
          const say = document.querySelector('.teach-say > .ask-words');
          const top = document.querySelector('.ui-stage-top');
          const board = document.querySelector('.board');
          return {
            scroll: document.documentElement.scrollHeight - innerHeight,
            bottom: Math.max(...low.map((e) => e.getBoundingClientRect().bottom)),
            small: low.filter((e) => e.getBoundingClientRect().height < 44).length,
            under:
              board &&
              Math.min(...low.map((e) => e.getBoundingClientRect().top)) - board.getBoundingClientRect().bottom,
            say:
              say && top && board
                ? [
                    say.getBoundingClientRect().top - top.getBoundingClientRect().bottom,
                    board.getBoundingClientRect().top - say.getBoundingClientRect().bottom,
                  ]
                : [0, 0],
          };
        });
        expect(m.scroll, `${what}: no scroll`).toBeLessThanOrEqual(0);
        expect(m.bottom, `${what}: the buttons are on screen`).toBeLessThanOrEqual(h);
        expect(m.small, `${what}: 44px buttons`).toBe(0);
        expect(m.under, `${what}: nothing over the board`).toBeGreaterThanOrEqual(0);
        expect(Math.min(...m.say), `${what}: the words fit in the green`).toBeGreaterThanOrEqual(-1);
      };
      await open(page, '#/welcome', FRESH, { theme });
      await fits('Welcome');
      await page.getByRole('button', { name: 'Start with the basics' }).click();
      await expect(page.locator('.intro-fill')).toBeVisible();
      await fits('step 1');
      await pick(page, 'Next').click();
      await fits('step 2');
      await pick(page, 'Next').click();
      for (const [step, wrong, right] of [
        [3, '2', '4'],
        [4, '5', '3'],
        [5, '7', '5'],
        [6, '5', '8'],
      ] as const) {
        await fits(`step ${String(step)}`);
        await pick(page, wrong).click();
        await fits(`step ${String(step)}, wrong`);
        await pick(page, right).click();
        await fits(`step ${String(step)}, right`);
        await pick(page, 'Next').click();
      }
      await fits('step 7');
      await pick(page, 'Notes').click();
      await fits('step 7, Notes on');
      await pick(page, 'Note 1').click();
      await pick(page, 'Note 9').click();
      await fits('step 7, done');
      await pick(page, 'Next').click();
      await fits('step 8');
      await pick(page, 'Notes').click();
      await pick(page, '9').click();
      await fits('step 8, right');
      await pick(page, 'Next').click();
      await fits('step 9');
      await pick(page, '1').click();
      await pick(page, 'Finish a puzzle').click();
      await expect(page.locator('.number-pad-key')).toHaveCount(10);
      await fits('the first sudoku');
    });

test.describe('Learn loading', () => {
  // the screen's code must come over the network, not from the service worker's copy
  test.use({ serviceWorkers: 'block' });
  test('Learn loading: it says so, then the list', async ({ page, context }) => {
    let release: () => void = () => undefined;
    const held = new Promise<void>((r) => {
      release = r;
    });
    await context.route(/LearnScreen-[^/]*\.js$/, async (r) => {
      await held;
      await r.continue();
    });
    await open(page, '#/today', MID);
    await page.evaluate(() => {
      window.location.hash = '#/learn';
    });
    await expect(page.locator('.state-waiting').getByText('Loading…')).toBeVisible();
    release();
    await expect(page.locator('.learn-box').first()).toBeVisible();
  });
});
