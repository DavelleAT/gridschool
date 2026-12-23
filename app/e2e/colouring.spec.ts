import { expect, test, type Page } from '@playwright/test';

test.skip(({ viewport }) => viewport?.width !== 402, 'phone');

async function openLesson(page: Page, stage: string, theme = 'light') {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.addInitScript((theme) => {
    const done = { stage: 'done', mastered: true, learned: true, passed: true, seen: true, applied: true };
    localStorage.setItem(
      'stillgrid-training',
      JSON.stringify({
        v: 7,
        welcomed: true,
        theme,
        prefs: { shapes: true },
        lessons: location.hash.endsWith('/mastered') ? { colouring: done, scan: done } : {},
      }),
    );
  }, theme);
  await page.goto('./#/learn/' + stage);
}

async function rejectOne(page: Page) {
  await openLesson(page, 'colouring/useit');
  const cell = page.locator('.board-cell[data-i="25"]');
  await expect(cell).toHaveText('4567');
  await cell.click();
  await page.keyboard.press('1');
  await expect(cell).toHaveText('1');
  return cell;
}

test('Erase dismisses a rejected number without changing notes or mistakes', async ({ page }) => {
  const cell = await rejectOne(page);
  await page.getByRole('button', { name: 'Erase', exact: true }).click();
  await expect(cell).toHaveText('4567');
  await expect(page.getByText('Mistakes: 1 of 3', { exact: true })).toBeVisible();
});

test('Notes reveals the original notes before Erase clears them', async ({ page }) => {
  const cell = await rejectOne(page);
  await page.getByRole('button', { name: /^Notes:/ }).click();
  await expect(cell).toHaveText('4567');
  await page.getByRole('button', { name: 'Erase', exact: true }).click();
  await expect(cell).toHaveText('');
});

test('small Use it warning stays at the edge, clear of the number', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  const cell = await rejectOne(page);
  const warning = await cell.evaluate((el) => {
    const style = getComputedStyle(el, '::after');
    const box = el.getBoundingClientRect();
    const number = el.querySelector('.board-digit')!.getBoundingClientRect();
    return { img: style.backgroundImage, border: style.borderStyle, width: parseFloat(style.borderWidth),
      gap: Math.min(number.top-box.top,box.bottom-number.bottom,number.left-box.left,box.right-number.right) };
  });
  expect(warning.img).toBe('none');
  expect(warning.border).toBe('dashed');
  expect(warning.width).toBeGreaterThanOrEqual(1);
  expect(warning.gap).toBeGreaterThanOrEqual(warning.width);
});
