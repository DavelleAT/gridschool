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

  test(`${String(w)}x${String(h)}: Close takes every tap on it, 44px or more each way; the lesson steps keep their own (B2)`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: w, height: h });
    for (const [what, route, steps] of [
      ['the warm-up', 'learn/pointing/practice', 0],
      ['Practice', 'learn/xwing/practice', 0],
      ['a level check', 'learn/checkpoint/basics', 0],
      ['Spot', 'learn/xwing/spot', 4],
    ] as const) {
      await open(page, route, (s) => {
        s.learn.lessons.xwing = { ...(s.learn.lessons.xwing ?? {}), warm: true } as never;
      });
      const close = page.getByRole('button', { name: /^Close the (lesson|check)$/ });
      await expect(close).toBeVisible();
      const b = (await close.boundingBox())!;
      expect(Math.min(b.width, b.height), `${what}: Close's size`).toBeGreaterThanOrEqual(44);
      expect(Math.min(b.x, b.y), `${what}: Close is all on screen`).toBeGreaterThanOrEqual(0);
      // over the lesson steps it has a 3px lip under it too
      expect(await misses(close, 1, steps ? 2 : 0), `${what}: points that miss Close`).toEqual([]);
      // where the lesson has steps, each still takes taps on its own words and underline
      await expect(page.locator('.lesson-stage')).toHaveCount(steps);
      for (const step of await page.locator('.lesson-stage').all())
        expect(await misses(step, 3), `${(await step.textContent()) ?? ''}: points that miss it`).toEqual([]);
      // a real tap 2px above Close's bottom edge closes the screen; it doesn't open what's under it
      await page.mouse.click(b.x + b.width / 2, b.y + b.height - 2);
      await expect(page, what).toHaveURL(/#\/learn$/);
    }
  });
}

// Codex R3 #1: the steps' tap areas reached 13px under the header, over row 1 of a pinned Practice board (a tap there
// opened Use it). Each step is now a real 44px row inside the header, under Close's lip: nothing under the header
// opens a step, and the board's first row takes its own taps, scrolled to the middle or the end
for (const [w, h] of [...SIZES, [375, 667]] as const) {
  test(`${String(w)}x${String(h)}: the lesson steps take taps only in their own 44px row; row 1 of a scrolled question's board takes its own (Codex R3 #1)`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: w, height: h });
    for (const route of ['learn/notes/useit', 'learn/xwing/spot']) {
      await open(page, route);
      await page.locator('.lesson-board-wrap .board').waitFor();
      for (const to of ['middle', 'end'] as const) {
        await page.evaluate((to) => {
          const max = document.documentElement.scrollHeight - innerHeight;
          window.scrollTo(0, to === 'end' ? max : Math.round(max / 2));
        }, to);
        const at = `${route} ${to}`;
        const r = await page.evaluate(() => {
          const head = document.querySelector('.lesson-head')!.getBoundingClientRect();
          const close = document.querySelector('.lesson-head > .icon-btn')!.getBoundingClientRect();
          const steps = [...document.querySelectorAll('.lesson-stage')].map((e) => {
            const b = e.getBoundingClientRect();
            return { top: b.top, bottom: b.bottom, h: b.height };
          });
          // a line of points 1px under the header, across the window
          const under: string[] = [];
          for (let x = 1; x < innerWidth; x += 4) {
            const hit = document.elementFromPoint(x, head.bottom + 1);
            if (hit?.closest('.lesson-stages, .lesson-head')) under.push(`${String(x)}: ${hit.className}`);
          }
          // row 1 of the board, 2px under its top edge, wherever that is on screen
          const row1: string[] = [];
          for (const c of [...document.querySelectorAll('.lesson-board-wrap .board-cell')].slice(0, 9)) {
            const b = c.getBoundingClientRect();
            if (b.top + 2 < head.bottom || b.top + 2 > innerHeight) continue;
            const hit = document.elementFromPoint(b.left + b.width / 2, b.top + 2);
            if (!hit || !c.contains(hit)) row1.push(`${b.left.toFixed(0)}: ${hit?.className.toString() ?? 'nothing'}`);
          }
          return { head: head.bottom, closeBottom: close.bottom, steps, under, row1 };
        });
        expect(r.under, `${at}: points under the header that hit the header`).toEqual([]);
        expect(r.row1, `${at}: row 1's points that miss their square`).toEqual([]);
        for (const s of r.steps) {
          expect(s.h, `${at}: a step is 44px tall`).toBeGreaterThanOrEqual(44 - 0.5);
          expect(s.bottom, `${at}: a step ends inside the header`).toBeLessThanOrEqual(r.head + 0.5);
          expect(s.top, `${at}: a step starts under Close's 3px lip`).toBeGreaterThanOrEqual(r.closeBottom + 3 - 0.5);
        }
        for (const step of await page.locator('.lesson-stage').all())
          expect(await misses(step), `${at} ${(await step.textContent()) ?? ''}: points that miss it`).toEqual([]);
      }
      // a real tap on row 1 of the pinned board, where Use it used to catch it, stays in Practice
      const pinned = await page.locator('.lesson-board-wrap[data-over]').count();
      if (pinned) {
        const b = (await page.locator('.lesson-board-wrap .board-cell').nth(4).boundingBox())!;
        await page.mouse.click(b.x + b.width / 2, b.y + 3);
        await expect(page).toHaveURL(new RegExp(`#/${route}$`));
      }
    }
  });
}
