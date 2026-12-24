// What the lesson screens' tests share (Use it, Spot practice, Keep sharp, Mastered): a save to open on, and where
// everything on the screen is.
import { expect, test, type Page } from '@playwright/test';
import type { SaveV1 } from '../src/save';

/** A test that logs an error fails. Call it once at the top of a spec. */
export function noConsoleErrors() {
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
}

export const readSave = (page: Page) =>
  page.evaluate(() => JSON.parse(localStorage.getItem('gsnext.save') ?? '{}') as SaveV1);

/** Opens the app once (it writes a fresh save), changes the save, then opens the route. */
export async function open(page: Page, route: string, theme: 'light' | 'dark' = 'light', mutate?: (s: SaveV1) => void) {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('./');
  await page.waitForFunction(() => !!localStorage.getItem('gsnext.save'));
  const s = await readSave(page);
  s.settings.theme = theme;
  s.app.welcomed = true;
  mutate?.(s);
  s.rev += 1;
  await page.evaluate(
    ([json, th]) => {
      localStorage.setItem('gsnext.save', json);
      localStorage.setItem('gsnext.theme', th);
    },
    [JSON.stringify(s), theme] as const,
  );
  await page.goto('about:blank');
  await page.goto('./#/' + route);
  await expect(page.locator('.stage')).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  await expect(page.locator('.teach-probe')).toHaveCount(0);
}

/** Changes a lesson's saved progress. */
export const lesson = (s: SaveV1, id: string, more: object) => {
  s.learn.lessons[id] = { ...(s.learn.lessons[id] ?? {}), ...more } as never;
};
export const PASSED = { seen: true, warm: true, learned: true, drilled: true, passed: true };
export const MASTERED = { ...PASSED, applied: true, mastered: true, applyDone: ['x'] };

export const SIZES = [
  [320, 568],
  [375, 667],
  [402, 714],
  [402, 874],
  [768, 1024],
  [874, 402],
  [1280, 800],
] as const;

export const cell = (page: Page, i: number) => page.locator(`.stage .board-cell[data-i="${String(i)}"]`);
export const button = (page: Page, name: string | RegExp) =>
  page.getByRole('button', typeof name === 'string' ? { name, exact: true } : { name });

/** Where the board is, whether the page scrolls, and each button or link that wouldn't take a tap in its middle, or is
 *  smaller than 44px. */
export const layout = (page: Page) =>
  page.evaluate(() => {
    const b = document.querySelector('.stage .board')?.getBoundingClientRect();
    const name = (e: HTMLElement) => e.textContent.trim() || e.ariaLabel || e.className;
    const all = [...document.querySelectorAll<HTMLElement>('.stage button:not(:disabled), .stage a[href]')].filter(
      (e) => !e.closest('.board, [inert], .sr-only') && e.getAttribute('aria-disabled') !== 'true',
    );
    return {
      board: b ? { x: b.x, y: b.y, w: b.width, h: b.height } : null,
      out: b ? b.x < -0.5 || b.y < -0.5 || b.right > innerWidth + 0.5 || b.bottom > innerHeight + 0.5 : false,
      down: document.documentElement.scrollHeight - innerHeight,
      wide: document.documentElement.scrollWidth - innerWidth,
      off: all
        .filter((e) => {
          const r = e.getBoundingClientRect();
          const hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
          // a tap area may reach past the edge, as long as 44px of it is on screen
          const on = Math.min(r.bottom, innerHeight) - Math.max(r.y, 0);
          return on < 43.5 || r.right > innerWidth + 0.5 || !hit || !e.contains(hit);
        })
        .map(name),
      small: all
        .filter((e) => {
          const r = e.getBoundingClientRect();
          return r.width < 43.5 || r.height < 43.5;
        })
        .map(name),
    };
  });

/** It all fits: the whole board, no scrolling, and every button takes its own tap. */
export async function fits(page: Page, what: string) {
  const at = await layout(page);
  expect(at.out, `${what}: the whole board is on screen`).toBe(false);
  expect(at.down, `${what}: nothing to scroll`).toBeLessThanOrEqual(0);
  expect(at.wide, `${what}: nothing to scroll sideways`).toBeLessThanOrEqual(0);
  expect(at.off, `${what}: buttons that don't take their own tap`).toEqual([]);
  expect(at.small, `${what}: buttons under 44px`).toEqual([]);
  return at.board;
}
