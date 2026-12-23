/* eslint-disable @typescript-eslint/no-non-null-assertion -- a missing box should fail the test */
// The owner's phone finds after the Alive build (fix round): long names wrap between words, four lesson tabs fit,
// the answer sheet never covers the board, picked squares are sun (not violet), a wrong square stays readable.
import { expect, test, type Page } from '@playwright/test';
import type { SaveV1 } from '../src/save';
import { S, T } from '../src/engine';
import { roundOn } from './round-end';

async function open(page: Page, route: string, theme: 'light' | 'dark', mutate?: (s: SaveV1) => void) {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('./');
  await page.waitForFunction(() => !!localStorage.getItem('gsnext.save'));
  const s = await page.evaluate(() => JSON.parse(localStorage.getItem('gsnext.save') ?? '{}') as SaveV1);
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
  await page.locator('#screen-title').waitFor({ state: 'attached' });
  await page.evaluate(() => document.fonts.ready);
}

const PHONES = [
  [402, 874],
  [375, 667],
  [320, 568],
] as const;

test('Settings: tapping a row’s words flips its switch, once (Codex C20)', async ({ page }) => {
  await open(page, 'settings', 'light');
  for (const name of ['Sound', 'Show mistakes']) {
    const sw = page.getByRole('switch', { name });
    const before = await sw.getAttribute('aria-checked');
    // the row's words, not the section heading ("Sound" is both, E3)
    await page.getByText(name, { exact: true }).and(page.locator(':not(h2)')).click();
    await expect(sw).toHaveAttribute('aria-checked', before === 'true' ? 'false' : 'true');
  }
});

test('Intro 6: a corrected number takes Pip’s complaint with it (Codex C6)', async ({ page }) => {
  await open(page, 'intro/6', 'light');
  const bubble = page.locator('.intro-bubble');
  // the first gap, row 2 column 1, takes a 6; a 9 is already in that row
  await page.locator('.board [data-i="9"]').click();
  await page.getByRole('button', { name: /^9/ }).click();
  await expect(bubble).toContainText('There’s already a 9');
  await page.getByRole('button', { name: /^6/ }).click();
  // the whole line: the first right number also says the selection moves on (E6), and nothing else hangs on
  // (R6 Codex #7: a prefix match let a stale complaint through)
  await expect(bubble).toHaveText('Yes, that one fits. On to the next empty square.');
});

test('Intro 6: after Undo, a right number replaces "Undone. Try another number." (C23)', async ({ page }) => {
  await open(page, 'intro/6', 'light');
  const bubble = page.locator('.intro-bubble');
  await page.locator('.board [data-i="9"]').click();
  await page.getByRole('button', { name: /^9/ }).click();
  await expect(bubble).toContainText('There’s already a 9');
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(bubble).toHaveText('Undone. Try another number.');
  await page.getByRole('button', { name: /^6/ }).click();
  // the whole line: the first right number also says the selection moves on (E6), and nothing else hangs on
  // (R6 Codex #7: a prefix match let a stale complaint through)
  await expect(bubble).toHaveText('Yes, that one fits. On to the next empty square.');
});

test('Today: no skill name breaks inside a word, at 320, 375 and 402 wide', async ({ page }) => {
  for (const [width, height] of PHONES) {
    await page.setViewportSize({ width, height });
    await open(page, 'today', 'light', (s) => {
      Object.assign(s.learn.lessons.scan ?? {}, { mastered: true, passed: true });
    });
    const bad = await page.evaluate(
      (names) => {
        const h = document.querySelector<HTMLElement>('.today-next-t')!;
        return names.flatMap((n) => {
          h.textContent = n;
          h.style.setProperty('--longest', String(Math.max(...n.split(' ').map((w) => w.length))));
          const text = h.firstChild!;
          const broken: string[] = [];
          let i = 0;
          for (const w of n.split(' ')) {
            const r = document.createRange();
            r.setStart(text, i);
            r.setEnd(text, i + w.length);
            if (r.getClientRects().length > 1) broken.push(`${n}: ${w} split`);
            i += w.length + 1;
          }
          if (h.scrollWidth > h.clientWidth + 1) broken.push(`${n}: too wide`);
          return broken;
        });
      },
      T.map((x) => x.name),
    );
    expect(bad, `at ${String(width)}`).toEqual([]);
  }
});

test('a lesson with four steps, all ticked, keeps every tab on screen (bigger text too)', async ({ page }) => {
  for (const [width, height] of PHONES) {
    await page.setViewportSize({ width, height });
    await open(page, 'learn/xwing/useit', 'light', (s) => {
      s.settings.textSize = 'bigger';
      Object.assign(s.learn.lessons.xwing ?? {}, {
        learned: true,
        drilled: true,
        passed: true,
        spot: { level: 2, best: 2, streak: 0, n: 0, prev: '', spent: -1 },
      });
    });
    const tabs = page.locator('.lesson-stage');
    await expect(tabs).toHaveCount(4);
    const last = await tabs.last().boundingBox();
    expect(last!.x + last!.width, `"Use it" at ${String(width)}`).toBeLessThanOrEqual(width - 16);
  }
});

