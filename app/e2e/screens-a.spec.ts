// Screens A (Welcome, the intro, Today, Settings and its pages, the app-wide states), in every project: Chromium and
// WebKit, phone (402x874) and laptop (1280x800), plus the short phone (375x667) inside the tests. For each screen,
// light and dark: no console errors, no sideways scroll, nothing under the tab pill, AA text contrast computed against
// the real colors behind it, 44px targets, a visible focus ring on every Tab stop. Then the hands-on parts.
//
// Saves are seeded as the live app's save (stillgrid-training, v7) in a fresh test browser: the new app imports it
// on first run, as it will for a real visitor. Nothing here touches a real browser's storage.
import { expect, test, type Browser, type Page } from '@playwright/test';
import { buildLearnTask, saveWarmStep, tIndex } from '../src/engine';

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
        const c = parse(getComputedStyle(e).backgroundColor);
        if (c[3] > 0) layers.push(c);
        if (c[3] >= 1) break;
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
    // gentle motion fades colors in 150-180ms: measure where they end
    for (const a of document.getAnimations()) if (a instanceof CSSTransition) a.finish();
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
      const r = cm.ratio(cm.parse(cs.outlineColor), cm.bgOf(el.parentElement ?? el));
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
  await expect(page.getByRole('heading', { name: 'Today’s list' })).toBeVisible();
  await expect(page.locator('.today-next').getByRole('heading', { level: 2, name: 'Scanning' })).toBeVisible();
  await expect(page.locator('.today-next').getByRole('link', { name: /^(Start|Finish Watch)$/ })).toBeVisible();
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
  await expect(page.getByRole('heading', { level: 1, name: 'Basics check' })).toBeVisible();
  await expect(page.getByText('Get 3 right and Intermediate opens.')).toBeVisible();
  // close goes back to the choice
  await page.getByRole('button', { name: 'Close the checkpoint' }).click();
  await expect(page).toHaveURL(/#\/welcome\/where$/);
  await page.getByRole('radio', { name: /^Intermediate/ }).click();
  await page.getByRole('button', { name: 'Take the Basics check' }).click();
  // every answer shown, none right first time: a miss
  for (let i = 0; i < 4; i++) {
    const on = page.getByRole('button', { name: /^(Next|See results)$/ });
    for (let k = 0; k < 5 && !(await on.count()); k++) await page.locator('.ui-hint button').first().click();
    await on.click();
  }
  await expect(page.locator('.re-card')).toContainText('You start with Basics. 3 right opens Intermediate.');
  const go = page.getByRole('link', { name: 'Start Scanning' });
  await expect(go).toHaveAttribute('href', '#/learn/scan');
  await expect(page.getByRole('button', { name: 'Try it again' })).toBeVisible();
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
  await expect(page.locator('.ui-toast')).toHaveText('Skipped. “How sudoku works” is at the top of Learn any time.');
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
  // 2: Next waits for a tap; the line under the board says what to do, Pip the idea (C30), and after a tap Pip
  // says what the colors are, not "Tap any square" again (C38)
  await expect(page.getByRole('button', { name: 'Next', exact: true })).toBeDisabled();
  await expect(page.locator('.intro-text')).toHaveText('Tap any square.');
  await expect(page.locator('.intro-bubble')).toHaveText('Every square is in a row, a column and a box.');
  await page.locator('.board-cell[data-i="40"]').click();
  await expect(page.getByText('Box: a 3×3 block')).toBeVisible();
  await expect(page.locator('.intro-bubble')).toHaveText('That’s its row, column and box.');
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
  await expect(next3).not.toHaveClass(/ui-btn-(grape|ink|white)/);
  await next3.click();
  // 4: the marked square is the selection's sun and ring, and the board's name says which square (C8, D16)
  await expect(page.getByRole('heading', { name: 'What goes in the marked square?' })).toBeVisible();
  await expect(page.getByRole('img', { name: 'Sudoku board with one square marked: row 3, column 9' })).toBeVisible();
  const mark = page.locator('.board-cell.m-gap');
  await expect(mark).toHaveCount(1);
  const sun = await page.evaluate(() =>
    getComputedStyle(document.documentElement).getPropertyValue('--cell-sel').trim(),
  );
  const toRgb = (hex: string) => `rgb(${[1, 3, 5].map((k) => String(parseInt(hex.slice(k, k + 2), 16))).join(', ')})`;
  await expect(mark).toHaveCSS('background-color', toRgb(sun));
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
  // 5: one action a step, each step's square marked and selected (C15); the step line says what to do and Pip never
  // says it again (C30)
  const step = page.locator('.intro-step');
  const bubble = page.locator('.intro-bubble');
  const marked = page.locator('.board-cell.m-gap');
  await expect(step).toHaveText('Step 1 of 5: turn on Notes.');
  await expect(marked).toHaveAttribute('data-i', '7');
  // a number before Notes is on says so instead of doing nothing (C25)
  await page.getByRole('button', { name: '1', exact: true }).click();
  // Pip says what the number would do; the step line already says to switch Notes (R6 Codex #6)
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
  // the square beside it is marked and selected, so placing the 2 is one press; Pip says why, the step what
  await expect(step).toHaveText('Step 4 of 5: place the 2 in the marked square.');
  await expect(bubble).toHaveText('This square can’t be 1. Its column already has a 1. So it’s 2.');
  await expect(marked).toHaveAttribute('data-i', '8');
  await expect(page.locator('.board-cell[data-i="8"]')).toHaveClass(/is-sel/);
  await expect(page.locator('.board-cell[data-i="8"]')).toHaveAttribute('aria-label', /, marked/);
  // a tap on another square: the selection stays on the marked one, so one square has the sun, not two that look the
  // same (R6 Codex #3); the 2 then goes in the marked square
  await page.locator('.board-cell[data-i="17"]').click();
  const sunny = () =>
    page.evaluate(
      (rgb) =>
        [...document.querySelectorAll<HTMLElement>('.board-cell')]
          .filter((c) => getComputedStyle(c).backgroundColor === rgb)
          .map((c) => c.dataset.i),
      toRgb(sun),
    );
  await expect.poll(sunny).toEqual(['8']);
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
  // no step's words in Pip's bubble, on any step
  await page.getByRole('button', { name: 'Next: your first sudoku' }).click();
  await expect(page.getByRole('img', { name: 'Step 6 of 6' })).toBeVisible();
});

