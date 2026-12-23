// Review 4, round 7b: the small celebrations, components and wording fixes, one check each.
import { expect, test, type Locator, type Page } from '@playwright/test';
import type { SaveV1 } from '../src/save';
import { S, buildDrillTask, pool, type Technique } from '../src/engine';
import { roundOn } from './round-end';

/** Opens the app once (it writes a fresh save), changes the save, then opens the route. */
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
}
const lesson = (id: string) => (s: SaveV1) => {
  Object.assign((s.learn.lessons[id] ??= {} as never), {
    seen: true,
    learned: true,
    warm: true,
    drilled: true,
    passed: true,
  });
};

test('D25: Restore asks with Back up first as the main button, the same Cancel, and one Pip', async ({ page }) => {
  await open(page, 'settings/backup', lesson('scan'));
  await expect(page.locator('.settings-code')).toContainText('GS1.');
  const code = await page.locator('.settings-code').innerText();
  await page.goto('./#/settings/restore');
  await page.locator('textarea').fill(code);
  await page.getByRole('button', { name: 'Restore', exact: true }).click();
  const ask = page.getByRole('dialog', { name: 'Replace your progress?' });
  const acts = ask.locator('.ui-btn');
  await expect(acts).toHaveText(['Back up first', 'Yes, replace', 'Cancel']);
  await expect(acts.nth(0)).not.toHaveClass(/ui-btn-white/);
  await expect(acts.nth(1)).toHaveClass(/ui-btn-white/);
  await expect(page.locator('.pip-svg:visible')).toHaveCount(1);
  await acts.nth(0).click();
  await expect(page).toHaveURL(/#\/settings\/backup$/);
});

test('E5, D25: About’s row says Why I made this, once, and its note shows one Pip', async ({ page }) => {
  await open(page, 'settings/about');
  await expect(page.getByText('The note from the person')).toHaveCount(0);
  await page.getByRole('button', { name: 'Why I made this' }).click();
  await expect(page.getByRole('dialog', { name: 'Why I made this' })).toBeVisible();
  await expect(page.locator('.pip-svg:visible')).toHaveCount(1);
});

test('E3, E4: Settings says Sound where nothing buzzes, Match device, and what the tint does', async ({ page }) => {
  await open(page, 'settings');
  await expect(page.getByRole('radio', { name: 'Match device' })).toBeVisible();
  const haptics = await page.getByRole('switch', { name: 'Haptics' }).count();
  await expect(page.getByRole('heading', { name: haptics ? 'Sound and touch' : 'Sound', exact: true })).toBeVisible();
  await expect(page.getByText('Tap a square to see its row, column and box.')).toBeVisible();
});

test('D18, D28: New puzzle isn’t the Start over arrow, and an idle Undo is muted at full strength', async ({
  page,
}) => {
  await open(page, 'play');
  await page.getByRole('button', { name: 'Start an Easy puzzle' }).click();
  await expect(page.locator('.play-game .board')).toBeVisible();
  const undo = page.locator('.ui-tools-btn').first();
  await expect(undo).toBeDisabled();
  const look = await undo.evaluate((e) => ({
    opacity: getComputedStyle(e).opacity,
    icon: getComputedStyle(e.querySelector('svg') as Element).color,
    label: getComputedStyle(e).color,
  }));
  expect(look.opacity).toBe('1');
  expect(look.icon).toBe(look.label);
  const fresh = await page.getByRole('button', { name: /new/i }).first().locator('svg').innerHTML();
  await open(page, 'learn/scan/useit', lesson('scan'));
  const again = await page.locator('.ui-tools-btn', { hasText: 'Start over' }).locator('svg').innerHTML();
  expect(fresh).not.toBe(again);
});

test('D21: Use it’s Hint is the paper button Play has', async ({ page }) => {
  await open(page, 'learn/scan/useit', lesson('scan'));
  await expect(page.locator('.ui-coach').getByRole('button', { name: 'Hint' })).toHaveClass(/ui-btn-white/);
});

test.describe('on a small phone', () => {
  test.use({ viewport: { width: 375, height: 667 } });
  test('D19: Full notes’ Use it asks in two lines at most and says Use it once', async ({ page }) => {
    await open(page, 'learn/notes/useit', lesson('notes'));
    const ask = page.locator('.q-title');
    await expect(ask).toHaveText('Write the notes for each marked square.');
    const lines = await ask.evaluate((e) => {
      const r = document.createRange();
      r.selectNodeContents(e);
      return new Set([...r.getClientRects()].map((x) => Math.round(x.top))).size;
    });
    expect(lines).toBeLessThanOrEqual(2);
    await expect(page.getByText('Use it', { exact: true })).toHaveCount(1);
  });
});

test('D23: Watch’s Pip stands up to point, clear of the words', async ({ page }) => {
  await open(page, 'learn/scan/watch');
  await page.getByRole('button', { name: 'Next', exact: true }).click();
  const gap = await page.locator('.watch-say').evaluate((e) => {
    // what's drawn (cap, arm, body), not the empty box round it
    const drawn = [...e.querySelectorAll('.pip-svg :is(path, rect, circle, ellipse)')].map(
      (x) => x.getBoundingClientRect().right,
    );
    return (e.querySelector('.watch-text') as Element).getBoundingClientRect().left - Math.max(...drawn);
  });
  expect(gap).toBeGreaterThanOrEqual(12);
});

test('D30: the coach’s Pip is bigger on a tall phone and a laptop', async ({ page }) => {
  await open(page, 'play');
  await page.getByRole('button', { name: 'Start an Easy puzzle' }).click();
  const pip = page.locator('.play-coach .pip-svg');
  await expect(pip).toBeVisible();
  expect(await pip.evaluate((e) => e.clientWidth || e.getBoundingClientRect().width)).toBeGreaterThanOrEqual(60);
});

test.describe('on a tablet', () => {
  test.use({ viewport: { width: 768, height: 1024 } });
  test('D24: Today’s dark cards keep apart and line up with the level card', async ({ page }) => {
    await open(page, 'today', (s) => {
      s.settings.theme = 'dark';
      s.app.intro = 'skipped';
    });
    const box = async (sel: string) => {
      const b = await page.locator(sel).boundingBox();
      if (!b) throw new Error(sel);
      return b;
    };
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    const [next, list, level] = [await box('.today-next'), await box('.today-three'), await box('.today-side-card')];
    expect(list.x - (next.x + next.width)).toBeGreaterThanOrEqual(20);
    expect(Math.abs(list.x - level.x)).toBeLessThanOrEqual(1);
  });
});

// ---------------------------------------------------------------- Codex's R7b review

const saved = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem('gsnext.save') ?? '{}') as SaveV1);
/** A backup with nothing in it: restoring it over real progress loses all of it. */
const EMPTY =
  'GS0.' +
  Buffer.from(
    JSON.stringify({ v: 7, lessons: {}, stats: { solved: [0, 0, 0, 0], best: [null, null, null, null] } }),
  ).toString('base64url');
