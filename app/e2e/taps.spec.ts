/* eslint-disable @typescript-eslint/no-non-null-assertion -- a missing box should fail the test */
// Round R3 (taps, layers and fit): a tap lands on what it looks like it lands on. Each control is hit-tested at its
// centre and 1px inside each edge and corner (elementFromPoint), at the two sizes where it misfired (320x568, 402x874),
// and then tapped for real near its bottom edge.
import { expect, test, type Locator, type Page } from '@playwright/test';
import type { SaveV1 } from '../src/save';

async function open(page: Page, route: string, mutate?: (s: SaveV1) => void) {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('./');
  await page.waitForFunction(() => !!localStorage.getItem('gsnext.save'));
  const s = await page.evaluate(() => JSON.parse(localStorage.getItem('gsnext.save') ?? '{}') as SaveV1);
  s.app.welcomed = true;
  mutate?.(s);
  s.rev += 1;
  await page.evaluate((json) => {
    localStorage.setItem('gsnext.save', json);
  }, JSON.stringify(s));
  await page.goto('about:blank');
  await page.goto('./#/' + route);
  await page.locator('#screen-title').waitFor({ state: 'attached' });
  await page.evaluate(() => document.fonts.ready);
}

/** The points of `el`'s box (inset by `inset` px, and `below` px under its bottom edge) that hit something else. */
async function misses(el: Locator, inset = 1, below = 0): Promise<string[]> {
  return el.evaluate(
    (node, [inset, below]) => {
      const r = node.getBoundingClientRect();
      // a rounded corner's point sits on its curve, not in the box's square corner
      const round = getComputedStyle(node).borderTopLeftRadius;
      const c = (parseFloat(round) || 0) * (round.endsWith('%') ? r.width / 100 : 1) * 0.3 + inset;
      const pts: [number, number][] = [];
      const cx = r.left + r.width / 2,
        cy = r.top + r.height / 2;
      for (const [x, y] of [
        [cx, cy],
        [r.left + inset, cy],
        [r.right - inset, cy],
        [cx, r.top + inset],
        [cx, r.bottom - inset],
        [r.left + c, r.top + c],
        [r.right - c, r.top + c],
        [r.left + c, r.bottom - c],
        [r.right - c, r.bottom - c],
        ...(below
          ? [
              [r.left + c, r.bottom + below],
              [cx, r.bottom + below],
              [r.right - c, r.bottom + below],
            ]
          : []),
      ] as [number, number][])
        pts.push([x, y]);
      const out: string[] = [];
      for (const [x, y] of pts) {
        const hit = document.elementFromPoint(x, y);
        if (!hit || (hit !== node && !node.contains(hit))) {
          const what = hit?.closest('a, button, nav, [role]') ?? hit;
          out.push(
            `(${x.toFixed(0)},${y.toFixed(0)}) → ${what?.tagName ?? 'nothing'} ${(what?.textContent ?? '').trim().slice(0, 20)}`,
          );
        }
      }
      return out;
    },
    [inset, below] as const,
  );
}

const SIZES = [
  [320, 568],
  [402, 874],
] as const;

for (const [w, h] of SIZES) {
  test(`${String(w)}x${String(h)}: New puzzle's two choices take every tap on them, over the tab pill (B1)`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: w, height: h });
    await open(page, 'play');
    // a puzzle on the go, then the same level again: the dialog asks first
    const start = page.getByRole('button', { name: 'Start an Easy puzzle' });
    await start.focus();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('grid', { name: 'Sudoku board' })).toBeVisible();
    await page.goto('./#/play');
    await start.focus();
    await page.keyboard.press('Enter');
    const dlg = page.getByRole('dialog', { name: 'Start a new puzzle?' });
    await expect(dlg).toBeVisible();
    await dlg.evaluate(async (el) => {
      await Promise.allSettled(
        el
          .getAnimations({ subtree: true })
          .filter((a) => a.effect?.getComputedTiming().iterations !== Infinity)
          .map((a) => a.finished),
      );
    });
    for (const name of ['Keep playing', 'Yes, new puzzle']) {
      const btn = dlg.getByRole('button', { name });
      expect(await misses(btn), `${name}: points that miss it`).toEqual([]);
    }
    // the page under the dim takes nothing: not a tap, not Tab
    expect(await page.locator('nav.tabbar').evaluate((n) => n.closest('[inert]') !== null)).toBe(true);
    // a real tap, 2px above the bottom edge, where the Learn tab used to catch it
    // (once the answer takes one: it ignores the tail of a double tap, R7b-F1)
    await expect(dlg.getByRole('button', { name: 'Yes, new puzzle' })).toBeEnabled();
    const yes = (await dlg.getByRole('button', { name: 'Yes, new puzzle' }).boundingBox())!;
    await page.mouse.click(yes.x + yes.width / 2, yes.y + yes.height - 2);
    await expect(dlg).toBeHidden();
    await expect(page).toHaveURL(/#\/play\//);
    await expect(page.getByRole('grid', { name: 'Sudoku board' })).toBeVisible();
    // the page is live again once it closes
    expect(await page.locator('[inert]').count()).toBe(0);
  });

  test(`${String(w)}x${String(h)}: Close takes every tap on it, 44px or more each way (B2)`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: h });
    for (const [what, route] of [
      ['the warm-up', 'learn/pointing/practice'],
      ['Practice', 'learn/xwing/practice'],
      ['a level check', 'learn/checkpoint/basics'],
      ['Spot', 'learn/xwing/spot'],
      ['Use it', 'learn/xwing/useit'],
      ['Mastered', 'learn/scan/mastered'],
    ] as const) {
      await open(page, route, (s) => {
        s.learn.lessons.xwing = { ...(s.learn.lessons.xwing ?? {}), warm: true } as never;
      });
      const close = page.getByRole('button', { name: /^Close the (lesson|check)$/ });
      await expect(close).toBeVisible();
      const b = (await close.boundingBox())!;
      expect(Math.min(b.width, b.height), `${what}: Close's size`).toBeGreaterThanOrEqual(44);
      expect(Math.min(b.x, b.y), `${what}: Close is all on screen`).toBeGreaterThanOrEqual(0);
      expect(await misses(close), `${what}: points that miss Close`).toEqual([]);
      // a real tap 2px above Close's bottom edge closes the screen
      await page.mouse.click(b.x + b.width / 2, b.y + b.height - 2);
      await expect(page, what).toHaveURL(/#\/learn$/);
    }
  });
}
