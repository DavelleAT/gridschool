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
      !!el.closest('[aria-hidden="true"], :disabled, [aria-disabled="true"], .sr-only, svg, .confetti');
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
  ['Today, first run', '#/today', WELCOMED],
  ['Today', '#/today', MID],
  ['Intro 1', '#/intro/1', WELCOMED],
  ['Intro 2', '#/intro/2', WELCOMED],
  ['Intro 3', '#/intro/3', WELCOMED],
  ['Intro 4', '#/intro/4', WELCOMED],
  ['Intro 5', '#/intro/5', WELCOMED],
  ['Intro 6', '#/intro/6', WELCOMED],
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

test('Welcome: "Start with the basics" starts the intro; "I know sudoku", then Start with Basics, skips it to Scanning, and Today’s three are open (L2, C3)', async ({
  page,
}) => {
  await open(page, '', FRESH);
  await expect(page).toHaveURL(/#\/welcome$/);
  await page.getByRole('button', { name: 'Start with the basics' }).click();
  await expect(page).toHaveURL(/#\/intro\/1$/);
  await page.goto('./#/welcome');
  await page.getByRole('link', { name: 'I know sudoku' }).click();
  await expect(page).toHaveURL(/#\/welcome\/where$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Start where?' })).toBeVisible();
  // Basics is picked to begin with
  await expect(page.getByRole('radio', { name: /^Basics/ })).toHaveAttribute('aria-checked', 'true');
  await expect(page.locator('.welcome-where-what')).toHaveText(
    'Five short lessons, starting with Scanning. Good if it’s been a while.',
  );
  await page.getByRole('button', { name: 'Start with Basics' }).click();
  await expect(page).toHaveURL(/#\/learn\/scan/);
  await expect(page.getByRole('heading', { level: 1, name: 'Scanning' })).toBeVisible();
  // no placement test, and Today isn't waiting on the intro
  await page.goto('./#/today');
  await expect(page.getByText('Start here')).toHaveCount(0);
  await expect(page.getByText('Opens after your first lesson')).toHaveCount(0);
  await expect(page.locator('.today-list')).toBeVisible();
  await expect(page.locator('.today-next').getByRole('heading', { level: 2, name: 'Scanning' })).toBeVisible();
  await expect(page.locator('.today-next').getByRole('link', { name: /^(Start lesson|Keep watching)$/ })).toBeVisible();
});

test('Start where? (C3): a later level is reached by the check from the level before; a miss starts you there, Back goes to Welcome', async ({
  page,
}) => {
  await open(page, '#/welcome/where', FRESH);
  const rows = page.getByRole('radio');
  await expect(rows).toHaveText([
    'BasicsStart from the first lesson',
    'IntermediatePass the Basics check first',
    'AdvancedPass the Intermediate check first',
    'ExpertPass the Advanced check first',
  ]);
  await page.getByRole('radio', { name: /^Advanced/ }).click();
  await expect(page.locator('.welcome-where-what')).toHaveText(
    '5 questions on the Intermediate skills. Get 4 right and Advanced opens. If not, you start with Intermediate.',
  );
  await expect(page.getByRole('button', { name: 'Take the Intermediate check' })).toBeVisible();
  await page.getByRole('radio', { name: /^Intermediate/ }).click();
  await expect(page.locator('.welcome-where-what')).toHaveText(
    '4 questions on the Basics skills. Get 3 right and Intermediate opens. If not, you start with Basics.',
  );
  await page.getByRole('button', { name: 'Take the Basics check' }).click();
  await expect(page).toHaveURL(/#\/learn\/checkpoint\/basics\/start$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Basics check' })).toBeAttached();
  // close goes back to the choice
  await page.getByRole('button', { name: 'Close the check' }).click();
  await expect(page).toHaveURL(/#\/welcome\/where$/);
  await page.getByRole('radio', { name: /^Intermediate/ }).click();
  await page.getByRole('button', { name: 'Take the Basics check' }).click();
  // every answer shown, none right first time: a miss
  await showEvery(page, 4);
  await expect(page.getByRole('heading', { level: 1, name: '0 of 4 right.' })).toBeVisible();
  await expect(page.locator('.round-end-say').getByText('Get 3 to open Intermediate.', { exact: true })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Practice scanning', exact: true })).toHaveAttribute(
    'href',
    '#/learn/scan/practice',
  );
  await expect(page.getByRole('button', { name: 'Try again' })).toBeVisible();
  // the back button on the choice goes to Welcome
  await page.goto('./#/welcome/where');
  await page.getByRole('link', { name: 'Back' }).click();
  await expect(page).toHaveURL(/#\/welcome$/);
});

test('Welcome: a returning player can restore a backup code straight away (hunt B6)', async ({ page }) => {
  await open(page, '#/settings/backup', MID);
  const code = await page.locator('.settings-code').innerText();
  // a new phone: nothing saved yet, Welcome first
  await page.evaluate(() => {
    localStorage.clear();
  });
  await page.goto('./');
  await expect(page).toHaveURL(/#\/welcome$/);
  // Restore is its own button beside the wordmark (C3)
  await page.locator('.welcome-top').getByRole('link', { name: 'Restore your progress from a backup code' }).click();
  await expect(page).toHaveURL(/#\/settings\/restore$/);
  await page.locator('textarea').fill(code);
  await page.getByRole('button', { name: 'Restore', exact: true }).click();
  // nothing to replace on a new phone, so it doesn't ask
  await expect(page.getByRole('heading', { level: 1, name: 'Welcome back!' })).toBeVisible();
  await page.getByRole('link', { name: 'Go to Today' }).click();
  await expect(page).toHaveURL(/#\/today$/);
  await page.goto('./');
  await expect(page).not.toHaveURL(/#\/welcome$/);
});

test('the intro: "I know the rules" skips to Learn, and Today moves on', async ({ page }) => {
  await open(page, '#/intro/3', WELCOMED);
  await page.getByRole('button', { name: 'I know the rules' }).click();
  await expect(page).toHaveURL(/#\/learn$/);
  await expect(page.locator('.ui-toast')).toHaveText('Skipped. “How sudoku works” is in Settings any time.');
  await page.goto('./#/today');
  await expect(page.getByText('Start here')).toHaveCount(0);
});

test('the intro, screens 1 to 5 by hand', async ({ page }) => {
  await open(page, '#/intro/1', WELCOMED);
  await expect(page.getByRole('img', { name: 'Step 1 of 6' })).toBeVisible();
  // the words match the finished board, and the button is Next: the rule is screen 3's (C31)
  await expect(
    page.getByText('A sudoku starts with empty squares. Fill them all and it looks like this.'),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Next', exact: true }).click();
  // 2: Next waits for a tap; the line under the board says what to do, the one over it the idea (C30), and
  // after a tap that one says what the colors are, not "Tap any square" again (C38)
  await expect(page.getByRole('button', { name: 'Next', exact: true })).toBeDisabled();
  await expect(page.locator('.intro-text')).toHaveText('Tap any square.');
  await expect(page.locator('.intro-say')).toHaveText('Every square is in a row, a column and a box.');
  await page.locator('.board-cell[data-i="40"]').click();
  await expect(page.getByText('Box: a 3×3 block')).toBeVisible();
  await expect(page.locator('.intro-say')).toHaveText('That’s its row, column and box.');
  await expect(page.getByText('Tap any square')).toHaveCount(0);
  await page.getByRole('button', { name: 'Next', exact: true }).click();
  // 3: a wrong number is named, and the rule stays in the line (R11); the right one moves on to a column, then a box
  const keys = page.locator('.intro-keys .number-pad-key');
  await keys.nth(6).click();
  await expect(page.getByText('There’s already a 7 in this row. 1 to 9, once each.')).toBeVisible();
  await keys.nth(4).click();
  await expect(page.getByText('That’s it. Each number once.')).toBeVisible();
  await expect(page.getByText('Step 2 of 3')).toBeVisible();
  // the column's squares are square (D33: they were 48 wide and 22 tall)
  const sq = await page.locator('.intro-col .intro-cell').first().boundingBox();
  expect(Math.abs((sq?.width ?? 0) - (sq?.height ?? 99))).toBeLessThanOrEqual(1);
  await keys.nth(7).click();
  await expect(page.getByText('Step 3 of 3')).toBeVisible();
  await keys.nth(1).click();
  // the main button is Sun on every intro screen (D20: this one was Ink)
  const next3 = page.getByRole('button', { name: 'Next: a square follows all three' });
  await expect(next3).toHaveClass(/ui-btn/);
  await expect(next3).not.toHaveClass(/ui-btn-(quiet|line)/);
  await next3.click();
  // 4: the marked square is the selection's pink and ring, and the board's name says which square (C8, D16)
  await expect(page.getByRole('heading', { name: 'What goes in the marked square?' })).toBeVisible();
  await expect(page.getByRole('img', { name: 'Sudoku board with one square marked: row 3, column 9' })).toBeVisible();
  const mark = page.locator('.board-cell.m-gap');
  await expect(mark).toHaveCount(1);
  const soft = await page.evaluate(() =>
    getComputedStyle(document.documentElement).getPropertyValue('--open-soft').trim(),
  );
  const toRgb = (hex: string) => `rgb(${[1, 3, 5].map((k) => String(parseInt(hex.slice(k, k + 2), 16))).join(', ')})`;
  await expect(mark).toHaveCSS('background-color', toRgb(soft));
  // "sees" comes with what it means (C32)
  await keys.nth(2).click();
  await expect(page.getByText('Its column already has a 3. We say this square sees that 3.')).toBeVisible();
  await expect(
    page.getByRole('img', { name: /marked: row 3, column 9\. The 3 it sees: row \d, column 9$/ }),
  ).toBeVisible();
  await keys.nth(6).click();
  await expect(page.getByText(/Yes! The 3 and 5 were out, so it’s 7\./)).toBeVisible();
  // no "Sees =" footnote: the word comes with what it means (R11)
  await expect(page.locator('.intro-micro', { hasText: '=' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Next: notes' }).click();
  // 5: one action a step, each step's square marked and selected (C15); the step line says what to do and the line
  // over the board never says it again (C30)
  const step = page.locator('.intro-step');
  const bubble = page.locator('.intro-say');
  const marked = page.locator('.board-cell.m-gap');
  await expect(step).toHaveText('Step 1 of 5: turn on Notes.');
  await expect(marked).toHaveAttribute('data-i', '7');
  // a number before Notes is on says so instead of doing nothing (C25)
  await page.getByRole('button', { name: '1', exact: true }).click();
  // the line over the board says what the number would do; the step line already says to switch Notes (R6 Codex #6)
  await expect(bubble).toHaveText('Notes are off. That would fill the square.');
  await expect(page.locator('.board-cell[data-i="7"] .board-notes')).toHaveCount(0);
  await page.getByRole('button', { name: /^Notes/ }).click();
  await expect(step).toHaveText('Step 2 of 5: the marked square could be 1 or 2. Write both.');
  // a note the square can't be is named, and the step waits until it's off (T5)
  await page.getByRole('button', { name: 'Note 3' }).click();
  await expect(page.getByText(/Not 3: its \w+ already has a 3\./)).toBeVisible();
  await page.getByRole('button', { name: 'Note 1' }).click();
  await page.getByRole('button', { name: 'Note 2' }).click();
  await expect(step).toHaveText('Step 2 of 5: the marked square could be 1 or 2. Write both.');
  await page.getByRole('button', { name: 'Note 3' }).click();
  await expect(step).toHaveText('Step 3 of 5: turn Notes off.');
  await expect(bubble).toHaveText('That’s it: 1 or 2.');
  // a number with Notes still on says so too, and adds no note
  await page.getByRole('button', { name: 'Note 4' }).click();
  await expect(bubble).toHaveText('Notes are still on. That would add a small number.');
  await expect(page.locator('.board-cell[data-i="7"] .board-notes')).toHaveText('12');
  await page.getByRole('button', { name: /^Notes/ }).click();
  // the square beside it is marked and selected, so placing the 2 is one press; one line says why, the step what
  await expect(step).toHaveText('Step 4 of 5: place the 2 in the marked square.');
  await expect(bubble).toHaveText('This square can’t be 1. Its column already has a 1. So it’s 2.');
  await expect(marked).toHaveAttribute('data-i', '8');
  await expect(page.locator('.board-cell[data-i="8"]')).toHaveClass(/is-sel/);
  await expect(page.locator('.board-cell[data-i="8"]')).toHaveAttribute('aria-label', /, marked/);
  // a tap on another square: the selection stays on the marked one, so one square is pink, not two that look the
  // same (R6 Codex #3); the 2 then goes in the marked square
  await page.locator('.board-cell[data-i="17"]').click();
  const pink = () =>
    page.evaluate(
      (rgb) =>
        [...document.querySelectorAll<HTMLElement>('.board-cell')]
          .filter((c) => getComputedStyle(c).backgroundColor === rgb)
          .map((c) => c.dataset.i),
      toRgb(soft),
    );
  await expect.poll(pink).toEqual(['8']);
  await expect(page.locator('.board-cell[data-i="17"]')).not.toHaveClass(/is-sel/);
  await expect(bubble).toHaveText('Stay on the marked square for now.');
  await page.locator('.board-cell[data-i="8"]').click();
  await expect(bubble).toHaveText('This square can’t be 1. Its column already has a 1. So it’s 2.');
  await page.getByRole('button', { name: '2', exact: true }).click();
  await expect(step).toHaveText('Step 5 of 5: place the 1 in the marked square.');
  await expect(marked).toHaveAttribute('data-i', '7');
  await expect(page.locator('.board-cell[data-i="7"]')).toHaveClass(/is-sel/);
  await expect(page.locator('.board-cell[data-i="7"] .board-notes')).toHaveText('1');
  await page.getByRole('button', { name: '1', exact: true }).click();
  await expect(bubble).toHaveText('Nice. Notes help you keep track.');
  await expect(step).toHaveText('');
  // no step's words in the line over the board, on any step
  await page.getByRole('button', { name: 'Next: your first sudoku' }).click();
  await expect(page.getByRole('grid', { name: 'Your first sudoku' })).toBeVisible();
});

test('Intro 5: both lines go by the Notes switch as it is, after a nudge, a switch back and Undo (R6 Codex #2)', async ({
  page,
}) => {
  await open(page, '#/intro/5', WELCOMED);
  const step = page.locator('.intro-step');
  const bubble = page.locator('.intro-say');
  const notes = page.getByRole('button', { name: /^Notes/ });
  const onLine = 'Notes are on. A number you tap now goes in small.';
  const writeBoth = 'Step 2 of 5: the marked square could be 1 or 2. Write both.';
  // Notes on, then off again: the step asks for them back, and the other line doesn't still say they're on
  await notes.click();
  await expect(bubble).toHaveText(onLine);
  await notes.click();
  await expect(notes).toHaveAttribute('aria-pressed', 'false');
  await expect(step).toHaveText('Step 2 of 5: turn Notes on again.');
  await expect(bubble).not.toHaveText(onLine);
  // a number now gets a nudge; putting Notes back on clears it, and writing a note doesn't bring it back
  await page.getByRole('button', { name: '1', exact: true }).click();
  const nudged = (await bubble.textContent()) ?? '';
  await notes.click();
  await expect(step).toHaveText(writeBoth);
  await expect(bubble).toHaveText(onLine);
  await page.getByRole('button', { name: 'Note 1', exact: true }).click();
  await expect(bubble).toHaveText(onLine);
  expect(nudged).not.toBe(onLine);
  // both written, Notes off (step 4), then Undo: back to writing, with Notes on as that step had them
  await page.getByRole('button', { name: 'Note 2', exact: true }).click();
  await expect(step).toHaveText('Step 3 of 5: turn Notes off.');
  await notes.click();
  await expect(step).toHaveText('Step 4 of 5: place the 2 in the marked square.');
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(step).toHaveText(writeBoth);
  await expect(notes).toHaveAttribute('aria-pressed', 'true');
  await expect(bubble).toHaveText(onLine);
  // Notes on during step 4: the step asks for them off, and the other line says they're on
  await page.getByRole('button', { name: 'Note 2', exact: true }).click();
  await notes.click();
  await expect(step).toHaveText('Step 4 of 5: place the 2 in the marked square.');
  await notes.click();
  await expect(step).toHaveText('Step 4 of 5: turn Notes off again.');
  await expect(bubble).toHaveText(onLine);
  await notes.click();
  await expect(step).toHaveText('Step 4 of 5: place the 2 in the marked square.');
  await expect(bubble).not.toHaveText(onLine);
});

// D1: a clash shows one way on every board, as Play shows it: the wrong number flipped to ink and struck in its square,
// and the number it repeats awake and looking at it
test('the intro, screens 3, 4 and 6: a wrong number shows its clash as Play does (D1)', async ({ page }) => {
  await open(page, '#/intro/3', WELCOMED);
  // the row 3 1 _ 7 9 4 8 2 6: a 4 is already there
  await page.locator('.intro-keys .number-pad-key').nth(3).click();
  await expect(page.locator('.intro-cell.is-gap.is-wrong')).toHaveText('4');
  await expect(page.locator('.intro-clash circle')).toHaveCount(1);
  await expect(page.locator('.intro-clash line').first()).toBeAttached();
  await expect(page.locator('.intro-cell.is-cause')).toHaveText('4');

  await page.goto('./#/intro/4');
  await page.getByRole('button', { name: '3', exact: true }).click();
  await expect(page.locator('.board-cell.m-gap.is-wrong .board-digit')).toHaveText('3');
  const awake = page.locator('.board-cell.is-awake');
  await expect(awake).toHaveCount(1);
  await expect(awake.locator('.board-digit')).toHaveText('3');
  await expect(awake.locator('.board-eyes')).toHaveCount(1);
  await expect(page.locator('.board-cell.m-key')).toHaveCount(0);
  // flipped to ink, as in Play
  await expect
    .poll(() =>
      page
        .locator('.board-cell.m-gap.is-wrong .board-digit')
        .evaluate((e) => [
          getComputedStyle(e).color,
          getComputedStyle(e.parentElement as Element, '::after').backgroundColor,
        ]),
    )
    .toEqual(['rgb(255, 255, 255)', 'rgb(8, 34, 26)']);

  await page.goto('./#/intro/6');
  await page.locator('.board-cell[data-i="9"]').click();
  await page.getByRole('button', { name: '3', exact: true }).click();
  await expect(page.locator('.board-cell[data-i="9"]')).toHaveClass(/is-wrong/);
  await expect(awake.first().locator('.board-digit')).toHaveText('3');
  await page.getByRole('button', { name: 'Erase' }).first().click();
  await expect(page.locator('.board-cell.is-wrong')).toHaveCount(0);
  await expect(page.locator('.board-eyes')).toHaveCount(0);
});

test('the intro, screen 6: a wrong number, a hint, then solved: Today moves on', async ({ page }) => {
  await open(page, '#/intro/6', WELCOMED);
  const words = page.locator('.stage-voice:not([aria-hidden]) p');
  await expect(words).toHaveText('Finish this one. Tap a square, then a number.');
  await page.locator('.board-cell[data-i="9"]').click();
  await page.getByRole('button', { name: '3', exact: true }).click();
  await expect(words).toHaveText(/3.*sees? this square\.$/);
  // with a wrong number in, the hint is about that first
  const hint = page.getByRole('toolbar').getByRole('button', { name: /^Hint/ });
  await hint.click();
  await expect(words).toHaveText(/^Fix this first\. .*3/);
  await page.getByRole('button', { name: 'Erase' }).first().click();
  // then it points, and only the second press says the number
  await hint.click();
  await expect(words).toHaveText(/^This (row|column|box) is missing just one number\.$/);
  await expect(page.locator('.board-beam')).toHaveCount(1);
  await hint.click();
  await expect(words).toHaveText(/^It’s \d: the one number this (row|column|box) is missing\.$/);
  await expect(page.getByRole('dialog')).toHaveCount(0);
  for (const [i, d] of FIRST) {
    await page.locator(`.board-cell[data-i="${String(i)}"]`).click();
    await page.getByRole('button', { name: String(d), exact: true }).click();
  }
  // the first solve: no sheet and no scrim; the board goes green, and two ways on take the pad's place
  await expect(page.getByRole('heading', { level: 1, name: 'Solved' })).toBeFocused();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.locator('.board-solved')).toHaveCount(1);
  await expect(page.locator('.number-pad')).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Learn to scan' })).toHaveAttribute('href', /#\/learn\/scan$/);
  await page.getByRole('link', { name: 'Today' }).click();
  await expect(page).toHaveURL(/#\/today$/);
  await expect(page.getByText('Start here')).toHaveCount(0);
});

/** Intro 6's six gaps and their numbers. */
const FIRST: readonly (readonly [number, number])[] = [
  [9, 6],
  [21, 3],
  [33, 4],
  [40, 5],
  [58, 3],
  [74, 5],
];

test('Intro 6, solved, then opened again: a fresh board (R6 Codex #4)', async ({ page }) => {
  await open(page, '#/intro/6', WELCOMED);
  for (const [i, d] of FIRST) {
    await page.locator(`.board-cell[data-i="${String(i)}"]`).click();
    await page.getByRole('button', { name: String(d), exact: true }).click();
  }
  await expect(page.locator('.board-solved')).toHaveCount(1);
  await page.getByRole('link', { name: 'Today' }).click();
  await expect(page.locator('.board-solved')).toHaveCount(0);
  await page.evaluate(() => {
    window.location.hash = '#/intro/6';
  });
  await expect(page.getByRole('grid', { name: 'Your first sudoku' })).toBeVisible();
  await expect(page.locator('.board-cell[data-i="9"] .board-digit')).toHaveCount(0);
  await expect(page.locator('.number-pad')).toBeVisible();
});

test('Intro 6: a reload keeps the numbers and notes entered so far (T19)', async ({ page }) => {
  await open(page, '#/intro/6', WELCOMED);
  await page.locator('.board-cell[data-i="9"]').click();
  await page.getByRole('button', { name: '6', exact: true }).click();
  await page.locator('.board-cell[data-i="21"]').click();
  await page.getByRole('button', { name: /^Notes/ }).click();
  await page.getByRole('button', { name: 'Note 3', exact: true }).click();
  await page.reload();
  await expect(page.locator('.board-cell[data-i="9"] .board-digit')).toHaveText('6');
  await expect(page.locator('.board-cell[data-i="21"]')).toHaveAttribute('aria-label', /notes 3$/);
});

test('Intro 6: a right number puts the square down; the next tap is yours to make (E6)', async ({ page }) => {
  await open(page, '#/intro/6', WELCOMED, { motion: true });
  await page.locator('.board-cell[data-i="9"]').click();
  await page.getByRole('button', { name: '6', exact: true }).click();
  await expect(page.locator('.board-cell[data-i="9"]')).not.toHaveClass(/is-sel/);
  await page.locator('.board-cell[data-i="40"]').click();
  await page.waitForTimeout(700);
  await expect(page.locator('.board-cell[data-i="40"]')).toHaveClass(/is-sel/);
  await expect(page.locator('.board-cell.is-sel')).toHaveCount(1);
});

test('Intro 6, solved with motion on: the board goes green outward from the last square, as in Play (R6 Codex #8)', async ({
  page,
}) => {
  await open(page, '#/intro/6', WELCOMED, { motion: true });
  for (const [i, d] of FIRST) {
    await page.locator(`.board-cell[data-i="${String(i)}"]`).click();
    await page.getByRole('button', { name: String(d), exact: true }).click();
  }
  const at = (i: number) =>
    page.locator(`.board-solved .board-cell[data-i="${String(i)}"]`).evaluate((e) => {
      const cs = getComputedStyle(e, '::after');
      return { name: cs.animationName, delay: parseFloat(cs.animationDelay) };
    });
  const [near, far] = [await at(65), await at(0)];
  expect(near.name).toBe('board-tile');
  expect(far.name).toBe('board-tile');
  expect(far.delay).toBeGreaterThan(near.delay);
});

// ---------------------------------------------------------------- Today

test('Today: the run of days, what’s next with its picture, its parts and one button, then the rest', async ({
  page,
}) => {
  await open(page, '#/today', MID);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('3 days in a row');
  await expect(page.locator('.today-num')).toHaveText(['1', '2', '3']);
  await expect(page.locator('.today-sq.is-done')).toHaveCount(3);
  const next = page.locator('.today-next');
  await expect(next.getByRole('heading', { level: 2, name: 'Elimination' })).toBeVisible();
  await expect(next.locator('.skill-pic')).toBeVisible();
  await expect(next.locator('.ui-parts li')).toHaveText([/^Watch/, /^Practice/, /^Use it/]);
  // the button says what's left and opens that step (A13, C10)
  await expect(next.getByRole('link', { name: 'Practice' })).toHaveAttribute('href', '#/learn/elim/practice');
  await expect(page.locator('.today-list .ui-item')).toHaveText(['Easy puzzle']);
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
for (const [days, filled, boards, numbers] of [
  [3, 3, 0, ['1', '2', '3']],
  [81, 81, 0, ['7', '8', '9']],
  [82, 1, 1, ['8', '9', '1']],
] as const)
  test(`Today, day ${String(days)} all done: nothing is left open, and the run is a board of days`, async ({
    page,
  }) => {
    await open(page, '#/today', dayDone(days));
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(`${String(days)} days in a row`);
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
  await list.getByRole('button', { name: 'Easy puzzle 0% done' }).click();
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
  const bodySize = () =>
    page.evaluate(() =>
      parseFloat(getComputedStyle(document.querySelector('.settings-hello') ?? document.body).fontSize),
    );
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

test('Intro 2 (design review B2, M7): the tapped number is green with a readable number; its whole box tints light green', async ({
  page,
}) => {
  for (const theme of ['light', 'dark'] as const) {
    await open(page, '#/intro/2', WELCOMED, { theme });
    await page.locator('.board-cell[data-i="40"]').click();
    await page.locator('.board-cell[data-i="40"]').evaluate(async (el) => {
      await Promise.allSettled(el.getAnimations().map((a) => a.finished));
    });
    const look = await page.evaluate(() => {
      const el = (sel: string) => {
        const e = document.querySelector(sel);
        if (!e) throw new Error('missing ' + sel);
        return e;
      };
      const bg = (i: number, part?: string) =>
        getComputedStyle(el(`.board-cell[data-i="${String(i)}"]`), part).backgroundColor;
      const probe = document.createElement('i');
      probe.style.setProperty('transition', 'none', 'important'); // read where a color ends, not mid-fade
      document.body.append(probe);
      const tok = (v: string) => {
        probe.style.background = `var(${v})`;
        return getComputedStyle(probe).backgroundColor;
      };
      const ink = getComputedStyle(el('.board-cell[data-i="40"] .board-digit')).color;
      const out = {
        sel: bg(40, '::after'),
        seen: tok('--seen'),
        box: [30, 32, 48, 50].map((i) => bg(i)),
        area: tok('--beam'),
        ink,
        inkToken: '',
      };
      probe.style.color = 'var(--seen-ink)';
      out.inkToken = getComputedStyle(probe).color;
      probe.remove();
      return out;
    });
    expect(look.sel, `${theme}: a tapped number is green`).toBe(look.seen);
    expect(look.ink, `${theme}: readable on it`).toBe(look.inkToken);
    for (const b of look.box) expect(b, `${theme}: box tinted`).toBe(look.area);
  }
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
    '#/intro/2',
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
  await expect(page.getByText('Why I made this').first()).toBeVisible();
  await expect(page.getByText('Install the app')).toHaveCount(0);
});

test('motion off: the switch stills the app', async ({ page }) => {
  await open(page, '#/settings', MID, { motion: true });
  await page.getByRole('switch', { name: 'Motion' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-motion', 'off');
  await page.goto('./#/intro/1');
  await expect(page.locator('.intro-top')).toBeVisible();
  const running = await page.evaluate(
    () =>
      document
        .getAnimations()
        .filter((a) => a.playState === 'running' && !(a.effect?.getComputedTiming().duration === 0)).length,
  );
  expect(running).toBe(0);
});

test('Back up: the code copies; the button says Copied, with no toast over the page (re-check N12)', async ({
  page,
  browserName,
}) => {
  test.skip(browserName !== 'chromium', 'clipboard permission is Chromium-only in Playwright');
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  await open(page, '#/settings/backup', MID);
  await expect(page.locator('.settings-code')).toContainText('GS1.');
  await page.getByRole('button', { name: 'Copy code' }).click();
  await expect(page.getByRole('button', { name: 'Copied' })).toBeVisible();
  await expect(page.locator('#app-live')).toHaveText('Code copied. Paste it somewhere safe.');
  await expect(page.locator('.ui-toast')).toHaveCount(0);
  const clip = await page.evaluate(() => navigator.clipboard.readText());
  expect(clip).toMatch(/^GS1\./);
});

const NEWER = 'GS0.' + Buffer.from(JSON.stringify({ v: 99, lessons: {} })).toString('base64url');

test('Restore: empty, bad and newer codes each say so; nothing changes', async ({ page }) => {
  await open(page, '#/settings/restore', MID);
  const go = page.getByRole('button', { name: 'Restore', exact: true });
  await go.click();
  await expect(page.getByRole('alert')).toHaveText('Paste a backup code first.');
  await page.locator('textarea').fill('GS1-7KQ2-M9XA');
  await go.click();
  await expect(page.getByRole('alert')).toHaveText('That code didn’t work. Copy the whole thing, starting with GS.');
  // one error, under the field (D12)
  await expect(page.getByText(/went missing|didn’t work/)).toHaveCount(1);
  await expect(page.locator('textarea')).toHaveAttribute('placeholder', /^GS1\./);
  await expect(page.locator('textarea')).toHaveAttribute('aria-invalid', 'true');
  await page.locator('textarea').fill(NEWER);
  await go.click();
  await expect(page.getByRole('alert')).toHaveText(
    'This code is from a newer Gridschool. Close and reopen the app to update it, then try again.',
  );
  await expect(page.getByText(/ahead of this app|newer Gridschool/)).toHaveCount(1);
});

test('Restore: asks first, then Welcome back with the code’s progress', async ({ page }) => {
  await open(page, '#/settings/backup', MID);
  await expect(page.locator('.settings-code')).toContainText('GS1.');
  const code = await page.locator('.settings-code').innerText();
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
  await expect(page.getByRole('heading', { level: 1, name: 'Welcome back!' })).toBeVisible();
  // the main path only (Bob, step 8): Scanning and Full notes; Corner and Center marks are extra
  await expect(page.getByText('2', { exact: true })).toBeVisible();
  await expect(page.getByText('skills mastered')).toBeVisible();
  await page.getByRole('link', { name: 'Go to Today' }).click();
  await expect(page).toHaveURL(/#\/today$/);
});

test('Restore asks with what changes, and the sheet fits a phone held sideways (review 4, A9)', async ({ page }) => {
  await page.setViewportSize({ width: 874, height: 402 });
  await open(page, '#/settings/restore', MID);
  const code = 'GS0.' + Buffer.from(JSON.stringify({ v: 7, lessons: { scan: { seen: true } } })).toString('base64url');
  await page.locator('textarea').fill(code);
  await page.getByRole('button', { name: 'Restore', exact: true }).click();
  const ask = page.getByRole('dialog', { name: 'Replace your progress?' });
  await expect(ask).toBeVisible();
  await expect(ask.locator('.settings-swap li').first()).toContainText('Skills mastered');
  await expect(ask.locator('.settings-swap li').first()).toContainText('→ 0');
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
      const rows = ask.locator('.settings-swap li');
      await expect(rows).toHaveCount(5);
      await expect(rows.filter({ hasText: 'Puzzles solved' })).toContainText('0 → 1234');
      const sheet = await ask.boundingBox();
      if (!sheet) throw new Error('no sheet');
      expect(sheet.y).toBeGreaterThanOrEqual(0);
      for (const box of await Promise.all(
        (await ask.locator('.settings-swap li, .settings-swap b').all()).map((r) => r.boundingBox()),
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
  await page.getByRole('button', { name: /Why I made this/ }).click();
  const note = page.getByRole('dialog', { name: 'Why I made this' });
  await expect(note.getByText(/It started as a project in my software development class/)).toBeVisible();
  await note.getByRole('button', { name: 'Close' }).click();
  await expect(page.getByRole('button', { name: /Start over from scratch/ })).toHaveCount(0);
  await page.goto('./#/settings');
  // under the Your progress heading, after Back up and Restore
  const progress = page.locator('h2.settings-h', { hasText: 'Your progress' }).locator('xpath=following-sibling::*[1]');
  await expect(progress.getByRole('button', { name: /Start over from scratch/ })).toBeVisible();
  await page.getByRole('button', { name: /Start over from scratch/ }).click();
  const ask = page.getByRole('dialog', { name: 'Erase all progress?' });
  await expect(ask).toBeVisible();
  // a plain Cancel leaves everything as it was (T20)
  await ask.getByRole('button', { name: 'Cancel', exact: true }).click();
  await expect(ask).toBeHidden();
  await expect(page).toHaveURL(/#\/settings$/);
  await page.getByRole('button', { name: /Start over from scratch/ }).click();
  await ask.getByRole('button', { name: 'Yes, start over' }).click();
  await expect(page).toHaveURL(/#\/welcome$/);
  // the visible toast (the same words also go to the screen-reader live region, #app-live, outside #root)
  await expect(page.locator('#root').getByText('Everything was erased.')).toBeVisible();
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
  await page.getByRole('button', { name: /Start over from scratch/ }).click();
  await page
    .getByRole('dialog', { name: 'Erase all progress?' })
    .getByRole('button', { name: 'Yes, start over' })
    .click();
  await expect(page).toHaveURL(/#\/welcome$/);
  await expect(page.locator('#root .ui-toast')).toHaveText(
    'Couldn’t save on this device. Your progress is kept while this tab is open.',
  );
  await expect(page.locator('#root').getByText('Everything was erased.')).toHaveCount(0);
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
  await expect(
    page.getByText('You’re offline. Lessons and puzzles still work. Your progress saves on this phone.'),
  ).toBeVisible();
  await page.goto('./#/settings');
  await expect(page.getByText(/You’re offline\./)).toBeVisible();
  await context.setOffline(false);
  await expect(page.getByText(/You’re offline\./)).toHaveCount(0);
});

test('offline, held sideways: the note is beside Today’s days, which still fit the screen', async ({
  page,
  context,
}) => {
  await page.setViewportSize({ width: 874, height: 402 });
  await open(page, '#/today', MID);
  await context.setOffline(true);
  await expect(page.getByText(/You’re offline\./)).toBeVisible();
  const days = await page.locator('.today-row').boundingBox();
  const note = await page.locator('.state-offline').boundingBox();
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
  await expect(page.getByText(/You’re offline\./)).toBeVisible();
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

for (const step of [1, 2, 4, 5, 6]) {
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
    const keys = page.locator('.number-pad-key');
    if (await keys.count()) {
      const last = await keys.last().boundingBox();
      expect(last && last.y + last.height <= 402 + 1, 'keys fit the height').toBe(true);
      expect(last && last.x >= board.x + board.width, 'keys sit beside the board').toBe(true);
    }
    expect(await contrastFails(page), 'AA contrast').toEqual([]);
    expect(await smallTargets(page), '44px targets').toEqual([]);
  });
}

test('Intro 4 (C8, was design review M6): the marked square has the open square’s fill and a ring, inside the board', async ({
  page,
}) => {
  for (const theme of ['light', 'dark'] as const)
    for (const route of ['#/intro/4']) {
      await open(page, route, WELCOMED, { theme });
      const look = await page.evaluate(() => {
        const cell = document.querySelector('.board-cell.m-gap');
        const board = document.querySelector('.board');
        if (!cell || !board) throw new Error('missing target');
        // the selection's look, drawn on a probe square of the same board
        const probe = document.createElement('span');
        probe.className = 'board-cell is-sel is-open';
        cell.parentElement?.append(probe);
        const cs = getComputedStyle(cell),
          ps = getComputedStyle(probe, '::after');
        const c = cell.getBoundingClientRect(),
          b = board.getBoundingClientRect();
        const out = {
          bg: cs.backgroundColor,
          sel: ps.backgroundColor,
          ring: cs.boxShadow,
          selRing: ps.boxShadow,
          inside: c.right <= b.right + 0.5 && c.left >= b.left - 0.5,
        };
        probe.remove();
        return out;
      });
      expect(look.bg, `${route} ${theme}`).toBe(look.sel);
      const color = (shadow: string) => /rgba?\([^)]+\)/.exec(shadow)?.[0];
      expect(color(look.ring), `${route} ${theme}`).toBe(color(look.selRing));
      expect(look.inside).toBe(true);
    }
});

test('Back up (design review M13): the code sits in a short monospace box, and Copy is the main action', async ({
  page,
}) => {
  await open(page, '#/settings/backup', MID);
  const code = page.locator('.settings-code');
  await expect(code).not.toHaveText('…');
  const look = await code.evaluate((e) => {
    const cs = getComputedStyle(e);
    return { font: cs.fontFamily, h: e.getBoundingClientRect().height, line: parseFloat(cs.lineHeight) };
  });
  expect(look.font).toMatch(/mono/i);
  expect(look.h).toBeLessThanOrEqual(look.line * 3 + 1);
  await expect(page.locator('.settings-actions .ui-btn').first()).toHaveText(/Copy code/);
});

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

test('Restore (design review P8, P9): one tomato ring on a bad code; Go to Today in view at 402', async ({ page }) => {
  await open(page, '#/settings/backup', MID);
  await expect(page.locator('.settings-code')).toContainText('GS1.');
  const code = await page.locator('.settings-code').innerText();
  await page.goto('./#/settings/restore');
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
  await field.fill(code);
  await page.getByRole('button', { name: 'Restore', exact: true }).click();
  await page
    .getByRole('dialog', { name: 'Replace your progress?' })
    .getByRole('button', { name: 'Yes, replace' })
    .click();
  const go = await page.getByRole('link', { name: 'Go to Today' }).boundingBox();
  expect(go && go.y + go.height <= 874).toBe(true);
});

test('Header top (design review P11): the first header button sits where its screen puts it: Settings, About, a question and the intro', async ({
  page,
}) => {
  test.skip((page.viewportSize()?.width ?? 0) >= 900, 'phones: the laptop has its own top bar');
  for (const [route, top, left] of [
    ['#/settings', 8, null],
    ['#/settings/about', 8, null],
    // a question's Close is 48px, in the middle of its 54px top row, 6px from the side
    ['#/learn/swordfish/practice', 3, 6],
    ['#/learn/checkpoint/basics', 3, 6],
    ['#/intro/2', 14, null],
  ] as const) {
    await open(page, route, route.includes('intro') ? WELCOMED : MID);
    const btn = page.locator(':is(.screen-header, .intro-top, .ui-stage-top) .icon-btn').first();
    await expect(btn).toBeVisible();
    const box = await btn.boundingBox();
    expect(Math.round(box?.y ?? -1), route).toBe(top);
    if (left !== null) expect(Math.round(box?.x ?? -1), route).toBe(left);
  }
});

test('Intro keys (design review P1, P2): kit key colors on the card, and the pad says when Notes is on', async ({
  page,
}) => {
  for (const theme of ['light', 'dark'] as const) {
    await open(page, '#/intro/3', WELCOMED, { theme });
    const key = page.locator('.intro-card .number-pad-key').first();
    await expect(key).toBeVisible();
    const look = await key.evaluate((e) => {
      const probe = document.createElement('i');
      probe.style.background = 'var(--wash)';
      document.body.append(probe);
      return { bg: getComputedStyle(e).backgroundColor, surface: getComputedStyle(probe).backgroundColor };
    });
    expect(look.bg, theme).toBe(look.surface);
  }
  await open(page, '#/intro/5', WELCOMED);
  await page.getByRole('button', { name: /^Notes/ }).click();
  await expect(page.getByRole('group', { name: 'Number keys, notes on' })).toHaveClass(/number-pad-notes/);
});

test('Intro 6 (design review P3, P4, D10): keys pinned near the bottom; solved, the ways on are on screen', async ({
  page,
}) => {
  await open(page, '#/intro/6', WELCOMED);
  const last = await page.locator('.number-pad-key').last().boundingBox();
  const vp = page.viewportSize() ?? { width: 402, height: 874 };
  // a phone: pinned near the bottom (P3); a laptop: beside the board, in view (B7)
  if (vp.width < 900) expect(last && vp.height - (last.y + last.height)).toBeLessThan(48);
  else expect(last && last.y + last.height).toBeLessThanOrEqual(vp.height);
  for (const [i, d] of [
    [9, 6],
    [21, 3],
    [33, 4],
    [40, 5],
    [58, 3],
    [74, 5],
  ] as const) {
    await page.locator(`.board-cell[data-i="${String(i)}"]`).click();
    await page.getByRole('button', { name: String(d), exact: true }).click();
  }
  // no sheet (D10): the tools and keys go, and both ways on take their place, on screen without a scroll
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.locator('.ui-tools')).toHaveCount(0);
  for (const name of ['Learn to scan', 'Today']) {
    const b = await page.getByRole('link', { name, exact: true }).boundingBox();
    expect(b && b.y + b.height).toBeLessThanOrEqual(vp.height);
  }
});

// re-check N5: the owner's bar is "no cut-offs", so on a short phone (375x667) the intros and Welcome fit with no
// scroll and 16px to spare past the bottom padding (room for fonts that set taller), even where D-screens cut
for (const [name, hash, seed, main] of [
  ['Welcome', '#/welcome', null, 'I know sudoku'],
  ['Intro 1', '#/intro/1', WELCOMED, 'Next'],
  ['Intro 2', '#/intro/2', WELCOMED, 'Next'],
  ['Intro 3', '#/intro/3', WELCOMED, '9'],
  ['Intro 4', '#/intro/4', WELCOMED, '9'],
  ['Intro 5', '#/intro/5', WELCOMED, '9'],
  ['Intro 6', '#/intro/6', WELCOMED, 'Erase'],
] as const) {
  for (const theme of ['light', 'dark'] as const) {
    test(`375x667 ${theme}: ${name} fits with nothing cut (N5)`, async ({ page }) => {
      await page.setViewportSize({ width: 375, height: 667 });
      await open(page, hash, seed, { theme });
      if (hash.endsWith('/2')) await page.locator('.board-cell[data-i="40"]').click();
      // Welcome's "I know sudoku" is a link to Start where? (C3)
      const btn = page.getByRole(name === 'Welcome' ? 'link' : 'button', { name: main, exact: true }).last();
      await expect(btn).toBeVisible();
      const b = await btn.boundingBox();
      expect(b && b.y + b.height <= 667, `${name}: ${main} in view`).toBe(true);
      expect(
        await page.evaluate(() => document.documentElement.scrollHeight),
        `${name}: no scroll`,
      ).toBeLessThanOrEqual(667);
      // room to spare: the lowest thing on screen ends 40px above the bottom (the screen's 24px padding and 16px
      // more); intro 6 pins its keys to the bottom on purpose (P3), its room is the gap above them, and Welcome's
      // picture takes up the room left
      const spare = await page.evaluate(() => {
        const six = document.querySelector('.stage-pad'),
          board = document.querySelector('.stage .board');
        if (six && board) return six.getBoundingClientRect().top - board.getBoundingClientRect().bottom;
        // Welcome fills the screen: its picture grows into the room left, past its smallest height
        const art = document.querySelector('.welcome-art');
        if (art) {
          const r = art.getBoundingClientRect();
          const fill = document.querySelector('.welcome')?.getBoundingClientRect().bottom ?? innerHeight;
          return r.height - parseFloat(getComputedStyle(art).minHeight) + innerHeight - fill;
        }
        const all = [...document.querySelectorAll('.app-screen *')].filter((e) => e.getClientRects().length);
        return innerHeight - Math.max(...all.map((e) => e.getBoundingClientRect().bottom));
      });
      expect(spare, `${name}: room to spare`).toBeGreaterThanOrEqual(40);
    });
  }
}

test.describe('Learn loading', () => {
  // the screen's code must come over the network, not from the service worker's copy
  test.use({ serviceWorkers: 'block' });
  test('Learn loading (design review P7): a skeleton, then the list', async ({ page, context }) => {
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
    await expect(page.locator('.state-loading .state-ld-path')).toBeVisible();
    release();
    await expect(page.locator('.learn-box').first()).toBeVisible();
  });
});

test('the intro keeps its place on a reload: the box part of screen 3, the 7 on screen 4, notes on 5, digits on 6 (T19)', async ({
  page,
}) => {
  await open(page, '#/intro/3', WELCOMED);
  await page.getByRole('button', { name: '5', exact: true }).click();
  await expect(page.getByText('Step 2 of 3')).toBeVisible();
  await page.reload();
  await expect(page.getByText('Step 2 of 3')).toBeVisible();
  await page.getByRole('button', { name: '8', exact: true }).click();
  await expect(page.getByText('Step 3 of 3')).toBeVisible();
  await page.reload();
  await expect(page.getByText('Step 3 of 3')).toBeVisible();

  await page.goto('./#/intro/4');
  await page.getByRole('button', { name: '7', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Next: notes' })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('button', { name: 'Next: notes' })).toBeVisible();
  await expect(page.getByText(/^Yes!/)).toBeVisible();

  await page.goto('./#/intro/5');
  await page.getByRole('button', { name: /^Notes/ }).click();
  await page.getByRole('button', { name: 'Note 1', exact: true }).click();
  await expect(page.locator('.board-cell[data-i="7"]')).toHaveAttribute('aria-label', /notes 1/);
  await page.reload();
  await expect(page.locator('.board-cell[data-i="7"]')).toHaveAttribute('aria-label', /notes 1/);
  await expect(page.getByText('Step 2 of 5:', { exact: false })).toBeVisible();

  await page.goto('./#/intro/6');
  await page.locator('.board-cell[data-i="9"]').click();
  await page.getByRole('button', { name: '6', exact: true }).click();
  await expect(page.locator('.board-cell[data-i="9"]')).toHaveAttribute('aria-label', /, 6/);
  await page.reload();
  await expect(page.locator('.board-cell[data-i="9"]')).toHaveAttribute('aria-label', /, 6/);
});

test('Intro 3: a reload in the pause after the row or the column opens the next part, not a full one with no way on (R6 Codex #1)', async ({
  page,
}) => {
  // motion on: the pause is 1.3s, so the reload lands inside it
  await open(page, '#/intro/3', WELCOMED, { motion: true });
  const keys = page.locator('.intro-keys .number-pad-key');
  await keys.nth(4).click();
  await expect(page.getByText('That’s it. Each number once.')).toBeVisible();
  await page.reload();
  await expect(page.getByText('Step 2 of 3')).toBeVisible();
  await expect(page.getByText('Same for a column: 1 to 9, once each.')).toBeVisible();
  await expect(page.locator('.intro-col .intro-cell.is-gap')).toHaveCount(1);
  await keys.nth(7).click();
  await expect(page.locator('.intro-say')).toHaveText('Right.');
  await page.reload();
  await expect(page.getByText('Step 3 of 3')).toBeVisible();
  await expect(page.getByText('Same for a box: 1 to 9, once each.')).toBeVisible();
  await expect(page.locator('.intro-mini .intro-cell.is-gap')).toHaveCount(1);
  // and it can be finished: the box's 2, then Next
  await keys.nth(1).click();
  await expect(page.getByRole('button', { name: 'Next: a square follows all three' })).toBeVisible();
});
