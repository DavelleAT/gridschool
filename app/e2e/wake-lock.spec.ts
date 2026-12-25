// The screen stays awake on an open puzzle, in Play and in Use it, and nowhere else. The browser's wake lock is stood in
// for, so what's held can be counted; the five minutes and the refusals are in useWakeLock.test.tsx.
import { expect, test, type Page } from '@playwright/test';
import { button, noConsoleErrors, open } from './stage-screens';

noConsoleErrors();

/** How many wake locks the page holds. */
const held = (page: Page) => page.evaluate(() => (window as unknown as { held: number }).held);

async function countLocks(page: Page, refuse = false) {
  await page.addInitScript((refuse) => {
    const w = window as unknown as { held: number; asked: number };
    w.held = 0;
    w.asked = 0;
    const request = () => {
      w.asked++;
      if (refuse) return Promise.reject(new DOMException('no', 'NotAllowedError'));
      w.held++;
      const lock = Object.assign(new EventTarget(), {
        released: false,
        release() {
          if (!lock.released) w.held--;
          lock.released = true;
          return Promise.resolve();
        },
      });
      return Promise.resolve(lock);
    };
    Object.defineProperty(navigator, 'wakeLock', { configurable: true, value: { request } });
  }, refuse);
}
/** As when another app or tab comes to the front, and back. */
const hide = (page: Page, hidden: boolean) =>
  page.evaluate((hidden) => {
    Object.defineProperty(document, 'hidden', { configurable: true, value: hidden });
    document.dispatchEvent(new Event('visibilitychange'));
  }, hidden);

test('Play: held on the open puzzle, not on Play, Paused or another screen', async ({ page }) => {
  await countLocks(page);
  await page.goto('./#/play');
  await button(page, 'Start an Easy puzzle').click();
  await expect(page.locator('.board')).toBeVisible();
  await expect.poll(() => held(page)).toBe(1);
  await page.locator('.board-cell:not(.is-given)').first().click();
  expect(await held(page)).toBe(1);
  await button(page, 'Pause').click();
  await expect.poll(() => held(page)).toBe(0);
  await button(page, 'Keep playing').click();
  await expect.poll(() => held(page)).toBe(1);
  await hide(page, true);
  await expect.poll(() => held(page)).toBe(0);
  await hide(page, false);
  await expect.poll(() => held(page)).toBe(1);
  await button(page, 'Leave puzzle').click();
  await expect.poll(() => held(page)).toBe(0);
});

for (const id of ['hiddensingle', 'notes'])
  test(`Use it (${id}): held on the open puzzle, let go on leaving`, async ({ page }) => {
    await countLocks(page);
    await open(page, `learn/${id}/useit`);
    await expect.poll(() => held(page)).toBe(1);
    await page.goto('./#/learn');
    await expect(page.getByRole('heading', { level: 1, name: 'Learn' })).toBeVisible();
    await expect.poll(() => held(page)).toBe(0);
  });

test('refused: the puzzle goes on and nothing is said', async ({ page }) => {
  await countLocks(page, true);
  await page.goto('./#/play');
  await button(page, 'Start an Easy puzzle').click();
  await page.locator('.board-cell:not(.is-given)').first().click();
  await expect.poll(() => page.evaluate(() => (window as unknown as { asked: number }).asked)).toBeGreaterThan(0);
  await expect(page.locator('.ui-toast')).toHaveCount(0);
  await expect(page.locator('.board-cell.is-open')).toHaveCount(1);
});
