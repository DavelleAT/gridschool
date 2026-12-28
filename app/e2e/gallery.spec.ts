import { devBase } from './ports';
// The UI kit gallery (?ui), at 402x874, 375x667 and 1280x800, in Chromium and WebKit, with the page light and
// dark (each section already shows light and dark side by side). Checks, computed from the live page:
// no console errors, no sideways scroll, AA text contrast against the real colors behind each text, 44px tap
// targets (board squares excepted, per D-screens), a visible focus ring on every Tab stop, the board's keyboard,
// the dialog, and motion off.
import { addBoardLayers, type BoardLayers } from './board-layers';
import { expect, test, type Page } from './test';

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

async function open(page: Page, query = '') {
  await page.goto(devBase + '?ui' + query);
  // Vite's own dev server sends this page as some 140 files, one by one: a slow GitHub machine with four tests at once
  // needs more than five seconds for that. Only this wait is longer
  await expect(page.getByRole('heading', { level: 1, name: 'gridschool: UI kit' })).toBeVisible({ timeout: 15_000 });
  await page.evaluate(() => document.fonts.ready);
  // this page sets its theme after it draws: let the colors finish fading before anything is measured
  await expect
    .poll(() =>
      page.evaluate(async () => {
        await new Promise((r) => setTimeout(r, 60));
        return document.getAnimations().filter((a) => a instanceof CSSTransition).length;
      }),
    )
    .toBe(0);
}

// In-page color math, shared by the checks below (added once per page).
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
    // the solid color behind an element: its own background and its ancestors', composited
    const bgOf = (el: Element): RGBA => {
      const layers: RGBA[] = [];
      for (let e: Element | null = el; e; e = e.parentElement) {
        let c = parse(getComputedStyle(e).backgroundColor);
        // a chosen option's color is the cover that slides behind it
        if (e.matches('.ui-seg-opt[aria-checked="true"]'))
          c = parse(getComputedStyle(e.parentElement as Element, '::before').backgroundColor);
        // a color on its own full-cover layer is the element's background
        if (c[3] === 0) {
          const a = getComputedStyle(e, '::after');
          if (
            a.content !== 'none' &&
            a.position === 'absolute' &&
            [a.top, a.right, a.bottom, a.left].every((v) => v === '0px')
          )
            c = parse(a.backgroundColor);
        }
        if (e.matches('.board-cell'))
          layers.push(...(window as unknown as { __boardLayers: BoardLayers }).__boardLayers(e, parse));
        else if (c[3] > 0) layers.push(c);
        if (layers.some((l) => l[3] >= 1)) break;
      }
      let acc: RGBA = [1, 1, 1, 1];
      for (const l of layers.reverse()) acc = over(l, acc);
      return acc;
    };
    const opacityOf = (el: Element) => {
      let o = 1;
      for (let e: Element | null = el; e; e = e.parentElement) o *= Number(getComputedStyle(e).opacity);
      return o;
    };
    const exempt = (el: Element) =>
      !!el.closest('[aria-hidden="true"], :disabled, [aria-disabled="true"], .ui-row-off, .sr-only, svg');
    w.__cm = { parse, over, ratio, bgOf, opacityOf, exempt };
  });
}