for (const theme of ['light', 'dark'] as const) {
  test(`Practice ${theme}: the answer sheet never covers the board, and a wrong square reads at 4.5:1`, async ({
    page,
  }) => {
    for (const [width, height] of PHONES) {
      await page.setViewportSize({ width, height });
      await open(page, 'learn/hiddensingle/practice', theme, (s) => {
        Object.assign(s.learn.lessons.hiddensingle ?? {}, { warm: true });
        s.learn.sessions['drill:hiddensingle:drill'] = roundOn(S.HIDDEN_SINGLE, 'find');
      });
      const square = page.locator('.q-screen .board-cell:has(.board-notes)').first();
      await square.click();
      // a picked square is the selection's sun, not the violet of "look here"
      const colors = await square.evaluate((e) => {
        const probe = document.createElement('i');
        probe.style.color = 'var(--cell-sel)';
        document.body.append(probe);
        const sun = getComputedStyle(probe).color;
        probe.remove();
        return { sun, bg: getComputedStyle(e).backgroundColor };
      });
      await expect.poll(() => square.evaluate((e) => getComputedStyle(e).backgroundColor)).toBe(colors.sun);
      await page.getByRole('button', { name: 'Check', exact: true }).click();
      const sheet = page.locator('.ui-panel');
      await expect(sheet).toHaveClass(/ui-panel-wrong/);
      const b = await page.locator('.lesson-board-wrap .board').boundingBox();
      const p = await sheet.boundingBox();
      expect(p!.y, `sheet under the board at ${String(width)}`).toBeGreaterThanOrEqual(b!.y + b!.height - 1);
      const head = await page.locator('.lesson-head').boundingBox();
      expect(b!.y, `board clear of the header at ${String(width)}`).toBeGreaterThanOrEqual(head!.y + head!.height - 1);
      const tryAgain = await page.getByRole('button', { name: 'Try again' }).boundingBox();
      expect(tryAgain!.y + tryAgain!.height, `"Try again" on screen at ${String(width)}`).toBeLessThanOrEqual(height);
      const ratio = () =>
        page.locator('.board-cell.m-bad').evaluate((e) => {
          const lum = (c: string) => {
            const [r, g, bl] = (c.match(/[\d.]+/g) ?? []).map(Number);
            const f = (v = 0) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4);
            return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(bl);
          };
          const note = [...e.querySelectorAll('.board-notes i')].find((i) => i.textContent)!;
          const [x, y] = [lum(getComputedStyle(note).color), lum(getComputedStyle(e).backgroundColor)].sort(
            (m, n) => n - m,
          );
          return (x! + 0.05) / (y! + 0.05);
        });
      await expect.poll(ratio).toBeGreaterThanOrEqual(4.5);
    }
  });
}

test('Today: a rest day inside the streak looks and reads different from a missed one', async ({ page }) => {
  // a Sunday, so the week before it is all in view
  await page.clock.setFixedTime(new Date(2026, 11, 13, 12, 0, 0));
  await open(page, 'today', 'light', (s) => {
    Object.assign(s.learn.lessons.scan ?? {}, { mastered: true, passed: true });
    const days = ['2026-12-10', '2026-12-12', '2026-12-13'];
    s.today.days = days;
    s.today.streak = { days, did: {} };
  });
  const day = (name: string) => page.locator('.today-week-day', { hasText: name });
  await expect(day('Friday')).toContainText('rest day');
  // a rest day keeps the streak going but adds no day; the count says "streak", not "in a row" (Codex C19)
  await expect(day('Friday')).toContainText('with no day added');
  await expect(page.locator('.today-week-label')).toHaveText(/^\d+-day streak$/);
  await expect(day('Wednesday')).toContainText('no practice');
  const bg = (name: string) => day(name).evaluate((e) => getComputedStyle(e).backgroundColor);
  expect(await bg('Friday')).not.toBe(await bg('Wednesday'));
});