const progress = (s: SaveV1) => {
  lesson('scan')(s);
  s.stats.solved = [5, 0, 0, 0];
};
/** Two quick taps in one place, `gap` ms apart: a double tap. */
async function doubleTap(page: Page, x: number, y: number, gap = 155) {
  await page.mouse.click(x, y);
  await page.waitForTimeout(gap);
  await page.mouse.click(x, y);
}
/**
 * The worst place to double tap `opener`: over the sheet's `yes`. Opens the sheet once to see where `yes` lands, closes
 * it, then scrolls `opener` there. Null when the two can't meet at this size.
 */
async function trap(page: Page, opener: Locator, yes: string) {
  await opener.scrollIntoViewIfNeeded();
  await opener.focus();
  await page.keyboard.press('Enter');
  const sheet = page.getByRole('dialog');
  const b = await sheet.getByRole('button', { name: yes }).boundingBox();
  await page.keyboard.press('Escape');
  await expect(sheet).toHaveCount(0);
  if (!b) throw new Error('no ' + yes);
  await opener.evaluate(
    (e, y) => {
      const r = e.getBoundingClientRect();
      window.scrollBy({ top: r.top + r.height / 2 - y, behavior: 'instant' });
    },
    b.y + b.height / 2,
  );
  const o = await opener.boundingBox();
  if (!o) throw new Error('no opener');
  const [left, right] = [Math.max(o.x, b.x), Math.min(o.x + o.width, b.x + b.width)];
  const [top, bottom] = [Math.max(o.y, b.y), Math.min(o.y + o.height, b.y + b.height)];
  return right - left > 4 && bottom - top > 4 ? { x: (left + right) / 2, y: (top + bottom) / 2 } : null;
}