for (const theme of ['light', 'dark'] as const) {
  test.describe(`page ${theme}`, () => {
    test('loads with no sideways scroll', async ({ page }) => {
      await open(page, `&theme=${theme}&motion=off`);
      expect(await page.evaluate(() => document.documentElement.dataset.theme)).toBe(theme);
      const { scroll, client } = await page.evaluate(() => ({
        scroll: document.documentElement.scrollWidth,
        client: document.documentElement.clientWidth,
      }));
      expect(scroll, 'page is wider than the window').toBeLessThanOrEqual(client);
      // every section shows both themes
      expect(await page.locator('.gal-pane[data-theme="light"]').count()).toBeGreaterThan(10);
      expect(await page.locator('.gal-pane[data-theme="dark"]').count()).toBe(
        await page.locator('.gal-pane[data-theme="light"]').count(),
      );
    });

    test('every text passes AA contrast against what is behind it', async ({ page }) => {
      await open(page, `&theme=${theme}&motion=off`);
      await addColorMath(page);
      const fails = await page.evaluate(() => {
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
        const walker = document.createTreeWalker(document.querySelector('.gal') as Element, NodeFilter.SHOW_TEXT);
        let checked = 0;
        for (let n = walker.nextNode(); n; n = walker.nextNode()) {
          const el = n.parentElement;
          if (!el || seen.has(el) || !n.textContent?.trim()) continue;
          seen.add(el);
          if (cm.exempt(el)) continue;
          const r = el.getBoundingClientRect();
          if (r.width === 0 || r.height === 0) continue;
          const cs = getComputedStyle(el);
          const bg = cm.bgOf(el);
          const fg0 = cm.parse(cs.color);
          const fg = cm.over([fg0[0], fg0[1], fg0[2], fg0[3] * cm.opacityOf(el)], bg);
          const size = parseFloat(cs.fontSize);
          const large = size >= 24 || (size >= 18.66 && Number(cs.fontWeight) >= 700);
          const need = large ? 3 : 4.5;
          const ratio = cm.ratio(fg, bg);
          checked++;
          if (ratio < need)
            out.push(
              `${ratio.toFixed(2)} < ${need}: "${n.textContent.trim().slice(0, 30)}" (${el.className || el.tagName}) in ${el.closest('[data-theme]')?.getAttribute('data-theme') ?? 'page'}`,
            );
        }
        return { out, checked };
      });
      expect(fails.checked, 'texts checked').toBeGreaterThan(200);
      expect(fails.out).toEqual([]);
    });

    test('tap targets are 44px or more (board squares excepted)', async ({ page }) => {
      await open(page, `&theme=${theme}&motion=off`);
      const small = await page.evaluate(() =>
        [...document.querySelectorAll('.gal :is(button, a[href], [role="switch"], [role="radio"], input)')]
          .filter((el) => !el.closest('.board, .is-pressed'))
          .map((el) => ({ el, r: el.getBoundingClientRect() }))
          .filter(({ r }) => r.width > 0 && (r.width < 44 - 0.5 || r.height < 44 - 0.5))
          .map(
            ({ el, r }) =>
              `${el.getAttribute('aria-label') ?? el.textContent.trim()}: ${Math.round(r.width)}x${Math.round(r.height)}`,
          ),
      );
      expect(small).toEqual([]);
    });

    test('every Tab stop shows a 3:1 focus ring', async ({ page }) => {
      // more than 80 stops, one at a time: a slow GitHub machine needs longer than 20 seconds in WebKit
      test.setTimeout(60_000);
      await open(page, `&theme=${theme}&motion=off`);
      await addColorMath(page);
      await page.keyboard.press('Tab'); // keyboard mode, so programmatic focus shows :focus-visible
      const stops = await page.evaluate(() =>
        [...document.querySelectorAll<HTMLElement>('.gal :is(button, a[href], [tabindex="0"], [role="switch"])')]
          .filter(
            (el) => el.tabIndex >= 0 && !(el as HTMLButtonElement).disabled && el.getBoundingClientRect().width > 0,
          )
          .map((el, k) => {
            el.dataset.stop = String(k);
            return k;
          }),
      );
      expect(stops.length).toBeGreaterThan(80);
      const bad: string[] = [];
      for (const k of stops) {
        const res = await page.evaluate((k) => {
          type CM = {
            parse: (c: string) => number[];
            ratio: (a: number[], b: number[]) => number;
            bgOf: (el: Element) => number[];
          };
          const cm = (window as unknown as { __cm: CM }).__cm;
          const el = document.querySelector<HTMLElement>(`[data-stop="${k}"]`);
          if (!el) return 'missing';
          el.focus();
          if (document.activeElement !== el) return null; // not focusable after all (e.g. inert)
          const cs = getComputedStyle(el);
          const name = el.getAttribute('aria-label') ?? el.textContent.trim().slice(0, 24);
          if (!el.matches(':focus-visible')) return `${name}: no :focus-visible`;
          if (cs.outlineStyle === 'none' || parseFloat(cs.outlineWidth) < 2) return `${name}: no ring`;
          const ring = cm.parse(cs.outlineColor);
          // a board square's ring is drawn inside it, on the square's own color
          const behind = cm.bgOf(el.matches('.board-cell') ? el : (el.parentElement ?? el));
          const r = cm.ratio(ring, behind);
          return r < 3 ? `${name}: ring ${r.toFixed(2)}:1` : null;
        }, k);
        if (res) bad.push(res);
      }
      expect(bad).toEqual([]);
    });
  });
}