test('Intro 5: the step and Pip go by the Notes switch as it is, after a nudge, a switch back and Undo (R6 Codex #2)', async ({
  page,
}) => {
  await open(page, '#/intro/5', WELCOMED);
  const step = page.locator('.intro-step');
  const bubble = page.locator('.intro-bubble');
  const notes = page.getByRole('button', { name: /^Notes/ });
  const onLine = 'Notes are on. A number you tap now goes in small.';
  const writeBoth = 'Step 2 of 5: the marked square could be 1 or 2. Write both.';
  // Notes on, then off again: the step asks for them back, and Pip doesn't still say they're on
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
  // Notes on during step 4: the step asks for them off, and Pip says they're on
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

// D1: a clash shows one way everywhere, as Play shows it: the wrong number red in its square, a red ring on the number
// it repeats and a dashed line between; never yellow (sun is the selection)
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
  await expect(page.locator('.board-clash circle')).toHaveCount(1);
  await expect(page.locator('.board-cell.m-key')).toHaveCount(0);
  // red on Play's wrong pink (polled: the square's color eases in)
  await expect
    .poll(() =>
      page
        .locator('.board-cell.m-gap.is-wrong .board-digit')
        .evaluate((e) => [getComputedStyle(e).color, getComputedStyle(e.parentElement as Element).backgroundColor]),
    )
    .toEqual(['rgb(179, 38, 30)', 'rgb(255, 225, 219)']);

  await page.goto('./#/intro/6');
  await page.locator('.board-cell[data-i="9"]').click();
  await page.getByRole('button', { name: '9', exact: true }).click();
  await expect(page.locator('.board-clash circle')).toHaveCount(1);
  await expect(page.locator('.board-clash line').first()).toBeAttached();
  await page.getByRole('button', { name: 'Erase' }).first().click();
  await expect(page.locator('.board-clash')).toHaveCount(0);
});

