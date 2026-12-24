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
    const shape = el.querySelector('.board-shape');
    if (!shape) throw new Error('Missing warning');
    const style = getComputedStyle(shape);
    const box = el.getBoundingClientRect();
    const number = el.querySelector('.board-digit')?.getBoundingClientRect();
    if (!number) throw new Error('Missing rejected number');
    return {
      img: style.backgroundImage,
      border: style.borderStyle,
      width: parseFloat(style.borderWidth),
      gap: Math.min(number.top - box.top, box.bottom - number.bottom, number.left - box.left, box.right - number.right),
    };
  });
  expect(warning.img).toBe('none');
  expect(warning.border).toBe('dashed');
  expect(warning.width).toBeGreaterThanOrEqual(1);
  expect(warning.gap).toBeGreaterThanOrEqual(warning.width);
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

for (const theme of ['light', 'dark']) {
  test(theme + ' Mastered Coloring distinguishes both lit groups by shape and ring', async ({ page }) => {
    await openLesson(page, 'colouring/mastered', theme);
    const role = async (selector: string) =>
      page
        .locator('.rp-lit' + selector)
        .first()
        .evaluate((el) => {
          const marker = el.querySelector('.rp-symbol');
          return {
            ring: getComputedStyle(el, '::before').boxShadow,
            shape: marker && getComputedStyle(marker).clipPath,
            width: marker?.getBoundingClientRect().width ?? 0,
          };
        });
    const a = await role('.rp-a');
    const b = await role('.rp-b');
    expect(a.ring).not.toBe(b.ring);
    expect(a.shape).toContain('circle');
    expect(b.shape).toContain('polygon');
    expect(Math.min(a.width, b.width)).toBeGreaterThanOrEqual(7);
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

for (const skill of ['colouring', 'scan']) {
  test(skill + ' replay links clear the givens and follow the lesson endpoints', async ({ page }) => {
    await openLesson(page, skill + '/mastered');
    const links = page.locator(skill === 'scan' ? '.rp-look' : '.rp-chain');
    await links.first().waitFor({ state: 'attached' });
    const lines = await links.evaluateAll((nodes) =>
      nodes.map((el) => {
        const [x, y, a, b] = ['x1', 'y1', 'x2', 'y2'].map((attr) => Number(el.getAttribute(attr))) as [
          number,
          number,
          number,
          number,
        ];
        return { x, y, a, b };
      }),
    );
    const givens = await page
      .locator('.rp .board-cell')
      .evaluateAll((cells) => cells.flatMap((el, i) => (el.querySelector('.board-digit:not(.rp-landed)') ? [i] : [])));
    expect(givens.length).toBeGreaterThan(10);
    for (const { x, y, a, b } of lines) {
      if (skill === 'scan') expect(x === a || y === b).toBe(true);
      for (const i of givens) {
        const dx = a - x,
          dy = b - y,
          u = (i % 9) + 0.5 - x,
          v = Math.floor(i / 9) + 0.5 - y;
        const t = Math.max(0, Math.min(1, (u * dx + v * dy) / (dx * dx + dy * dy)));
        expect(Math.hypot(u - t * dx, v - t * dy)).toBeGreaterThanOrEqual(0.29);
      }
    }
    if (skill === 'colouring') {
      // Column 8 links the two bottom-right 9s, with gaps for the 5 and 1.
      const vertical = lines.filter((l) => l.x === l.a && l.x > 7.8 && l.x < 7.84);
      expect(vertical.length).toBeGreaterThanOrEqual(2);
      expect(vertical.some((l) => l.y < 1.05)).toBe(true);
      expect(vertical.some((l) => l.b > 3.6)).toBe(true);
    }
  });
}
