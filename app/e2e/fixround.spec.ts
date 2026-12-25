/* eslint-disable @typescript-eslint/no-non-null-assertion -- a missing box should fail the test */
// The owner's phone finds after the Alive build (fix round): long names wrap between words, four lesson tabs fit,
// the answer sheet never covers the board, picked squares are the selection's pink, a wrong square stays readable.
import { expect, test, type Page } from '@playwright/test';
import type { SaveV1 } from '../src/save';
import { S, T, buildDrillTask } from '../src/engine';
import { addBoardLayers, type BoardLayers, type RGBA } from './board-layers';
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

test('The first sudoku: a corrected number takes the complaint with it (Codex C6)', async ({ page }) => {
  await open(page, 'intro/10', 'light');
  const words = page.locator('.stage-voice:not([aria-hidden]) p');
  // row 2 column 5 takes a 4; a 9 is already in that row
  await page.locator('.board [data-i="13"]').click();
  await page.getByRole('button', { name: '9', exact: true }).click();
  await expect(words).toHaveText(/9.*sees? this square\.$/);
  await expect(page.locator('.board-cell.is-awake .board-eyes')).not.toHaveCount(0);
  await page.getByRole('button', { name: '4', exact: true }).click();
  // nothing left of the complaint: no words, no wrong number, nobody looking at it
  await expect(words).toHaveCount(0);
  await expect(page.locator('.board-cell.is-wrong')).toHaveCount(0);
  await expect(page.locator('.board [data-i="13"] .board-digit')).toHaveText('4');
});

test('The first sudoku: Undo takes the wrong number and its complaint back (C23)', async ({ page }) => {
  await open(page, 'intro/10', 'light');
  const words = page.locator('.stage-voice:not([aria-hidden]) p');
  await page.locator('.board [data-i="13"]').click();
  await page.getByRole('button', { name: '9', exact: true }).click();
  await expect(words).toHaveText(/9.*sees? this square\.$/);
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(words).toHaveCount(0);
  await expect(page.locator('.board [data-i="13"] .board-digit')).toHaveCount(0);
});