// #1: the second tap of a double tap on Restore landed on "Yes, replace", and the save was gone before the question was
// read. The sheet's destructive answer now waits for a pause
for (const [w, h, motion] of [
  [874, 402, 'reduce'],
  [375, 667, 'reduce'],
  [402, 874, 'no-preference'],
] as const)
  test(`F1: ${String(w)}x${String(h)}, motion ${motion}: a double tap on Restore keeps the save; a deliberate Yes replaces it`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: w, height: h });
    await open(page, 'settings/restore', progress);
    await page.emulateMedia({ reducedMotion: motion });
    await page.locator('textarea').fill(EMPTY);
    const restore = page.getByRole('button', { name: 'Restore', exact: true });
    // on the spot "Yes, replace" comes up over, or Restore's middle where they can't meet
    const over = await trap(page, restore, 'Yes, replace');
    if (w === 874) expect(over, 'Restore can sit under the answer').not.toBeNull();
    const r = await restore.boundingBox();
    if (!r) throw new Error('no Restore');
    const at = over ?? { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    await doubleTap(page, at.x, at.y);
    await page.waitForTimeout(700);
    await expect(page.getByRole('heading', { name: 'Welcome back!' })).toHaveCount(0);
    expect((await saved(page)).stats.solved[0]).toBe(5);
    // the second tap may have closed the sheet (it can land beside it): ask again, and say Yes after reading
    const ask = page.getByRole('dialog', { name: 'Replace your progress?' });
    if (!(await ask.count())) await restore.click();
    await ask.getByRole('button', { name: 'Yes, replace' }).click();
    await expect(page.getByRole('heading', { name: 'Welcome back!' })).toBeVisible();
    await expect.poll(async () => (await saved(page)).stats.solved[0]).toBe(0);
  });

test('F1: Yes, replace still answers the keyboard', async ({ page }) => {
  await open(page, 'settings/restore', progress);
  await page.locator('textarea').fill(EMPTY);
  await page.getByRole('button', { name: 'Restore', exact: true }).focus();
  await page.keyboard.press('Enter');
  const yes = page.getByRole('dialog').getByRole('button', { name: 'Yes, replace' });
  await expect(page.getByRole('button', { name: 'Back up first' })).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(yes).toBeFocused();
  await expect(yes).toBeEnabled();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { name: 'Welcome back!' })).toBeVisible();
});

