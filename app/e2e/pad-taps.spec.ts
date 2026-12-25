// Fast fingers on the number pad: a second key goes down before the first comes up. Real touches (Chromium's own input),
// because a browser sends no click for either finger then.
import { expect, test, type CDPSession, type Page } from '@playwright/test';

test.skip(({ browserName, hasTouch }) => browserName !== 'chromium' || !hasTouch, 'two fingers at once: Chromium only');

const cell = (page: Page, i: number) => page.locator(`.board [data-i="${String(i)}"]`);
const middle = async (page: Page, name: string) => {
  const b = await page.getByRole('button', { name, exact: true }).boundingBox();
  if (!b) throw new Error('no key ' + name);
  return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
};
async function open(page: Page, notes: boolean) {
  await page.goto('./#/play');
  await page.getByRole('button', { name: 'Start an Easy puzzle' }).click();
  const empty = page.locator('.board-cell:not(.is-given)').first();
  await empty.click();
  const i = Number(await empty.getAttribute('data-i'));
  if (notes) await page.getByRole('button', { name: 'Notes', exact: true }).click();
  return { i, cdp: await page.context().newCDPSession(page) };
}
const touch = (
  cdp: CDPSession,
  type: 'touchStart' | 'touchEnd',
  ...touchPoints: { x: number; y: number; id: number }[]
) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints });

test('two quick taps in Notes write both notes, never a number', async ({ page }) => {
  const { i, cdp } = await open(page, true);
  const one = { ...(await middle(page, 'Note 1')), id: 1 };
  const two = { ...(await middle(page, 'Note 2')), id: 2 };
  await touch(cdp, 'touchStart', one);
  await page.waitForTimeout(40);
  await touch(cdp, 'touchStart', one, two);
  await touch(cdp, 'touchEnd');
  await page.waitForTimeout(600);
  await expect(cell(page, i)).toHaveAttribute('aria-label', /empty, notes 1 2$/);
  await expect(page.locator('.ui-stage-top').getByText(/mistake/)).toHaveCount(0);
  // the same key again, alone: one tap, one change
  await touch(cdp, 'touchStart', one);
  await touch(cdp, 'touchEnd');
  await expect(cell(page, i)).toHaveAttribute('aria-label', /empty, notes 2$/);
});

test('the first finger up first: both notes still', async ({ page }) => {
  const { i, cdp } = await open(page, true);
  const one = { ...(await middle(page, 'Note 1')), id: 1 };
  const two = { ...(await middle(page, 'Note 2')), id: 2 };
  await touch(cdp, 'touchStart', one);
  await touch(cdp, 'touchStart', one, two);
  await touch(cdp, 'touchEnd', two);
  await page.waitForTimeout(500);
  await touch(cdp, 'touchEnd');
  await expect(cell(page, i)).toHaveAttribute('aria-label', /empty, notes 1 2$/);
});

test('one finger held still writes the other kind', async ({ page }) => {
  const { i, cdp } = await open(page, false);
  const one = { ...(await middle(page, '1')), id: 1 };
  await touch(cdp, 'touchStart', one);
  await expect(cell(page, i)).toHaveAttribute('aria-label', /empty, notes 1$/);
  await touch(cdp, 'touchEnd');
  await page.waitForTimeout(100);
  await expect(cell(page, i)).toHaveAttribute('aria-label', /empty, notes 1$/);
});