test('Today: no skill name breaks inside a word, at 320, 375 and 402 wide', async ({ page }) => {
  for (const [width, height] of PHONES) {
    await page.setViewportSize({ width, height });
    await open(page, 'today', 'light', (s) => {
      Object.assign(s.learn.lessons.scan ?? {}, { mastered: true, passed: true });
    });
    const bad = await page.evaluate(
      (names) => {
        const h = document.querySelector<HTMLElement>('.today-head h2')!;
        return names.flatMap((n) => {
          h.textContent = n;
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

for (const theme of ['light', 'dark'] as const) {
  test(`Practice ${theme}: a wrong square's notes still read, at 4.5:1`, async ({ page }) => {
    const x = buildDrillTask(S.HIDDEN_SINGLE, 'find', 'drill', 0, 0).x;
    const wrong = x.b.findIndex((v, i) => !v && i !== x.move?.put?.[0] && (x.m?.[i] ?? 0) > 0);
    for (const [width, height] of PHONES) {
      await page.setViewportSize({ width, height });
      await open(page, 'learn/hiddensingle/practice', theme, (s) => {
        Object.assign(s.learn.lessons.hiddensingle ?? {}, { warm: true });
        s.learn.sessions['drill:hiddensingle:drill'] = roundOn(S.HIDDEN_SINGLE, 'find');
      });
      const square = page.locator(`.ask .board-cell[data-i="${String(wrong)}"]`);
      await square.click();
      await expect(square).toHaveClass(/\bm-no\b/);
      // the flipped fill is drawn over the square (::after), not as its own background
      await addBoardLayers(page);
      const ratio = () =>
        square.evaluate((e) => {
          const parse = (c: string): RGBA => {
            const [r = 0, g = 0, b = 0, a = 1] = (c.match(/[\d.]+/g) ?? []).map(Number);
            return [r, g, b, a];
          };
          const lum = ([r, g, bl]: RGBA) => {
            const f = (v = 0) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4);
            return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(bl);
          };
          const note = [...e.querySelectorAll('.board-notes i')].find((i) => i.textContent)!;
          const [fill] = (window as unknown as { __boardLayers: BoardLayers }).__boardLayers(e, parse);
          if (fill?.[3] !== 1) return 0; // still fading in: ask again
          const [a, b] = [lum(parse(getComputedStyle(note).color)), lum(fill)].sort((m, n) => n - m);
          return (a! + 0.05) / (b! + 0.05);
        });
      await expect.poll(ratio).toBeGreaterThanOrEqual(4.5);
    }
  });
}

test('Today: a rest day keeps the run and isn’t counted: each square names its own day, and nothing says "in a row"', async ({
  page,
}) => {
  await page.clock.setFixedTime(new Date(2026, 11, 13, 12, 0, 0));
  const run = (days: string[]) => (s: SaveV1) => {
    s.app.intro = 'done';
    s.today.days = days;
    s.today.streak = { days, did: {} };
  };
  // Friday off
  await open(page, 'today', 'light', run(['2026-12-10', '2026-12-12', '2026-12-13']));
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Day 3');
  await expect(page.locator('.today-name')).toHaveText(['Thursday', 'Saturday', 'Today']);
  // none off (Codex C19)
  await open(page, 'today', 'light', run(['2026-12-11', '2026-12-12', '2026-12-13']));
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('3 days in a row');
  // three days missed: the run is over, and today is day 1 of a new one
  await open(page, 'today', 'light', run(['2026-12-08', '2026-12-09']));
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Day 1');
  await expect(page.locator('.today-name')).toHaveText(['Today', 'Monday', 'Tuesday']);
});

test('320x568: the tab bar floats whole on screen along the bottom; Today’s button is above it; the end of a page clears it (Codex C17)', async ({
  page,
}) => {
  test.skip((page.viewportSize()?.width ?? 0) > 899, 'phones only');
  await page.setViewportSize({ width: 320, height: 568 });
  await open(page, 'today', 'light', (s) => {
    s.app.intro = 'done';
  });
  const bar = await page.locator('nav.tabbar').boundingBox();
  expect(bar && bar.x).toBeGreaterThanOrEqual(8);
  expect(bar && bar.x + bar.width).toBeLessThanOrEqual(312);
  expect(bar && Math.round(bar.y + bar.height)).toBe(568 - 14);
  const go = await page.locator('.today-go').boundingBox();
  expect(go && go.y + go.height).toBeLessThanOrEqual(bar!.y);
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

test('Today, the first day: the lesson’s picture is big, whole, and clear of its button and the tab bar', async ({
  page,
  browserName,
  viewport,
}) => {
  test.skip(browserName !== 'chromium' || (viewport?.width ?? 0) > 900, 'the sizes are set here: once is enough');
  const cdp = await page.context().newCDPSession(page);
  for (const [w, h, least, bottom = 0] of [
    [320, 568, 76],
    [375, 667, 100],
    [402, 714, 120],
    // opened from the iPhone's Home Screen: the bar at the bottom takes 34px
    [402, 812, 190, 34],
    [402, 874, 220],
    [768, 1024, 220],
    [874, 402, 76],
    [1280, 800, 220],
  ] as const) {
    await page.setViewportSize({ width: w, height: h });
    await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: { bottom } });
    await open(page, 'today', 'light');
    const at = `${String(w)}x${String(h)}`;
    const pic = await page.locator('.today-next .skill-pic').boundingBox();
    const go = await page.locator('.today-go').boundingBox();
    const bar = await page.locator('.tabbar').boundingBox();
    expect(pic?.width, at).toBeGreaterThanOrEqual(least);
    expect((pic?.y ?? 0) + (pic?.height ?? 0), at).toBeLessThan(go?.y ?? 0);
    expect((go?.y ?? 0) + (go?.height ?? 0), at).toBeLessThan(bar?.y ?? 0);
    expect(await page.evaluate(() => document.documentElement.scrollHeight - innerHeight), at).toBeLessThanOrEqual(0);
  }
});

test('Today names the skill that’s slipping and when it was last practiced; one tap practices it, and then the mix is back', async ({
  page,
  browserName,
  viewport,
}) => {
  test.skip(browserName !== 'chromium' || (viewport?.width ?? 0) > 900, 'the sizes are set here: once is enough');
  const cdp = await page.context().newCDPSession(page);
  const ago = (days: number) => Date.now() - days * 86400000;
  const slipped = (s: SaveV1) => {
    s.app.intro = 'done';
    for (const [id, days] of [
      ['nakedsingle', 2],
      ['xwing', 2],
      ['pointing', 22],
    ] as const)
      s.learn.lessons[id] = {
        ...s.learn.lessons[id],
        mastered: true,
        passed: true,
        learned: true,
        drilled: true,
        attempts: [{ ok: true, time: ago(days) }],
      } as never;
  };
  const list = page.locator('.today-list');
  const row = list.getByRole('link', { name: 'Pointing pairs & triples last practiced 3 weeks ago' });
  for (const [w, h, bottom] of [
    [320, 568, 0],
    [375, 667, 0],
    [402, 812, 34],
    [874, 402, 0],
    [1280, 800, 0],
  ] as const) {
    await page.setViewportSize({ width: w, height: h });
    await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: { bottom } });
    await open(page, 'today', 'light', slipped);
    await expect(row).toBeVisible();
    await expect(list.getByText('Spot a mix of skills')).toHaveCount(0);
    await page.evaluate(() => {
      window.scrollTo(0, document.documentElement.scrollHeight);
    });
    const last = await list.locator('.ui-item').last().boundingBox();
    const bar = await page.locator('.tabbar').boundingBox();
    expect((last?.y ?? 0) + (last?.height ?? 0), `${String(w)}x${String(h)}`).toBeLessThanOrEqual(bar?.y ?? 0);
  }
  await row.click();
  await expect(page).toHaveURL(/#\/learn\/pointing\/spot$/);
  await page.locator('.ask .board').waitFor();
  for (const step of ['Hint', 'Where?', 'Show me', 'Do it'])
    await page.getByRole('button', { name: step, exact: true }).click();
  await page.waitForTimeout(500);
  await page.goto('./#/today');
  await expect(list.getByText('Spot a mix of skills')).toBeVisible();
  await expect(row).toHaveCount(0);
});