test('the board is one Tab stop; arrows move, digits place, a wrong one is marked', async ({ page }) => {
  await open(page, '&motion=off');
  const board = page.getByRole('grid', { name: 'Practice board' });
  const stops = await board.locator('[tabindex="0"]').count();
  expect(stops).toBe(1);
  // tab from the square before the board's tools: focus lands on the board's one stop
  await board.locator('[tabindex="0"]').focus();
  const sel = () => page.evaluate(() => document.activeElement?.getAttribute('aria-label'));
  expect(await sel()).toBe('Row 2, column 7, empty, notes 3 4 8');
  await page.keyboard.press('ArrowLeft');
  expect(await sel()).toBe('Row 2, column 6, 5, given');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  expect(await sel()).toBe('Row 2, column 8, empty, notes 3 4');
  // Tab leaves the board in one press
  await page.keyboard.press('Tab');
  expect(await page.evaluate(() => document.activeElement?.closest('[role="grid"]') === null)).toBe(true);
  await page.keyboard.press('Shift+Tab');
  expect(await sel()).toBe('Row 2, column 8, empty, notes 3 4');
  // row 2, column 8 is a 4: a 9 is wrong, then a 4 is right
  await page.keyboard.press('9');
  expect(await sel()).toBe('Row 2, column 8, 9, yours, mistake');
  await page.keyboard.press('4');
  expect(await sel()).toBe('Row 2, column 8, 4, yours');
  await page.keyboard.press('Backspace');
  expect(await sel()).toBe('Row 2, column 8, empty');
});

test('notes mode writes notes; color-blind shapes follow their switch', async ({ page }) => {
  await open(page, '&motion=off');
  const tryIt = page.getByRole('region', { name: 'Try it' });
  const board = page.getByRole('grid', { name: 'Practice board' });
  await board.locator('[data-i="16"]').click();
  await tryIt.getByRole('toolbar').getByRole('button', { name: /Notes/ }).click();
  await tryIt
    .getByRole('group', { name: 'Number keys, notes on' })
    .getByRole('button', { name: /^Note 9/ })
    .click();
  await expect(board.locator('[data-i="16"]')).toHaveAttribute('aria-label', 'Row 2, column 8, empty, notes 3 4 9');
  await page.getByRole('switch', { name: 'Color-blind shapes' }).click();
  // a wrong number: its small x
  await tryIt.getByRole('toolbar').getByRole('button', { name: /Notes/ }).click();
  await board.locator('[data-i="16"]').focus();
  await page.keyboard.press('9');
  await expect(board.locator('[data-i="16"] > .board-shape')).toHaveCount(1);
});

test('the dialog: focus inside, Escape closes, focus goes back', async ({ page }) => {
  await open(page, '&motion=off');
  // opened from the keyboard (Safari doesn't focus a button on click, so focus would go back to the page)
  const opener = page.getByRole('button', { name: 'Open the dialog' }).first();
  await opener.focus();
  await page.keyboard.press('Enter');
  const dlg = page.getByRole('dialog', { name: 'Start a new puzzle?' });
  await expect(dlg).toBeVisible();
  expect(await page.evaluate(() => document.activeElement?.textContent)).toBe('Keep playing');
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  expect(await page.evaluate(() => document.activeElement?.textContent)).toBe('Keep playing');
  await page.keyboard.press('Escape');
  await expect(dlg).toBeHidden();
  expect(await page.evaluate(() => document.activeElement?.textContent)).toBe('Open the dialog');
});

test('the toast shows above everything and goes after 2.6s', async ({ page }) => {
  await open(page, '&motion=off');
  await page.getByRole('button', { name: 'Show a toast' }).first().click();
  const toast = page.locator('.ui-toast:not(.ui-toast-inline)');
  await expect(toast).toHaveText('Backup code copied.');
  await expect(toast).toBeHidden({ timeout: 4000 });
});

test('motion off: nothing moves (only fades and color changes, 200ms at most)', async ({ page }) => {
  await open(page, '&motion=off');
  expect(await page.evaluate(() => document.documentElement.dataset.motion)).toBe('off');
  const moving = await page.evaluate(() =>
    document
      .getAnimations()
      .filter((a) => a.playState === 'running')
      .flatMap((a) => {
        const e = a.effect as KeyframeEffect | null;
        const props = (e?.getKeyframes() ?? []).flatMap((k) => Object.keys(k));
        const long = Number(e?.getTiming().duration) > 200 || e?.getTiming().iterations === Infinity;
        return props.some((p) => /transform|translate|scale|rotate/.test(p)) || long
          ? [(a as CSSAnimation).animationName || props.join()]
          : [];
      }),
  );
  expect(moving).toEqual([]);
});

test('motion on: the squares of a page arrive, and a chosen tab’s icon does', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await open(page);
  await page.getByRole('button', { name: 'Play again' }).first().click();
  const running = (name: string) =>
    page.evaluate(
      (name) => document.getAnimations().filter((a) => a instanceof CSSAnimation && a.animationName === name).length,
      name,
    );
  expect(await running('enter-box')).toBeGreaterThan(0);
  const tabs = page.getByRole('navigation', { name: 'Example tabs' }).first();
  await tabs.getByRole('link', { name: 'Learn' }).click();
  expect(await running('tabbar-lit')).toBeGreaterThan(0);
});