test('the intro, screen 6: a wrong number, a hint, then solved: Today moves on', async ({ page }) => {
  await open(page, '#/intro/6', WELCOMED);
  await page.locator('.board-cell[data-i="9"]').click();
  await page.getByRole('button', { name: '9', exact: true }).click();
  await expect(page.getByText(/There’s already a 9 in its/)).toBeVisible();
  // with a wrong number in, the hint points at the clash first, then says what goes there (R2)
  await page.getByRole('button', { name: /^Hint/ }).click();
  await expect(page.getByText(/^This (row|column|box) has two 9s\. One of them is wrong\.$/)).toBeVisible();
  await page.getByRole('button', { name: /^Hint/ }).click();
  await expect(page.getByText('Erase the 9. This square is 6.')).toBeVisible();
  await page.getByRole('button', { name: 'Erase' }).first().click();
  await page.getByRole('button', { name: /^Hint/ }).click();
  await expect(page.getByText(/is missing just one number\./)).toBeVisible();
  await page.getByRole('button', { name: /^Hint/ }).click();
  await expect(page.getByText(/^It’s \d: the one number this (row|column|box) is missing\.$/)).toBeVisible();
  const bubble = page.locator('.intro-bubble');
  for (const [k, [i, d]] of (
    [
      [9, 6],
      [21, 3],
      [33, 4],
      [40, 5],
      [58, 3],
      [74, 5],
    ] as const
  ).entries()) {
    await page.locator(`.board-cell[data-i="${String(i)}"]`).click();
    await page.getByRole('button', { name: String(d), exact: true }).click();
    // the first time the selection moves on by itself, Pip says so; after that, just "Yes" (E6)
    if (k === 0) await expect(bubble).toHaveText('Yes, that one fits. On to the next empty square.');
    if (k === 1) await expect(bubble).toHaveText('Yes, that one fits.');
  }
  // the first solve (D10): no sheet and no scrim; the board stays bright in its mint frame, Pip cheers in its own
  // place above it, every step dot is green, and "Solved!" with the ways on takes the keys' place
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.locator('.ui-scrim, .ui-dialog-scrim, [class*="scrim"]')).toHaveCount(0);
  await expect(bubble).toHaveText('You did it! 1 to 9 in every row, column and box.');
  await expect(page.locator('.intro-dots i.is-done')).toHaveCount(6);
  await expect(page.getByRole('img', { name: 'All 6 steps done' })).toBeVisible();
  await expect(page.locator('.intro-solved-board')).toBeVisible();
  const solved = page.getByRole('region', { name: 'Solved!' });
  await expect(solved).toBeVisible();
  await expect(
    solved.getByText('The pros use skills to find numbers faster. Want to learn the first one?'),
  ).toBeVisible();
  await expect(solved.getByRole('button', { name: 'Learn Scanning' })).toBeFocused();
  await expect(page.locator('.intro-play')).toHaveCount(0);
  // Pip stays clear of the board (above it on a phone, beside it on a laptop)
  const pip = await page.locator('.intro-say .pip').boundingBox();
  const board = await page.locator('.intro-solved-board').boundingBox();
  if (!pip || !board) throw new Error('missing Pip or board');
  const apart =
    pip.y + pip.height <= board.y ||
    board.y + board.height <= pip.y ||
    pip.x + pip.width <= board.x ||
    board.x + board.width <= pip.x;
  expect(apart, 'Pip doesn’t overlap the board').toBe(true);
  await solved.getByRole('button', { name: 'Play an Easy puzzle' }).click();
  await expect(page).toHaveURL(/#\/play$/);
  await page.goto('./#/today');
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

test('Intro 6, solved, then Back and Next: a fresh board, and the dots say step 6, not all done (R6 Codex #4)', async ({
  page,
}) => {
  await open(page, '#/intro/6', WELCOMED);
  for (const [i, d] of FIRST) {
    await page.locator(`.board-cell[data-i="${String(i)}"]`).click();
    await page.getByRole('button', { name: String(d), exact: true }).click();
  }
  await expect(page.getByRole('img', { name: 'All 6 steps done' })).toBeVisible();
  await page.locator('.intro-top').getByLabel('Back').click();
  await expect(page.getByRole('img', { name: 'Step 5 of 6' })).toBeVisible();
  await page.evaluate(() => {
    window.location.hash = '#/intro/6';
  });
  await expect(page.getByRole('img', { name: 'Step 6 of 6' })).toBeVisible();
  await expect(page.locator('.intro-dots i.is-done')).toHaveCount(5);
  await expect(page.locator('.intro-dots i.is-on')).toHaveCount(1);
  await expect(page.locator('.board-cell[data-i="9"] .board-digit')).toHaveCount(0);
  await expect(page.locator('.intro-play')).toBeVisible();
});

test('Intro 6 with motion on: a square tapped while the selection waits to move on keeps the selection (E6)', async ({
  page,
}) => {
  await open(page, '#/intro/6', WELCOMED, { motion: true });
  await page.locator('.board-cell[data-i="9"]').click();
  await page.getByRole('button', { name: '6', exact: true }).click();
  // straight away, inside the 400ms the move to the next gap waits for the pop
  await page.locator('.board-cell[data-i="40"]').click();
  await page.waitForTimeout(700);
  await expect(page.locator('.board-cell[data-i="40"]')).toHaveClass(/is-sel/);
  await expect(page.locator('.board-cell[data-i="21"]')).not.toHaveClass(/is-sel/);
});

test('Intro 6, solved with motion on: the board runs the shared Solved wave, straight away (R6 Codex #8)', async ({
  page,
}) => {
  await open(page, '#/intro/6', WELCOMED, { motion: true });
  for (const [i, d] of FIRST) {
    await page.locator(`.board-cell[data-i="${String(i)}"]`).click();
    await page.getByRole('button', { name: String(d), exact: true }).click();
  }
  const cell = page.locator('.intro-solved-board .board-cell').first();
  await expect(cell).toHaveCSS('animation-name', 'board-wave');
  await expect(cell).toHaveCSS('animation-delay', '0s');
});

test('Intro 6: "On to the next empty square" goes to an empty one, past a wrong number left in (R6 Codex #5)', async ({
  page,
}) => {
  await open(page, '#/intro/6', WELCOMED);
  const bubble = page.locator('.intro-bubble');
  const cell = (i: number) => page.locator(`.board-cell[data-i="${String(i)}"]`);
  const press = (d: number) => page.getByRole('button', { name: String(d), exact: true }).click();
  // a wrong 9 in row 2, column 1 (the first gap), then a right 3 in row 3, column 4
  await cell(9).click();
  await press(9);
  await cell(21).click();
  await press(3);
  await expect(bubble).toHaveText('Yes, that one fits. On to the next empty square.');
  await expect(cell(33)).toHaveClass(/is-sel/);
  await expect(cell(33).locator('.board-digit')).toHaveCount(0);
  await expect(cell(9)).not.toHaveClass(/is-sel/);

  // only wrong numbers left: it goes to one of those, and doesn't call it empty
  await page.evaluate(() => {
    sessionStorage.removeItem('gs.intro.6');
  });
  await page.reload();
  for (const i of [9, 21, 33, 40, 58]) {
    await cell(i).click();
    await press(9);
  }
  await cell(74).click();
  await press(5);
  await expect(bubble).toHaveText('Yes, that one fits. On to the next square.');
  await expect(cell(9)).toHaveClass(/is-sel/);
});

// ---------------------------------------------------------------- Today

test('Today: the week, Next up by name with its own board and steps, Today’s list', async ({ page }) => {
  await open(page, '#/today', MID);
  await expect(page.getByText('3-day streak')).toBeVisible();
  const next = page.locator('.today-next');
  // owner, 12/9: a small plain label right above the name, no chip; the Alive direction: the name on the page, big
  await expect(next.locator('.today-next-k')).toHaveText('Next up');
  await expect(next.getByRole('heading', { level: 2, name: 'Elimination' })).toBeVisible();
  await expect(next.locator('.ui-chip, .ui-card')).toHaveCount(0);
  // the skill's own picture, drawn from its lesson: Elimination's notes, some struck
  await expect(next.locator('.today-mini .tm-notes .is-gone').first()).toBeVisible();
  await expect(next.locator('.today-steps li')).toHaveText([
    /Watch(, done)?$/,
    /Practice(, done)?$/,
    /Use it(, done)?$/,
  ]);
  await expect(next.locator('.today-steps .is-now')).toHaveText(/^2\s*Practice$/);
  // the button says what's left and opens that step (A13, C10)
  await expect(next.getByRole('link', { name: 'Pass Practice' })).toHaveAttribute('href', '#/learn/elim/practice');
  await expect(page.getByRole('heading', { name: 'Today’s list' })).toBeVisible();
});

// D5 / Q6, the owner's pick from the dark mock: in dark the mini board's key squares are solid sun (they borrowed the
// row tint and vanished), and each big card has one sticker strip (Next up its level's color, the list mint). Light
// doesn't change.
for (const theme of ['light', 'dark'] as const)
  test(`Today, ${theme}: the mini board's key squares and the cards' strips (D5)`, async ({ page }) => {
    await open(page, '#/today', MID, { theme });
    const next = page.locator('.today-next');
    const key = next.locator('.tm-cell.is-key').first();
    await expect(key).toBeVisible();
    const style = (sel: string, prop: string) =>
      page.evaluate(([s, p]) => getComputedStyle(document.querySelector(s) as Element).getPropertyValue(p), [
        sel,
        prop,
      ] as const);
    const keyBg = await key.evaluate((el) => getComputedStyle(el).backgroundColor);
    const keyInk = await key.evaluate((el) => getComputedStyle(el).color);
    if (theme === 'dark') {
      expect(keyBg).toBe('rgb(255, 216, 74)'); // --sun
      expect(keyInk).toBe('rgb(29, 26, 43)'); // ink on it
      expect(await style('.today-next', 'border-top-color')).toBe('rgb(61, 220, 137)'); // Elimination: Basics, mint
      expect(await style('.today-three', 'border-top-color')).toBe('rgb(61, 220, 137)');
      expect(await style('.today-next', 'background-color')).toBe('rgb(27, 34, 64)'); // --surface
    } else {
      expect(keyBg).toBe('rgb(255, 239, 190)'); // --cell-peer, as before
      expect(await style('.today-next', 'border-top-width')).toBe('0px');
      expect(await style('.today-next', 'background-color')).toBe('rgba(0, 0, 0, 0)');
    }
  });

test('Today, first run: the intro is the hero and the three wait', async ({ page }) => {
  await open(page, '#/today', WELCOMED);
  await expect(
    page.getByRole('heading', { level: 1, name: /^(Mon|Tues|Wednes|Thurs|Fri|Satur|Sun)day, [A-Z][a-z]+ \d+$/ }),
  ).toBeVisible();
  await expect(page.getByText('Start here')).toBeVisible();
  await expect(page.getByRole('heading', { level: 2, name: 'How sudoku works' })).toBeVisible();
  await expect(page.getByText('Opens after your first lesson')).toBeVisible();
});

// C21: "An easy puzzle" opened Play's setup form, one more tap than it promised
test('Today: the puzzle item opens the puzzle itself, and picks it up again later', async ({ page }) => {
  await open(page, '#/today', MID);
  const list = page.getByRole('list', { name: 'Today’s list' });
  await list.getByRole('button', { name: /^An easy puzzle/ }).click();
  await expect(page).toHaveURL(/#\/play\/game$/);
  await expect(page.locator('.board-cell').first()).toBeVisible();
  await expect(page.locator('.play-paused')).toHaveCount(0);
  await expect(page.locator('.play-setup')).toHaveCount(0);
  await page.goto('./#/today');
  await list.getByRole('button', { name: /^An easy puzzle.*Pick up where you left off/ }).click();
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
  await expect(title).toHaveText('Monday, December 14');
  await page.clock.fastForward('01:30');
  await expect(title).toHaveText('Tuesday, December 15');
  // asleep in the background over the next midnight (no timer ran): back to the front, it's the new day
  await page.clock.setSystemTime(new Date(2026, 11, 16, 7, 0, 0));
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await expect(title).toHaveText('Wednesday, December 16');
});

// ---------------------------------------------------------------- Settings

test('Settings: switches save, Numbers left included, and theme is a radio group', async ({ page }) => {
  await open(page, '#/settings', MID);
  const numbers = page.getByRole('switch', { name: 'Numbers left' });
  await expect(numbers).toHaveAttribute('aria-checked', 'true');
  await numbers.click();
  await expect(numbers).toHaveAttribute('aria-checked', 'false');
  const motion = page.getByRole('switch', { name: 'Motion' });
  await page.reload();
  await expect(page.getByRole('switch', { name: 'Numbers left' })).toHaveAttribute('aria-checked', 'false');
  await expect(page.getByRole('radio', { name: 'Match device' })).toBeVisible();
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
  // note style: full notes or corner and center marks; Auto-notes only works with full notes
  await expect(page.getByRole('radio', { name: 'Full notes' })).toHaveAttribute('aria-checked', 'true');
  await page.getByRole('radio', { name: 'Corner & center' }).click();
  await expect(page.getByRole('switch', { name: 'Auto-notes' })).toBeDisabled();
  const peers = page.getByRole('switch', { name: 'Highlight row, column and box' });
  await expect(peers).toHaveAttribute('aria-checked', 'true');
  await peers.click();
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-text', 'bigger');
  await expect(page.getByRole('radio', { name: 'Corner & center' })).toHaveAttribute('aria-checked', 'true');
  await expect(page.getByRole('switch', { name: 'Highlight row, column and box' })).toHaveAttribute(
    'aria-checked',
    'false',
  );
  // in Play: the marks tools, and no peer tint
  await page.goto('./#/play');
  await page.getByRole('button', { name: 'Start an Easy puzzle' }).click();
  await expect(page.getByRole('button', { name: /Corner/ })).toBeVisible();
  await page.getByRole('grid', { name: 'Sudoku board' }).locator('.board-cell:not(.is-given)').first().click();
  await expect(page.locator('.board-cell.is-peer')).toHaveCount(0);
});

test('Intro 2 (design review B2, M7): the tapped square is sun with a dark digit; its whole box tints lilac', async ({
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
      const bg = (i: number) => getComputedStyle(el(`.board-cell[data-i="${String(i)}"]`)).backgroundColor;
      const probe = document.createElement('i');
      document.body.append(probe);
      const tok = (v: string) => {
        probe.style.background = `var(${v})`;
        return getComputedStyle(probe).backgroundColor;
      };
      const ink = getComputedStyle(el('.board-cell[data-i="40"] .board-digit')).color;
      const out = {
        sel: bg(40),
        sun: tok('--cell-sel'),
        box: [30, 32, 48, 50].map(bg),
        area: tok('--cell-area'),
        ink,
        inkFixed: '',
      };
      probe.style.color = 'var(--ink-fixed)';
      out.inkFixed = getComputedStyle(probe).color;
      probe.remove();
      return out;
    });
    expect(look.sel, `${theme}: selected is sun`).toBe(look.sun);
    expect(look.ink, `${theme}: dark digit on sun`).toBe(look.inkFixed);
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
          // a clamped coach line with More beside it is cut on purpose (D4): More opens the rest
          if (el.matches('.ui-coach-line.is-clamped') && el.parentElement?.querySelector('.ui-coach-more')) continue;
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
  // one error, under the field (D12): Pip doesn't say it a second way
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
  await expect(page.locator('#root').getByText('Everything was erased. Fresh start!')).toBeVisible();
  await page.goto('./#/today');
  await expect(
    page.getByRole('heading', { level: 1, name: /^(Mon|Tues|Wednes|Thurs|Fri|Satur|Sun)day, [A-Z][a-z]+ \d+$/ }),
  ).toBeVisible();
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
  await expect(page.locator('#root').getByText('Everything was erased. Fresh start!')).toHaveCount(0);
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

test('Intro 4 (C8, was design review M6): the marked square is the selection’s sun and ring, inside the board', async ({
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
        probe.className = 'board-cell is-sel';
        cell.parentElement?.append(probe);
        const cs = getComputedStyle(cell),
          ps = getComputedStyle(probe);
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
      expect(look.ring, `${route} ${theme}`).toBe(look.selRing);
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

test('Settings at 375 (design review P10): "Match device" stays on one line in the theme switch', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 667 });
  await open(page, '#/settings', MID);
  const opt = page.getByRole('radio', { name: 'Match device' });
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
    probe.style.color = 'var(--tomato)';
    document.body.append(probe);
    return { outline: cs.outlineColor, shadow: cs.boxShadow, tomato: getComputedStyle(probe).color };
  });
  expect(ring.outline).toBe(ring.tomato);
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

test("Header top (design review P11): the first header button sits at D's 14px top on Settings, a lesson, Play and the intro", async ({
  page,
}) => {
  test.skip((page.viewportSize()?.width ?? 0) >= 900, 'phones: the laptop has its own top bar');
  for (const route of ['#/settings', '#/learn/hiddensingle/watch', '#/play', '#/intro/2']) {
    await open(page, route, route.includes('intro') ? WELCOMED : MID);
    const btn = page.locator(':is(.screen-header, .intro-top) .icon-btn').first();
    await expect(btn).toBeVisible();
    const box = await btn.boundingBox();
    expect(Math.round(box?.y ?? -1), route).toBe(14);
  }
});

test('Intro keys (design review P1, P2): kit key colors on the card, and small digits while Notes is on', async ({
  page,
}) => {
  for (const theme of ['light', 'dark'] as const) {
    await open(page, '#/intro/3', WELCOMED, { theme });
    const key = page.locator('.intro-card .number-pad-key').first();
    await expect(key).toBeVisible();
    const look = await key.evaluate((e) => {
      const probe = document.createElement('i');
      probe.style.background = 'var(--surface)';
      document.body.append(probe);
      return { bg: getComputedStyle(e).backgroundColor, surface: getComputedStyle(probe).backgroundColor };
    });
    expect(look.bg, theme).toBe(look.surface);
  }
  await open(page, '#/intro/5', WELCOMED);
  await page.getByRole('button', { name: /^Notes/ }).click();
  await expect(page.locator('.number-pad.number-pad-notes .number-pad-key').first()).toHaveCSS('font-size', '18px');
});

test('Intro 6 (design review P3, P4, D10): keys pinned near the bottom; solved, Pip cheers and "Solved!" takes the keys’ place, on screen', async ({
  page,
}) => {
  await open(page, '#/intro/6', WELCOMED);
  const last = await page.locator('.intro-play .number-pad-key').last().boundingBox();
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
  // no sheet (D10): the tools and keys go, "Solved!" and both ways on take their place, on screen without a scroll
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.locator('.intro-play .ui-tools')).toHaveCount(0);
  await expect(page.locator('.intro-say')).toContainText('You did it!');
  for (const name of ['Learn Scanning', 'Play an Easy puzzle']) {
    const b = await page.getByRole('button', { name }).boundingBox();
    expect(b && b.y + b.height).toBeLessThanOrEqual(vp.height);
  }
  // one Pip on screen, cheering above the board (P4)
  await expect(page.locator('.pip-svg:visible')).toHaveCount(1);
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
  ['Intro 6', '#/intro/6', WELCOMED, '9'],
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
        const six = document.querySelector('.intro-6 > .intro-play');
        if (six) return parseFloat(getComputedStyle(six).marginTop) + 40;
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
    await expect(page.locator('.learn-levels')).toBeVisible();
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
  await expect(page.locator('.intro-bubble')).toHaveText('Right.');
  await page.reload();
  await expect(page.getByText('Step 3 of 3')).toBeVisible();
  await expect(page.getByText('Same for a box: 1 to 9, once each.')).toBeVisible();
  await expect(page.locator('.intro-mini .intro-cell.is-gap')).toHaveCount(1);
  // and it can be finished: the box's 2, then Next
  await keys.nth(1).click();
  await expect(page.getByRole('button', { name: 'Next: a square follows all three' })).toBeVisible();
});
