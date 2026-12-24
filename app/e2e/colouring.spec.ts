import { expect, test, type Page } from '@playwright/test';

test.skip(({ viewport }) => viewport?.width !== 402, 'phone');

async function openLesson(page: Page, stage: string, theme = 'light') {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.addInitScript((theme) => {
    localStorage.setItem(
      'stillgrid-training',
      JSON.stringify({
        v: 7,
        welcomed: true,
        theme,
        prefs: { shapes: true },
        lessons: {},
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
  await expect(page.getByText('1 of 3 mistakes', { exact: true })).toBeVisible();
});

test('Notes reveals the original notes before Erase clears them', async ({ page }) => {
  const cell = await rejectOne(page);
  await page.getByRole('button', { name: 'Notes', exact: true }).click();
  await expect(cell).toHaveText('4567');
  await page.getByRole('button', { name: 'Erase', exact: true }).click();
  await expect(cell).toHaveText('');
});

test('small phone: with shapes on, a wrong number has its x in the corner of its square, clear of the number’s middle', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  const cell = await rejectOne(page);
  const at = await cell.evaluate((el) => {
    const box = el.getBoundingClientRect();
    const shape = el.querySelector('.board-shape')?.getBoundingClientRect();
    const number = el.querySelector('.board-digit')?.getBoundingClientRect();
    if (!shape || !number) throw new Error('Missing warning');
    return {
      width: shape.width,
      inside: shape.left >= box.left && shape.right <= box.right && shape.top >= box.top && shape.bottom <= box.bottom,
      clear: shape.left > (number.left + number.right) / 2 && shape.bottom < (number.top + number.bottom) / 2,
    };
  });
  expect(at.width).toBeGreaterThanOrEqual(12);
  expect(at.inside).toBe(true);
  expect(at.clear).toBe(true);
});

for (const theme of ['light', 'dark']) {
  test(theme + ' Watch: circles and diamonds leave the 9 whole at both text sizes', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 568 });
    await openLesson(page, 'colouring/watch', theme);
    await expect(page.locator('.teach-words h2')).toBeVisible();
    const marks = page.locator('.board-cell:is(.m-circle, .m-diamond)');
    // step 10: every square in the chain has its color
    for (let k = 2; k <= 10; k++) {
      await page.keyboard.press('ArrowRight');
      await expect(page.locator('.ui-steps')).toHaveAttribute('aria-label', `Step ${String(k)} of 21`);
    }
    await expect(page.locator('.board-cell.m-circle')).toHaveCount(3);
    await expect(page.locator('.board-cell.m-diamond')).toHaveCount(4);
    for (const size of ['default', 'bigger']) {
      await page.evaluate((size) => {
        document.documentElement.dataset.text = size;
      }, size);
      const seen = await marks.evaluateAll((cells) =>
        cells.map((cell) => {
          const note = cell.querySelector('.board-big-note i');
          const mark = getComputedStyle(cell, '::after');
          return {
            text: note?.textContent,
            over: Number(note ? getComputedStyle(note).zIndex : 0),
            font: parseFloat(note ? getComputedStyle(note).fontSize : '0'),
            mark: parseFloat(mark.width),
            // told apart by shape, not only by color
            shape: cell.classList.contains('m-circle') ? mark.borderTopLeftRadius === '50%' : mark.transform !== 'none',
          };
        }),
      );
      for (const m of seen) {
        expect(m.text).toBe('9');
        expect(m.over).toBeGreaterThan(0);
        expect(m.shape).toBe(true);
        expect(m.font).toBeGreaterThanOrEqual(16);
        // a 9 is about half as wide as it is tall
        expect(m.mark).toBeGreaterThanOrEqual(m.font);
      }
    }
  });
}

test('Use it: a rejected 1 is struck in its square, and the 1s it repeats look at it; no line crosses a note', async ({
  page,
}) => {
  const cell = await rejectOne(page);
  await expect(cell).toHaveClass(/is-wrong/);
  const looking = page.locator('.board-cell.is-awake');
  await expect(looking).not.toHaveCount(0);
  expect(await looking.count()).toBeLessThanOrEqual(2);
  for (const one of await looking.all()) {
    await expect(one.locator('.board-digit')).toHaveText('1');
    await expect(one.locator('.board-eyes')).toHaveCount(1);
  }
  await expect(page.locator('.board-overlay line')).toHaveCount(0);
});