test.describe('short phones and sideways: the main action is on screen (Codex C8)', () => {
  test.skip(({ viewport }) => (viewport?.width ?? 0) > 899, 'phones only');

  test('320x568 Watch: Next is on screen at every step', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 568 });
    for (const id of ['scan', 'nakedsubset', 'er']) {
      await open(page, `learn/${id}/watch`, 'light');
      const next = page.locator('.watch-next');
      for (let k = 0; k < 40; k++) {
        const box = await next.boundingBox();
        // with room to spare (the lesson header grew 23px in Codex R3 #1, and an 80% board left Next 4px short on CI);
        // CI's taller fonts leave about 18px, macOS about 38px
        expect(box && box.y + box.height, `${id} step ${String(k + 1)}`).toBeLessThanOrEqual(568 - 12);
        if ((await next.textContent()) !== 'Next') break;
        await next.click();
      }
    }
  });

  test('320x568 Spot: Check is on screen, and no "Your best" line before there is one', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 568 });
    for (const id of ['xwing', 'pointing']) {
      await open(page, `learn/${id}/spot`, 'light');
      await expect(page.locator('.lesson-board-wrap')).toBeVisible();
      await expect(page.getByText(/^Your best/)).toHaveCount(0);
      const box = await page.getByRole('button', { name: 'Check', exact: true }).boundingBox();
      expect(box && box.y + box.height, id).toBeLessThanOrEqual(568);
    }
  });

  test('sideways: Check stays at the bottom of the window while the side scrolls', async ({ page }) => {
    await page.setViewportSize({ width: 874, height: 402 });
    await open(page, 'learn/xwing/spot', 'dark');
    const box = await page.getByRole('button', { name: 'Check', exact: true }).boundingBox();
    expect(box && box.y + box.height).toBeLessThanOrEqual(402);
  });
});

test('Intro 3 at 320x568: the column stands beside its question and both rows of keys are on screen (Codex C16)', async ({
  page,
}) => {
  test.skip((page.viewportSize()?.width ?? 0) > 899, 'phones only');
  await page.setViewportSize({ width: 320, height: 568 });
  await open(page, 'intro/3', 'light');
  const missing = await page
    .locator('.intro-strip .intro-cell b')
    .evaluateAll((els) => [1, 2, 3, 4, 5, 6, 7, 8, 9].find((d) => !els.some((e) => e.textContent === String(d))));
  await page
    .getByRole('group', { name: 'Number keys' })
    .getByRole('button', { name: new RegExp('^' + String(missing)) })
    .click();
  await expect(page.locator('.intro-col')).toBeVisible();
  const keys = await page
    .getByRole('group', { name: 'Number keys' })
    .getByRole('button')
    .evaluateAll((els) => Math.max(...els.map((e) => e.getBoundingClientRect().bottom)));
  expect(keys).toBeLessThanOrEqual(568);
});

test('320x568: the tabs dock as a solid bar along the bottom; Today’s list heading is above it; the end of a page clears it (Codex C17)', async ({
  page,
}) => {
  test.skip((page.viewportSize()?.width ?? 0) > 899, 'phones only');
  await page.setViewportSize({ width: 320, height: 568 });
  await open(page, 'today', 'light', (s) => {
    s.app.intro = 'done';
  });
  const bar = await page.locator('nav.tabbar').boundingBox();
  expect(bar && Math.round(bar.x)).toBe(0);
  expect(bar && Math.round(bar.width)).toBe(320);
  expect(bar && Math.round(bar.y + bar.height)).toBe(568);
  const heading = await page.locator('.today-sec-title').first().boundingBox();
  expect(heading && heading.y + heading.height).toBeLessThanOrEqual(bar!.y);
  for (const route of ['today', 'learn', 'play']) {
    await open(page, route, 'light');
    await page.evaluate(() => {
      window.scrollTo(0, document.documentElement.scrollHeight);
    });
    const top = await page.locator('nav.tabbar').evaluate((e) => e.getBoundingClientRect().top);
    const last = await page
      .locator('#main :is(a, button, p, h2, h3)')
      .evaluateAll((els) => Math.max(...els.map((e) => e.getBoundingClientRect().bottom)));
    expect(last, route).toBeLessThanOrEqual(top);
  }
});

test('a miss: focus goes to Try again, and Try again gives it back to the board, not the page (Codex C10)', async ({
  page,
}) => {
  test.skip((page.viewportSize()?.width ?? 0) > 899, 'phones');
  await open(page, 'learn/scan/practice', 'light');
  const cells = page.locator('.lesson-board-wrap .board-cell:not(.is-given)');
  const active = () =>
    page.evaluate(() => {
      const e = document.activeElement;
      return e === document.body || !e ? 'body' : e.closest('.board-cell') ? 'board' : e.textContent.trim();
    });
  for (let i = 0, n = await cells.count(); i < n; i++) {
    await cells.nth(i).click();
    await page.getByRole('button', { name: 'Check', exact: true }).click();
    if (await page.getByRole('button', { name: 'Try again' }).count()) break;
  }
  await expect(page.getByRole('button', { name: 'Try again' })).toBeVisible();
  await expect.poll(active).toBe('Try again');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('button', { name: 'Try again' })).toHaveCount(0);
  await expect.poll(active).toBe('board');
});