test.describe('F1, sideways', () => {
  test.use({ viewport: { width: 874, height: 402 } });
  test('a double tap on Start over from scratch erases nothing', async ({ page }) => {
    await open(page, 'settings', progress);
    const at = await trap(page, page.getByRole('button', { name: /Start over from scratch/ }), 'Yes, start over');
    expect(at, 'the row can sit under the answer').not.toBeNull();
    // and not a double tap only: a run of quick taps past the wait's length, each of which starts it again
    if (at) for (let k = 0; k < 4; k++) await doubleTap(page, at.x, at.y);
    await page.waitForTimeout(700);
    await expect(page).toHaveURL(/#\/settings$/);
    expect((await saved(page)).stats.solved[0]).toBe(5);
    await page.getByRole('dialog').getByRole('button', { name: 'Yes, start over' }).click();
    await expect(page).toHaveURL(/#\/welcome$/);
  });
  test('a double tap on Start, or on the paused card’s New puzzle, keeps the open puzzle', async ({ page }) => {
    await open(page, 'play');
    const start = page.getByRole('button', { name: 'Start an Easy puzzle' });
    await start.click();
    await expect(page.locator('.play-game .board')).toBeVisible();
    const puzzle = async () => (await saved(page)).play.cur[0];
    await expect.poll(puzzle).toBe(0);
    await page.getByRole('button', { name: 'Pause' }).click();
    const paused = await trap(page, page.getByRole('button', { name: 'New puzzle' }), 'Yes, new puzzle');
    expect(paused, 'New puzzle can sit under the answer').not.toBeNull();
    if (paused) await doubleTap(page, paused.x, paused.y);
    await page.waitForTimeout(700);
    expect(await puzzle()).toBe(0);
    await page.goto('./#/play');
    const home = await trap(page, start, 'Yes, new puzzle');
    expect(home, 'Start can sit under the answer').not.toBeNull();
    if (home) await doubleTap(page, home.x, home.y);
    await page.waitForTimeout(700);
    expect(await puzzle()).toBe(0);
    await page.getByRole('dialog').getByRole('button', { name: 'Yes, new puzzle' }).click();
    await expect(page.locator('.play-game .board')).toBeVisible();
    await expect.poll(puzzle).toBe(1);
  });
});

// #4: at 320x568 one reason showed and Check covered the rest, with little to say so
test.describe('F4, the smallest phone', () => {
  test.use({ viewport: { width: 320, height: 568 } });
  const why = (id: string, t: Technique, idx: number) => (s: SaveV1) => {
    lesson(id)(s);
    s.learn.sessions[`drill:${id}:drill`] = roundOn(t, 'explain', idx);
  };
  test('every why question and every reason takes two lines at most', async ({ page }) => {
    await open(page, 'learn/xwing/practice', why('xwing', S.XWING, 2));
    await expect(page.locator('.q-choice')).toHaveCount(4);
    await page.evaluate(() => document.fonts.ready);
    const asked = Object.values(S).flatMap((t) =>
      t === S.TOGETHER ? [] : pool(t, 'drill').flatMap((_, i) => buildDrillTask(t, 'explain', 'drill', i).opts ?? []),
    );
    // CI's Linux text runs about 0.7px a letter wider than a Mac's or a phone's; a Mac checks at that width too
    if (process.platform === 'darwin')
      await page.addStyleTag({ content: '.q-choice, .q-title { letter-spacing: 0.75px }' });
    const long = await page.evaluate(
      ([titles, reasons]) => {
        // the real question and the real reason, with each text in turn
        const lines = (el: HTMLElement, text: string) => {
          el.textContent = text;
          const r = document.createRange();
          r.selectNodeContents(el);
          return new Set([...r.getClientRects()].map((x) => Math.round(x.top))).size;
        };
        const title = document.querySelector<HTMLElement>('.q-title');
        const reason = document.querySelector<HTMLElement>('.q-choice > span:not(.q-choice-mark)');
        if (!title || !reason) throw new Error('no question');
        return [...titles.filter((t) => lines(title, t) > 2), ...reasons.filter((t) => lines(reason, t) > 2)];
      },
      [[...new Set(asked.map((o) => o.q))], [...new Set(asked.flatMap((o) => o.all.map((a) => a.text)))]] as const,
    );
    expect(long).toEqual([]);
  });
  test('the bar says how many reasons are still under Check, and a tap brings up the last ones', async ({ page }) => {
    await open(page, 'learn/xwing/practice', why('xwing', S.XWING, 2));
    const reasons = page.locator('.q-choice');
    await expect(reasons).toHaveCount(4);
    const whole = () =>
      page.evaluate(() => {
        const top = document.querySelector('.lesson-board-wrap')?.getBoundingClientRect().bottom ?? 0;
        const bottom = document.querySelector('.q-bar')?.getBoundingClientRect().top ?? 0;
        return [...document.querySelectorAll('.q-choice')].filter((e) => {
          const r = e.getBoundingClientRect();
          return r.top >= top - 1 && r.bottom <= bottom + 1;
        }).length;
      });
    const more = page.locator('.q-more');
    const first = await whole();
    expect(first).toBeGreaterThanOrEqual(1);
    await expect(more).toHaveText(`${String(4 - first)} more`);
    await expect(more).toBeInViewport({ ratio: 1 });
    // it covers neither the reason that shows nor Check
    const box = async (l: Locator) => {
      const b = await l.boundingBox();
      if (!b) throw new Error('no box');
      return b;
    };
    const [m, one, check] = [
      await box(more),
      await box(reasons.first()),
      await box(page.getByRole('button', { name: 'Check', exact: true })),
    ];
    expect(m.y).toBeGreaterThanOrEqual(one.y + one.height - 2);
    expect(m.y + m.height).toBeLessThanOrEqual(check.y + 1);
    await more.click();
    await expect(more).toHaveCount(0);
    // three on this phone; two, if fonts set taller
    await expect.poll(whole).toBeGreaterThanOrEqual(2);
    expect(await whole()).toBeGreaterThan(first);
    await expect(reasons.last()).toBeInViewport({ ratio: 1 });
  });
});
