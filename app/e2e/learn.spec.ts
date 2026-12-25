// Learn and lessons (step 5, area B): the path, Watch, the warm-up and Practice, Use it, Spot practice, Mastered and
// Keep sharp. Every screen at its project's size plus 375x667 (and 874x402 sideways for board screens on the phone
// projects), light and dark, motion off: no console errors, no sideways scroll, nothing under the pill, AA contrast
// computed from the page, 44px targets, a visible focus. Then the flows that save, as the live app saves them.
import { addBoardLayers, type BoardLayers } from './board-layers';
import { expect, test, type Page } from '@playwright/test';
import type { SaveV1 } from '../src/save';
import {
  CHECKPOINTS,
  S,
  applyKey,
  nextPractice,
  startCheckpoint,
  buildDrillTask,
  pool,
  startUseIt,
  values,
} from '../src/engine';
import { finishedRound, lastAnswered, onward, roundOn, showAnswer, showEvery, type Kind } from './round-end';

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

type Save = SaveV1;

const readSave = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem('gsnext.save') ?? '{}') as Save);

/** Opens the app once (it writes a fresh save), changes the save, then opens the route. */
async function open(page: Page, route: string, theme: 'light' | 'dark' = 'light', mutate?: (s: Save) => void) {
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
  // a fresh load of the route (a reload in the middle of a lazy load makes WebKit log a failed CSS preload)
  await page.goto('about:blank');
  await page.goto('./#/' + route);
}

/** Today's Keep sharp round done (and today in the streak, which keeps it). */
const keptToday = (s: Save) => {
  const d = new Date();
  const k = `${String(d.getFullYear())}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  s.today.days = [k];
  s.today.streak = { days: [k], did: { [k]: ['keep'] } };
};

const master = (s: Save) => {
  for (const id of ['scan', 'corner', 'nakedsingle', 'hiddensingle']) {
    Object.assign(s.learn.lessons[id] ?? {}, { mastered: true, passed: true, learned: true, drilled: true });
  }
};

/** A skill or a check on Learn; tapping it opens its sheet. */
const tile = (page: Page, name: string) => page.locator('.learn').getByRole('button', { name: new RegExp('^' + name) });
const nextTile = (page: Page) => page.locator('.learn-tile.is-now');
const sheet = (page: Page, name: string) => page.getByRole('dialog', { name });

// ---------------------------------------------------------------- the layout checks

async function noSideScroll(page: Page) {
  const w = await page.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.clientWidth]);
  expect(w[0], 'page is wider than the window').toBeLessThanOrEqual(w[1] ?? 0);
}

/** Text in the page with less than AA contrast (4.5, or 3 for large text) against what's under it. */
async function lowContrast(page: Page) {
  await addBoardLayers(page);
  return page.evaluate(() => {
    const rgba = (c: string) => {
      const m = /rgba?\(([^)]+)\)/.exec(c);
      if (!m) return null;
      const p = (m[1] ?? '')
        .split(/[\s,/]+/)
        .filter(Boolean)
        .map(Number);
      return [p[0] ?? 0, p[1] ?? 0, p[2] ?? 0, p[3] ?? 1] as [number, number, number, number];
    };
    const lum = ([r, g, b]: number[]) => {
      const f = (v: number) => {
        const x = v / 255;
        return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
      };
      return 0.2126 * f(r ?? 0) + 0.7152 * f(g ?? 0) + 0.0722 * f(b ?? 0);
    };
    const under = (el: Element): number[] | null => {
      const layers: number[][] = [];
      // a highlighter mark drawn behind the text (::before) is what the text sits on
      const mark = rgba(getComputedStyle(el, '::before').backgroundColor);
      if (mark && mark[3] >= 1 && getComputedStyle(el, '::before').content !== 'none') return mark.slice(0, 3);
      for (let e: Element | null = el; e; e = e.parentElement) {
        const cs = getComputedStyle(e);
        if (cs.backgroundImage !== 'none' && !cs.backgroundImage.startsWith('linear-gradient')) return null;
        if (e.matches('.board-cell')) {
          const { __boardLayers: board } = window as unknown as { __boardLayers: BoardLayers };
          layers.push(...board(e, (c) => rgba(c) ?? [0, 0, 0, 0]));
          break;
        }
        const c = rgba(cs.backgroundColor);
        if (c && c[3] > 0) {
          layers.push(c);
          if (c[3] >= 1) break;
        }
      }
      let base = rgba(getComputedStyle(document.body).backgroundColor) ?? [255, 255, 255, 1];
      if (base[3] < 1) base = [255, 255, 255, 1];
      let out = base.slice(0, 3);
      for (const l of layers.reverse()) out = out.map((v, k) => (l[k] ?? 0) * (l[3] ?? 1) + v * (1 - (l[3] ?? 1)));
      return out;
    };
    // gentle motion fades colors in 150-180ms: measure where they end
    for (const a of document.getAnimations()) if (a instanceof CSSTransition) a.finish();
    const bad: string[] = [];
    const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let n = walk.nextNode(); n; n = walk.nextNode()) {
      const el = n.parentElement;
      if (!el || !n.textContent?.trim()) continue;
      if (el.closest('[aria-hidden="true"], [inert], button:disabled, [aria-disabled="true"], .sr-only')) continue;
      const r = el.getBoundingClientRect();
      if (!r.width || !r.height) continue;
      const cs = getComputedStyle(el);
      if (cs.visibility === 'hidden' || Number(cs.opacity) < 0.99) continue;
      // a hollow number is its outline
      const fg = rgba(parseFloat(cs.webkitTextStrokeWidth) > 0 ? cs.webkitTextStrokeColor : cs.color);
      const bg = under(el);
      if (!fg || !bg) continue;
      const mixed = fg.slice(0, 3).map((v, k) => v * fg[3] + (bg[k] ?? 0) * (1 - fg[3]));
      const [a, b] = [lum(mixed), lum(bg)].sort((x, y) => y - x);
      const ratio = ((a ?? 0) + 0.05) / ((b ?? 0) + 0.05);
      const size = parseFloat(cs.fontSize),
        bold = Number(cs.fontWeight) >= 700;
      const need = size >= 24 || (bold && size >= 18.66) ? 3 : 4.5;
      if (ratio < need - 0.01) bad.push(`${n.textContent.trim().slice(0, 30)} ${ratio.toFixed(2)}`);
    }
    return bad;
  });
}

/** Buttons and links smaller than 44px. */
function smallTargets(page: Page) {
  return page.evaluate(() =>
    [...document.querySelectorAll('button, a[href], [role="radio"]')]
      .filter((el) => {
        if (el.closest('.board, [aria-hidden="true"], [inert]')) return false;
        const r = el.getBoundingClientRect();
        if (!r.width || !r.height || getComputedStyle(el).visibility === 'hidden') return false;
        return r.width < 43.5 || r.height < 43.5;
      })
      .map((el) => el.textContent.trim() || el.getAttribute('aria-label') || el.className),
  );
}

/** Content under the tab pill (Learn's path; the lesson screens have none). */
function underPill(page: Page) {
  return page.evaluate(() => {
    const pill = document.querySelector('nav.tabbar');
    if (!pill || !(pill as HTMLElement).offsetParent) return [];
    window.scrollTo(0, document.documentElement.scrollHeight);
    const top = pill.getBoundingClientRect().top;
    const last = [...document.querySelectorAll('main button, main a[href]')].filter((e) => {
      const r = e.getBoundingClientRect();
      return r.height > 0 && r.bottom > top + 1 && r.top < window.innerHeight;
    });
    return last.map((e) => e.textContent.trim());
  });
}

const SCREENS: { name: string; route: string; board: boolean; ready: string; mutate?: (s: Save) => void }[] = [
  { name: 'Learn path', route: 'learn', board: false, ready: 'Learn' },
  { name: 'Watch', route: 'learn/xwing/watch', board: true, ready: 'X-Wing' },
  // an Intermediate skill: its title was too faint at 2.92:1 (D3)
  {
    name: 'Warm-up, Intermediate',
    route: 'learn/pointing/practice',
    board: true,
    ready: 'Pointing pairs & triples: warm-up',
  },
  { name: 'Warm-up', route: 'learn/hiddensingle/practice', board: true, ready: 'Hidden singles: warm-up' },
  {
    name: 'Practice',
    route: 'learn/hiddensingle/practice',
    board: true,
    ready: 'Hidden singles: Practice',
    mutate: (s) => {
      Object.assign(s.learn.lessons.hiddensingle ?? {}, { warm: true });
    },
  },
  { name: 'Use it', route: 'learn/hiddensingle/useit', board: true, ready: 'Hidden singles' },
  { name: 'Spot practice', route: 'learn/xwing/spot', board: true, ready: 'X-Wing' },
  {
    name: 'Mastered',
    route: 'learn/scan/mastered',
    board: false,
    ready: 'You’ve mastered Scanning',
    mutate: (s) => {
      Object.assign(s.learn.lessons.scan ?? {}, { mastered: true, passed: true, applyDone: ['x'] });
    },
  },
  {
    name: 'Spot a mix of skills',
    route: 'keep',
    board: true,
    ready: 'Spot a mix of skills',
    mutate: master,
  },
  {
    name: 'All caught up',
    route: 'keep',
    board: false,
    ready: 'All caught up',
    mutate: (s) => {
      master(s);
      keptToday(s);
    },
  },
];

for (const scr of SCREENS) {
  test(`${scr.name}: sizes, themes, contrast, targets`, async ({ page }, info) => {
    test.setTimeout(90_000);
    const own = page.viewportSize() ?? { width: 402, height: 874 };
    const phone = info.project.name.endsWith('phone');
    const sizes = [own, ...(phone ? [{ width: 375, height: 667 }] : [])];
    if (phone && scr.board) sizes.push({ width: 874, height: 402 });
    for (const size of sizes) {
      await page.setViewportSize(size);
      for (const theme of ['light', 'dark'] as const) {
        await open(page, scr.route, theme, scr.mutate);
        await expect(page.getByRole('heading', { level: 1, name: scr.ready })).toBeVisible();
        await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
        await noSideScroll(page);
        expect(await lowContrast(page), `${scr.name} ${theme} ${String(size.width)}: low contrast`).toEqual([]);
        expect(await smallTargets(page), `${scr.name} ${String(size.width)}: small targets`).toEqual([]);
        expect(await underPill(page), `${scr.name}: under the pill`).toEqual([]);
      }
    }
  });
}

// ---------------------------------------------------------------- focus

// a lesson has no stages to tab to, so Tab goes on to its board
for (const [id, title, on] of [
  ['scan', 'Scanning', /^Row 1, column 1/],
  ['hiddensingle', 'Hidden singles', /^Row 1, column 1/],
  ['swordfish', 'Swordfish', /^Row 1, column 1/],
] as const)
  test(`a lesson, ${id}: focus moves to its title; Tab goes on with a visible ring, Shift+Tab to Close`, async ({
    page,
    browserName,
  }) => {
    // Safari tabs to links only with Option held
    const tab = browserName === 'webkit' ? 'Alt+Tab' : 'Tab';
    await open(page, 'learn', 'light', (s) => {
      if (id === 'scan') return;
      if (id === 'swordfish') {
        master(s);
        return;
      }
      for (const k of ['scan', 'corner', 'notes', 'elim', 'nakedsingle'])
        Object.assign(s.learn.lessons[k] ?? {}, { mastered: true, passed: true, learned: true, drilled: true });
    });
    // Learn is up first: a page's first screen doesn't take the focus
    await expect(page.getByRole('heading', { level: 1, name: 'Learn' })).toBeVisible();
    if (id === 'swordfish') await page.goto('./#/learn/swordfish/watch');
    else {
      await tile(page, title).click();
      await sheet(page, title).getByRole('button', { name: 'Start lesson' }).click();
    }
    await expect(page.getByRole('heading', { level: 1, name: title })).toBeVisible();
    await expect.poll(() => page.evaluate(() => document.activeElement?.id)).toBe('screen-title');
    // the title sits after Close: Tab goes on, Shift+Tab back to Close
    await page.keyboard.press(tab);
    const ring = await page.evaluate(() => {
      const el = document.activeElement as HTMLElement;
      const cs = getComputedStyle(el);
      return {
        text: el.getAttribute('aria-label') ?? el.textContent,
        outline: cs.outlineStyle,
        width: cs.outlineWidth,
      };
    });
    expect(ring.text).toMatch(on);
    expect(ring.outline).not.toBe('none');
    expect(parseFloat(ring.width)).toBeGreaterThanOrEqual(2);
    // the title takes focus only from code (tabindex -1), so one step back is Close
    await page.keyboard.press('Shift+' + tab);
    await expect
      .poll(() => page.evaluate(() => document.activeElement?.getAttribute('aria-label')))
      .toBe('Close the lesson');
  });

test('Learn: Close on a lesson steps back, so browser Back goes to Today, not the lesson again (hunt B10)', async ({
  page,
}) => {
  await open(page, 'today');
  await page.getByRole('link', { name: 'Learn', exact: true }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Learn' })).toBeVisible();
  await tile(page, 'Scanning').click();
  await sheet(page, 'Scanning').getByRole('button', { name: 'Start lesson' }).click();
  await expect(page).toHaveURL(/#\/learn\/scan/);
  // going on to Practice is the same trip
  await expect(page.locator('.teach-words h2')).toBeVisible();
  for (let k = 1; k < 11; k++) await page.keyboard.press('ArrowRight');
  await page.getByRole('button', { name: 'Practice', exact: true }).click();
  await expect(page).toHaveURL(/#\/learn\/scan\/practice$/);
  await page.getByLabel('Close the lesson').click();
  await expect(page).toHaveURL(/#\/learn$/);
  await page.goBack();
  await expect(page).toHaveURL(/#\/today$/);
});

test('Learn: Close on a lesson opened straight from its address goes to Learn', async ({ page }) => {
  await open(page, 'learn/scan/watch');
  await page.getByLabel('Close the lesson').click();
  await expect(page).toHaveURL(/#\/learn$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Learn' })).toBeVisible();
});

// Practice's keys: ask.spec.ts
test('Lesson keys (hunt B4): Enter steps Watch on; Escape leaves the lesson', async ({ page }) => {
  await open(page, 'learn/scan/watch');
  await expect.poll(() => watchStep(page)).toBe(1);
  await page.locator('#screen-title').focus();
  await page.keyboard.press('Enter');
  await expect.poll(() => watchStep(page)).toBe(2);
  await page.keyboard.press('Escape');
  await expect(page).toHaveURL(/#\/learn$/);
});

// ---------------------------------------------------------------- flows that save

test('Learn: the next skill is the one pink tile, whole and in view above the tab bar, and its sheet starts it', async ({
  page,
}) => {
  for (const [w, h] of [
    [402, 874],
    [375, 667],
    [320, 640],
  ] as const) {
    await page.setViewportSize({ width: w, height: h });
    await open(page, 'learn', 'light', (s) => {
      s.learn.lessons.scan = { ...s.learn.lessons.scan, mastered: true, passed: true, learned: true } as never;
    });
    await expect(nextTile(page)).toHaveCount(1);
    await expect(nextTile(page)).toContainText('Full notes');
    await expect(tile(page, 'Scanning')).toHaveAccessibleName(/mastered$/);
    const bar = await page.locator('.tabbar').boundingBox();
    const b = await nextTile(page).boundingBox();
    expect((b?.y ?? 999) + (b?.height ?? 999), `above the bar at ${String(w)}`).toBeLessThanOrEqual(bar?.y ?? 0);
    await nextTile(page).click();
    for (const name of ['Start lesson', 'Go to Practice', 'Close'])
      await expect(sheet(page, 'Full notes').getByRole('button', { name })).toBeInViewport({ ratio: 1 });
  }
});

test('Learn: Start lesson opens the next skill on Watch; Go to Practice goes straight to its questions (owner 12/24)', async ({
  page,
}) => {
  await open(page, 'learn');
  await nextTile(page).click();
  await sheet(page, 'Scanning').getByRole('button', { name: 'Start lesson' }).click();
  await expect(page).toHaveURL(/#\/learn\/scan\/watch$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Scanning' })).toBeVisible();
  await expect.poll(() => watchStep(page)).toBe(1);
  await expect.poll(async () => (await readSave(page)).learn.last?.id).toBe('scan');

  await page.goto('./#/learn');
  await nextTile(page).click();
  await sheet(page, 'Scanning').getByRole('button', { name: 'Go to Practice' }).click();
  await expect(page).toHaveURL(/#\/learn\/scan\/practice$/);
  await expect(page.locator('.ask .board')).toBeVisible();
  // from there Learn and Today carry on with Practice, and Watch is still a tap away
  await expect.poll(async () => (await readSave(page)).learn.lessons.scan?.stage).toBe('drill');
  await page.goto('./#/today');
  await expect(page.locator('.today-go')).toHaveText('Practice');
  await page.goto('./#/learn');
  await nextTile(page).click();
  await expect(sheet(page, 'Scanning').getByRole('button')).toHaveText(['Practice', 'Watch again', 'Close']);
});

test('Learn: a mastered skill can be watched, practiced or spotted again, from a tile or a finished level’s strip', async ({
  page,
}) => {
  await open(page, 'learn', 'light', (s) => {
    for (const id of ['scan', 'notes', 'elim', 'nakedsingle', 'hiddensingle', 'nakedsubset'])
      Object.assign(s.learn.lessons[id] ?? {}, { mastered: true, passed: true, learned: true, seen: true });
  });
  await expect(page.locator('.learn-shelf')).toHaveCount(1);
  await expect(page.locator('.learn-shelf button')).toHaveCount(5);
  await page.locator('.learn-shelf').getByRole('button', { name: 'Hidden singles, mastered' }).click();
  await expect(sheet(page, 'Hidden singles').getByRole('button')).toHaveText([
    'Watch again',
    'Go to Practice',
    'Use it',
    'Spot practice',
    'Close',
  ]);
  // Escape closes it and gives the focus back
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.locator('.learn-shelf button').last()).toBeFocused();
  await tile(page, 'Naked pairs').click();
  await page.getByRole('dialog').getByRole('button', { name: 'Go to Practice' }).click();
  await expect(page).toHaveURL(/#\/learn\/nakedsubset\/practice$/);
});

test('Learn: a locked skill’s sheet says which skill comes first, and opens nothing', async ({ page }) => {
  await open(page, 'learn');
  for (const [name, says] of [
    ['Elimination', 'Opens after Full notes.'],
    ['Center notes', 'Opens after Corner notes.'],
  ] as const) {
    await tile(page, name).click();
    await expect(sheet(page, name).getByText(says)).toBeVisible();
    await expect(sheet(page, name).getByRole('button')).toHaveText(['Close']);
    await sheet(page, name).getByRole('button', { name: 'Close' }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(page).toHaveURL(/#\/learn$/);
  }
});

/** The step a lesson is on, as it's read out. */
const watchStep = async (page: Page) =>
  Number(/Step (\d+) of/.exec(await page.locator('.teach-words .sr-only').innerText())?.[1] ?? 0);

test('Learn after opening an advanced lesson: earlier levels say what is really learned (hunt B9)', async ({
  page,
}) => {
  await open(page, 'learn/xwing/watch');
  await expect.poll(() => watchStep(page)).toBe(1);
  await page.goto('./#/learn');
  await expect(page.getByText('All mastered')).toHaveCount(0);
  await expect(page.locator('.learn-shelf')).toHaveCount(0);
  await expect(nextTile(page)).toContainText('Scanning');
});

test('Learn (owner rule 12/9): the next skill opens once all three steps are done; done is not learned', async ({
  page,
}) => {
  await open(page, 'learn', 'light', (s) => {
    Object.assign(s.learn.lessons.scan ?? {}, {
      seen: true,
      learned: true,
      drilled: true,
      stage: 'apply',
      applyDone: ['1tn7rc2'],
    });
  });
  // done opens Full notes, and Corner notes too, Center after it (audit E4); Scanning stays next until it's mastered
  await expect(tile(page, 'Scanning')).not.toHaveAccessibleName(/mastered$/);
  await expect(nextTile(page)).toContainText('Scanning');
  await expect(tile(page, 'Full notes')).toHaveAccessibleName(/open$/);
  await expect(tile(page, 'Elimination')).toHaveAccessibleName(/opens after Full notes$/);
  await expect(tile(page, 'Corner notes')).toHaveAccessibleName(/optional, open$/);
  await expect(tile(page, 'Center notes')).toHaveAccessibleName(/opens after Corner notes$/);
});

// D14: Learn opened with the level before the current one cut by the top edge
for (const [w, h] of [
  [320, 568],
  [375, 667],
  [874, 402],
] as const)
  test(`Learn at ${String(w)}x${String(h)} opens on whole rows: no header or row cut by the top edge, the current lesson in view`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: w, height: h });
    await open(page, 'learn', 'light', (s) => {
      for (const id of ['scan', 'notes', 'elim', 'nakedsingle', 'hiddensingle', 'nakedsubset'])
        Object.assign(s.learn.lessons[id] ?? {}, {
          mastered: true,
          passed: true,
          learned: true,
          drilled: true,
          seen: true,
        });
      Object.assign(s.learn.lessons.hiddensubset ?? {}, { seen: true, learned: true, stage: 'drill' });
      s.learn.last = { id: 'hiddensubset', up: 'hiddensubset' };
    });
    const now = nextTile(page);
    const placed = async (when: string) => {
      await expect(now).toBeVisible();
      const cut = await page.evaluate(() =>
        [...document.querySelectorAll('.learn-level h2, .learn-tile, .learn-note, .learn-shelf')]
          .filter((e) => e.getBoundingClientRect().top < -1 && e.getBoundingClientRect().bottom > 1)
          .map((e) => `${e.className} at ${String(Math.round(e.getBoundingClientRect().top))}`),
      );
      // a row may end right at the edge (the scroll lands on device pixels)
      expect(cut, `rows cut by the top edge (${when})`).toEqual([]);
      const pill = await page.locator('.tabbar').evaluate((e) => e.getBoundingClientRect().top);
      const b = await now.boundingBox();
      expect(b?.y ?? 0, `current lesson below the top (${when})`).toBeGreaterThanOrEqual(0);
      expect((b?.y ?? 0) + (b?.height ?? 0), `current lesson above the pill (${when})`).toBeLessThanOrEqual(pill);
    };
    await placed('opened');
    // R4-C3: in-app, the shell's scroll to the top came after Learn placed itself (Today, then Learn: the current
    // lesson under the pill)
    for (const via of ['Today', 'Play']) {
      await page.locator('.tabbar').getByRole('link', { name: via }).click();
      await expect(page).not.toHaveURL(/#\/learn$/);
      await page.locator('.tabbar').getByRole('link', { name: 'Learn' }).click();
      await expect(page).toHaveURL(/#\/learn$/);
      await placed(`back from ${via}`);
      // and it stays put once the page settles
      await page.waitForTimeout(1700);
      await placed(`back from ${via}, settled`);
    }
    // from a lesson back to the path
    await now.click();
    await page.getByRole('dialog').getByRole('button', { name: 'Practice', exact: true }).click();
    await expect(page).not.toHaveURL(/#\/learn$/);
    await page.goBack();
    await expect(page).toHaveURL(/#\/learn$/);
    await placed('back from a lesson');
  });

// owner, 12/24: a thin strip under Basics opens the corner and center lessons
test('Learn: Corner notes and Center notes are a thin strip under Basics, before Intermediate, with or without Basics finished', async ({
  page,
}) => {
  for (const finished of [false, true]) {
    await open(page, 'learn', 'light', (s) => {
      for (const id of finished ? ['scan', 'notes', 'elim', 'nakedsingle', 'hiddensingle'] : ['scan'])
        Object.assign(s.learn.lessons[id] ?? {}, { seen: true, learned: true, passed: true, mastered: true });
    });
    const strip = page.getByRole('group', { name: 'Corner and center notes' });
    await expect(strip.locator('button')).toHaveCount(2);
    const box = async (l: typeof strip) => {
      const b = await l.boundingBox();
      if (!b) throw new Error('not on the page');
      return b;
    };
    const at = await box(strip);
    const over = await box(page.locator(finished ? '.learn-shelf' : '.learn-box').first());
    const under = await box(page.getByRole('heading', { level: 2, name: 'Intermediate' }));
    expect(at.height).toBeLessThanOrEqual(64);
    expect(at.height).toBeGreaterThanOrEqual(44);
    expect(Math.round(at.y - over.y - over.height)).toBe(3);
    expect(at.y + at.height).toBeLessThan(under.y);
    // never the next skill: they're optional
    await expect(strip.locator('.is-now')).toHaveCount(0);
    await tile(page, 'Corner notes').click();
    await sheet(page, 'Corner notes')
      .getByRole('button', { name: /^(Start lesson|Keep watching)$/ })
      .click();
    await expect(page).toHaveURL(/#\/learn\/corner\/watch$/);
  }
});

for (const id of ['xwing', 'swordfish'])
  test(`Watch, ${id}: Next and Back step through, and where you are is saved`, async ({ page }) => {
    await open(page, `learn/${id}/watch`);
    await expect.poll(() => watchStep(page)).toBe(1);
    await page.getByRole('button', { name: 'Next', exact: true }).click();
    await page.getByRole('button', { name: 'Next', exact: true }).click();
    await expect.poll(() => watchStep(page)).toBe(3);
    await page.getByRole('button', { name: 'Back', exact: true }).click();
    await expect.poll(() => watchStep(page)).toBe(2);
    await expect.poll(async () => (await readSave(page)).learn.lessons[id]?.watchFrame).toBe(1);
    await page.reload();
    await expect.poll(() => watchStep(page)).toBe(2);
  });

test('Watch (owner 12/9): no self-play and no section row; arrow keys and a sideways swipe step through', async ({
  page,
}) => {
  await open(page, 'learn/swordfish/watch');
  await expect.poll(() => watchStep(page)).toBe(1);
  await expect(page.getByRole('button', { name: /Play on its own|Play again/ })).toHaveCount(0);
  await expect(page.getByRole('navigation', { name: 'Sections' })).toHaveCount(0);
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  await expect.poll(() => watchStep(page)).toBe(3);
  await page.keyboard.press('ArrowLeft');
  await expect.poll(() => watchStep(page)).toBe(2);
  const swipe = (x0: number, x1: number, y1 = 300) =>
    page.locator('.stage-board').evaluate(
      (el, [a, b, c]) => {
        const ev = (type: string, x: number, y: number) =>
          new PointerEvent(type, { bubbles: true, pointerType: 'touch', pointerId: 1, clientX: x, clientY: y });
        el.dispatchEvent(ev('pointerdown', a, 300));
        el.dispatchEvent(ev('pointerup', b, c));
      },
      [x0, x1, y1] as const,
    );
  await swipe(300, 120); // left: next
  await expect.poll(() => watchStep(page)).toBe(3);
  await swipe(100, 280); // right: back
  await expect.poll(() => watchStep(page)).toBe(2);
  await swipe(200, 215); // a tap: nothing
  await swipe(200, 120, 520); // mostly down: a scroll, nothing
  await expect.poll(() => watchStep(page)).toBe(2);
  // the part you're in is read out on every step (D11)
  const said = page.locator('.teach-words .sr-only');
  await expect(said).toHaveText('Step 2 of 19, What it is.');
  for (let k = 0; k < 30 && !/Why it works/.test(await said.innerText()); k++) await page.keyboard.press('ArrowRight');
  await expect(said).toHaveText(/^Step \d+ of 19, Why it works\.$/);
});

test('Watch it again (audit A4): a walkthrough watched to the end starts over, and Keep going stays on Practice', async ({
  page,
}) => {
  await open(page, 'learn/xwing/watch', 'light', (s) => {
    Object.assign(s.learn.lessons.xwing ?? {}, { learned: true, seen: true, stage: 'drill', watchFrame: 999 });
  });
  await expect.poll(() => watchStep(page)).toBe(1);
  const s = await readSave(page);
  expect(s.learn.lessons.xwing?.stage).toBe('drill');
});

// C22 (Review 4, fresh eyes #50): the erase keys said "Erase from this square / 0 marked in total", but a tap picks a
// note (Check erases them).
test('Practice erase: the pad has only the square’s own notes, and says Erase (C22)', async ({ page }) => {
  await open(page, 'learn/elim/practice', 'light', (s) => {
    s.learn.lessons.elim = { ...(s.learn.lessons.elim ?? {}), warm: true } as never;
    s.learn.sessions['drill:elim:drill'] = roundOn(S.ELIM, 'cut');
  });
  const x = buildDrillTask(S.ELIM, 'cut', 'drill', 0, 0).x;
  const [cell] = x.move?.cut[0] ?? [-1];
  await page.locator(`.ask .board-cell[data-i="${String(cell)}"]`).click();
  const pad = page.getByRole('group', { name: 'Notes to erase' });
  const own = values(x.m?.[cell] ?? 0);
  for (let d = 1; d <= 9; d++) {
    const key = pad.getByRole('button', { name: new RegExp(String(d)) });
    if (own.includes(d)) await expect(key).toHaveAccessibleName(new RegExp(`^Erase ${String(d)}`));
    else await expect(key).toHaveAttribute('aria-disabled', 'true');
  }
  const first = pad.getByRole('button', { name: new RegExp(`^Erase ${String(own[0])}`) });
  await first.click();
  await expect(first).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('button', { name: 'Check', exact: true })).toBeVisible();
});

// C39 (Review 4, fresh eyes #27, #28, #43): the "In short" chip over "In short: …"; "crossed off" squares that are
// only tinted; Full notes' box step that changed nothing and didn't say so.
test('Watch words match the pictures (C39)', async ({ page }) => {
  await open(page, 'learn/scan/watch');
  const next = page.locator('[data-lesson-key="main"]');
  const words = page.locator('.teach-words');
  // a tap on a button that has just changed (Next, then Show me) is a double tap: wait, as a reader does
  const steps = async (n: number) => {
    for (let k = 0; k < n; k++) {
      const was = await next.innerText();
      await next.click();
      if ((await next.innerText()) !== was) await page.waitForTimeout(400);
    }
  };
  await steps(3);
  await expect(words.locator('p')).toHaveText(
    'This 3 is one row down. It sees three more of the five squares, so none of those can be 3 either.',
  );
  await expect(page.locator('.board-cell.m-out')).toHaveCount(4);
  await steps(7);
  await expect(words.locator('h2')).toHaveText('In short');
  await expect(words.locator('p')).toHaveText(
    'Look at one row, column or box. If every empty square but one sees a 3, the 3 goes in that square. This works for any number.',
  );
  await open(page, 'learn/notes/watch');
  await steps(4);
  await expect(words.locator('p')).toHaveText(
    'Most of the numbers in the box are out already. The 6 is the only new one, so take it out.',
  );
});

// C24 (Review 4, fresh eyes #60): Naked pairs' Watch spoke of center notes to a player who never took that lesson; and
// Pointing's, of corner notes.
for (const [id, needs, says, count] of [
  ['nakedsubset', 'center', /center notes/, 18],
  ['pointing', 'corner', /corner notes/, 17],
] as const)
  test(`${id} Watch: ${needs} notes only after that lesson, one step more (C24)`, async ({ page }) => {
    const seen = async () => {
      const said: string[] = [];
      const steps = await page.locator('.ui-steps i').count();
      for (let k = 1; k <= steps; k++) {
        await expect(page.locator('.ui-steps')).toHaveAttribute('aria-label', `Step ${String(k)} of ${String(steps)}`);
        said.push(await page.locator('.teach-words p').innerText());
        if (k < steps) await page.locator('[data-lesson-key="main"]').click();
      }
      return said;
    };
    await open(page, `learn/${id}/watch`);
    await expect(page.locator('.teach-words h2')).toBeVisible();
    const fresh = await seen();
    expect(fresh).toHaveLength(count);
    expect(fresh.join(' ')).not.toMatch(says);
    await open(page, `learn/${id}/watch`, 'light', (s) => {
      s.learn.lessons[needs] = { ...(s.learn.lessons[needs] ?? {}), learned: true } as never;
      s.learn.lessons[id] = {} as never;
    });
    await expect(page.locator('.teach-words h2')).toBeVisible();
    const after = await seen();
    expect(after).toHaveLength(count + 1);
    expect(after.filter((x) => says.test(x))).toHaveLength(1);
  });

test('Today and Learn (Bob, step 8): with every main-path skill mastered and Corner and Center skipped, both say so, and Today offers a mix', async ({
  page,
}) => {
  await open(page, 'today', 'light', (s) => {
    for (const [id, L] of Object.entries(s.learn.lessons))
      if (id !== 'corner' && id !== 'center')
        Object.assign(L, { mastered: true, passed: true, learned: true, drilled: true });
  });
  await expect(page.getByRole('heading', { level: 2, name: 'Every skill mastered' })).toBeVisible();
  await expect(page.locator('.today-go')).toHaveText('Spot a mix of skills');
  await page.goto('./#/learn');
  await expect(page.getByText('All mastered')).toHaveCount(5);
  await expect(page.locator('.learn-tile')).toHaveCount(0);
});

// R4-C4: the saved step was Use it, already done, with Practice still to pass
test('Learn: the next skill’s button opens the step that’s left', async ({ page }) => {
  await open(page, 'learn', 'light', (s) => {
    s.app.intro = 'skipped';
    s.learn.lessons.scan = {
      ...(s.learn.lessons.scan ?? {}),
      seen: true,
      learned: true,
      stage: 'apply',
      applyDone: pool(S.SCAN, 'apply').map(applyKey),
    } as never;
    s.learn.last = { id: 'scan', up: 'scan' };
  });
  await nextTile(page).click();
  await sheet(page, 'Scanning').getByRole('button', { name: 'Practice', exact: true }).click();
  await expect(page).toHaveURL(/#\/learn\/scan\/practice$/);
});

// R4-C3: the shell leaves Learn's scroll to Learn; with no current lesson to place it still opens at the top
test('Learn with every skill mastered opens at the top when reached from a scrolled Today', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await open(page, 'today', 'light', (s) => {
    for (const [id, L] of Object.entries(s.learn.lessons))
      if (id !== 'corner' && id !== 'center')
        Object.assign(L, { mastered: true, passed: true, learned: true, drilled: true });
  });
  await expect(page.getByRole('heading', { level: 2, name: 'Every skill mastered' })).toBeVisible();
  await page.evaluate(() => {
    window.scrollTo(0, document.documentElement.scrollHeight);
  });
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(50);
  await page.locator('.tabbar').getByRole('link', { name: 'Learn' }).click();
  await expect(page.locator('.learn-shelf')).toHaveCount(5);
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
});

test('a lesson open in another tab shows the line with Use this tab', async ({ page, context }) => {
  await open(page, 'learn/scan/watch');
  await expect(page.getByRole('heading', { level: 1, name: 'Scanning' })).toBeVisible();
  const other = await context.newPage();
  await other.goto('./#/learn/scan/watch');
  await expect(other.getByRole('heading', { level: 1, name: 'Scanning' })).toBeVisible();
  const line = 'Gridschool is open in another tab.';
  await expect.poll(async () => (await page.getByText(line).count()) + (await other.getByText(line).count())).toBe(1);
  const [held, free] = (await page.getByText(line).count()) ? [page, other] : [other, page];
  await held.getByRole('button', { name: 'Use this tab' }).click();
  await expect(held.getByText(line)).toBeHidden();
  await expect(free.getByText(line)).toBeVisible();
  await other.close();
});

test('Use this tab in an old lesson tab keeps the newest board and the coach flag (review 4, A2)', async ({
  page,
  context,
}) => {
  // bugs-codex #1: X-Wing's first Use it puzzle open in A, then in B; B places a number and asks the coach for the
  // answer; A takes back over and places another number. A's old board used to be written over B's.
  await open(page, 'learn/xwing/useit', 'dark');
  await expect(page.getByRole('grid', { name: 'Puzzle' })).toBeVisible();
  const s0 = startUseIt(S.XWING, 0);
  if (!('b' in s0)) throw new Error('no board');
  const [i, j] = s0.b.flatMap((n, k) => (n ? [] : [k]));
  if (i === undefined || j === undefined) throw new Error('no empty squares');
  const place = async (p: Page, cell: number) => {
    await p.locator(`.board [data-i="${String(cell)}"]`).click();
    await p
      .locator('.number-pad-key')
      .nth((s0.sol[cell] ?? 1) - 1)
      .click();
  };
  const B = await context.newPage();
  await B.emulateMedia({ reducedMotion: 'reduce' });
  await B.goto('./#/learn/xwing/useit');
  const line = 'Gridschool is open in another tab.';
  await expect(page.getByRole('group', { name: 'Coach' }).getByText(line)).toBeVisible();
  await expect(B.getByRole('grid', { name: 'Puzzle' })).toBeVisible();
  // B: a right number, then the coach all the way to Do it (it showed an answer: told)
  await place(B, i);
  for (let k = 0; k < 4; k++) await B.keyboard.press('h');
  const key = s0.key;
  await expect
    .poll(async () => (await readSave(B)).learn.sessions[key] as { told?: boolean } | undefined)
    .toMatchObject({
      told: true,
    });
  // A takes back over and places a number of its own
  await page.getByRole('button', { name: 'Use this tab' }).click();
  await expect(page.getByRole('group', { name: 'Coach' }).getByText(line)).toBeHidden();
  await place(page, j);
  await expect
    .poll(async () => {
      const b = ((await readSave(page)).learn.sessions[key] as { b?: string } | undefined)?.b ?? '';
      return [b[i], b[j]];
    })
    .toEqual([String(s0.sol[i]), String(s0.sol[j])]);
  const after = await readSave(page);
  expect((after.learn.sessions[key] as { told?: boolean }).told).toBe(true);
  // and A's screen shows B's number too
  await expect(page.locator(`.board [data-i="${String(i)}"]`)).toHaveAttribute(
    'aria-label',
    new RegExp(String(s0.sol[i])),
  );
  await B.close();
});

test('Bigger text makes the notes on the board bigger and heavier too, and they still fit (audit C7)', async ({
  page,
}) => {
  await open(page, 'learn/nakedsingle/useit');
  const notes = page.locator('.board-notes i:not(:empty)').first();
  await expect(notes).toBeVisible();
  const size = () =>
    page.evaluate(() => {
      const all = [...document.querySelectorAll<HTMLElement>('.board-notes i:not(:empty)')];
      const first = all[0],
        ctx = document.createElement('canvas').getContext('2d');
      if (!first || !ctx) return { px: 0, weight: 0, fits: false };
      const cs = getComputedStyle(first);
      // each note's digit, as drawn (its ink, measured in its own font), inside its slot of the square's 3x3 grid
      const fits = all.every((n) => {
        const ns = getComputedStyle(n);
        // measured 20 times bigger: Linux rounds canvas ink to whole pixels, a tenth of a note this small
        ctx.font = `${ns.fontWeight} ${String(parseFloat(ns.fontSize) * 20)}px ${ns.fontFamily}`;
        const m = ctx.measureText(n.textContent);
        const grid = (n.parentElement as Element).getBoundingClientRect();
        const ink = (m.actualBoundingBoxAscent + m.actualBoundingBoxDescent) / 20;
        return ink <= grid.height / 3 && m.width / 20 <= grid.width / 3;
      });
      return { px: parseFloat(cs.fontSize), weight: Number(cs.fontWeight), fits };
    });
  const before = await size();
  await page.evaluate(() => {
    document.documentElement.dataset.text = 'bigger';
  });
  const after = await size();
  expect(after.px).toBeGreaterThanOrEqual(before.px * 1.15);
  expect(after.weight).toBeGreaterThan(before.weight);
  expect(after.fits).toBe(true);
});

test('Watch: every lesson counts its steps with the same markers, short or long (audit C5, D32)', async ({ page }) => {
  for (const id of ['nakedsingle', 'swordfish', 'together']) {
    await open(page, `learn/${id}/watch`, 'light', master);
    const marks = page.locator('.ui-steps i');
    await expect(marks.first()).toBeVisible();
    const total = await marks.count();
    for (let k = 1; k <= 4; k++) {
      await expect(page.locator('.teach-words .sr-only')).toContainText(`Step ${String(k)} of ${String(total)},`);
      await expect(page.locator('.ui-steps')).toHaveAttribute('aria-label', `Step ${String(k)} of ${String(total)}`);
      await expect(page.locator('.ui-steps i.is-done')).toHaveCount(k - 1);
      await expect(marks.nth(k - 1)).toHaveClass(/is-now/);
      await page.keyboard.press('ArrowRight');
    }
  }
});

test('Today: no locked rows in the daily list, only what can be done now (audit C14)', async ({ page }) => {
  // a first lesson under way, no skill finished: Keep sharp and Spot practice aren't open yet
  await open(page, 'today', 'dark', (s) => {
    Object.assign(s.learn.lessons.scan ?? {}, { learned: true, step: 1 });
  });
  const list = page.getByRole('navigation', { name: 'More for today' });
  await expect(list.getByRole('button')).toHaveText(['Puzzle of the day', 'Easy puzzle']);
  await expect(list.getByRole('link')).toHaveCount(0);
});

test.describe('Round end: a tile for each question, how many, and the ways on at the bottom', () => {
  const seed = (kinds: Kind[], lesson: Record<string, unknown>) => (s: Save) => {
    master(s);
    s.learn.lessons.hiddensingle = { ...(s.learn.lessons.hiddensingle ?? {}), ...lesson } as never;
    s.learn.sessions['drill:hiddensingle:drill'] = finishedRound(kinds);
  };
  const title = (page: Page, name: string) => page.getByRole('heading', { level: 1, name, exact: true });
  const buttons = (page: Page) => page.locator('.round-end .stage-buttons').locator('a, button');

  test('short of 5: what it takes, Practice again and Watch again; fits with no scroll', async ({ page }) => {
    for (const theme of ['light', 'dark'] as const) {
      for (const [w, h] of [
        [402, 874],
        [375, 667],
        [320, 568],
      ] as const) {
        await page.setViewportSize({ width: w, height: h });
        await open(page, 'learn/hiddensingle/practice', theme, (s) => {
          seed(['first', 'later', 'first', 'later', 'first', 'first'], { warm: true, mastered: false, passed: false })(
            s,
          );
        });
        await expect(title(page, '4 of 6 right first time.')).toBeVisible();
        await expect(page.locator('.stage-under').getByText('Get 5 to move on.', { exact: true })).toBeVisible();
        await expect(page.locator('.round-end-tiles > span')).toHaveCount(6);
        await expect(buttons(page)).toHaveText(['Practice again', 'Watch again']);
        for (const b of await buttons(page).all()) await expect(b).toBeInViewport({ ratio: 1 });
        const sh = await page.evaluate(() => document.documentElement.scrollHeight);
        expect(sh, `no scroll at ${String(w)}x${String(h)} ${theme}`).toBeLessThanOrEqual(h);
        expect(await lowContrast(page), `contrast ${theme}`).toEqual([]);
      }
    }
  });

  test('a hint cost the round: it says so', async ({ page }) => {
    await open(page, 'learn/hiddensingle/practice', 'light', (s) => {
      seed(['first', 'hint', 'first', 'hint', 'first', 'first'], { warm: true, mastered: false, passed: false })(s);
    });
    await expect(title(page, '4 of 6 right first time.')).toBeVisible();
    await expect(
      page.locator('.stage-under').getByText('Get 5 without a hint to move on.', { exact: true }),
    ).toBeVisible();
  });

  test('passed, not mastered: Use it is the way on; the tiles say how each question went, and not by color alone (D17)', async ({
    page,
  }) => {
    await open(page, 'learn/hiddensingle/practice', 'dark', (s) => {
      seed(['first', 'first', 'later', 'first', 'first', 'first'], {
        warm: true,
        mastered: false,
        passed: true,
        applied: false,
        applyDone: [],
      })(s);
    });
    await expect(title(page, '5 of 6 right first time.')).toBeVisible();
    await expect(buttons(page)).toHaveText(['Use it', 'Practice again']);
    await expect(
      page.getByRole('img', { name: /Question 2: right first time\. Question 3: not right first time/ }),
    ).toBeVisible();
    const tiles = page.locator('.round-end-tiles > span');
    for (const d of await tiles.allInnerTexts()) expect(d).toMatch(/^[1-9]$/);
    const look = (i: number) =>
      tiles.nth(i).evaluate((e) => {
        const c = getComputedStyle(e);
        return { bg: c.backgroundColor, outline: parseFloat(c.webkitTextStrokeWidth) };
      });
    expect((await look(0)).bg).not.toBe((await look(2)).bg);
    // a missed question's number is hollow
    expect((await look(0)).outline).toBe(0);
    expect((await look(2)).outline).toBeGreaterThan(0);
    await page.getByRole('button', { name: 'Use it' }).click();
    await expect(page).toHaveURL(/#\/learn\/hiddensingle\/useit/);
  });
});

test('Round end on a laptop (re-check N1): Practice again in view within 1s of the last answer', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  for (const theme of ['light', 'dark'] as const) {
    await open(page, 'learn/hiddensingle/practice', theme, (s) => {
      master(s);
      s.learn.lessons.hiddensingle = {
        ...(s.learn.lessons.hiddensingle ?? {}),
        warm: true,
        mastered: false,
        passed: false,
      } as never;
      s.learn.sessions['drill:hiddensingle:drill'] = lastAnswered(['first', 'later', 'first', 'hint', 'first']);
    });
    // motion on: the entrance is what made the buttons late
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await onward(page).click();
    const t0 = Date.now();
    const again = page.getByRole('button', { name: 'Practice again' });
    await expect(async () => {
      const box = await again.boundingBox();
      expect(box && box.y + box.height <= 800, 'Practice again in view').toBe(true);
      const op = await again.evaluate((b) => {
        let o = 1;
        for (let el: Element | null = b; el; el = el.parentElement) o *= Number(getComputedStyle(el).opacity);
        return o;
      });
      expect(op).toBeGreaterThan(0.95);
    }).toPass({ timeout: 3000, intervals: [50] });
    expect(Date.now() - t0, `Practice again shown within 1s (${theme})`).toBeLessThanOrEqual(1000);
    expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBeLessThanOrEqual(800);
  }
});

test('Watch: a found answer is green (design review M5)', async ({ page }) => {
  for (const theme of ['light', 'dark'] as const) {
    await open(page, 'learn/hiddensingle/watch', theme, (v) => {
      v.learn.lessons.hiddensingle = { watchStep: 'place' } as never;
    });
    await expect(page.locator('.teach-words h2')).toHaveText('The 3 goes here');
    const look = await page.evaluate(() => {
      // gentle motion fades colors in 150-180ms: measure where they end
      for (const a of document.getAnimations()) if (a instanceof CSSTransition) a.finish();
      const cell = document.querySelector('.board-cell[data-i="70"]');
      const probe = document.createElement('i');
      probe.style.background = 'var(--seen)';
      document.body.append(probe);
      return {
        cell: cell ? getComputedStyle(cell, '::after').backgroundColor : '',
        seen: getComputedStyle(probe).backgroundColor,
      };
    });
    expect(look.cell, theme).toBe(look.seen);
  }
});

test('Basics check (audit E8, D9, C3): open from day one as a way to skip ahead (a miss changes nothing); after Basics it keeps its best', async ({
  page,
}) => {
  await open(page, 'learn');
  // Intermediate's check waits for its level: its address goes back to the path
  await page.goto('./#/learn/checkpoint/intermediate');
  await expect(page).toHaveURL(/#\/learn$/);
  await tile(page, 'Basics check').click();
  await expect(sheet(page, 'Basics check').getByText('Get 3 of 4 right to open Intermediate.')).toBeVisible();
  await sheet(page, 'Basics check').getByRole('button', { name: 'Take the check' }).click();
  await expect(page).toHaveURL(/#\/learn\/checkpoint\/basics$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Basics check' })).toBeAttached();
  await showEvery(page, 4);
  await expect(page.getByRole('heading', { level: 1, name: '0 of 4 right.' })).toBeVisible();
  await expect(page.locator('.round-end-say').getByText('Get 3 to open Intermediate.', { exact: true })).toBeVisible();
  // each skill it asked about (Scanning twice), a tap from its Practice
  await expect(page.locator('.round-end-skills a')).toHaveCount(3);
  await page.getByRole('button', { name: 'Close the check' }).click();
  // nothing opened
  await expect(nextTile(page)).toContainText('Scanning');
  await expect(tile(page, 'Naked pairs')).toHaveAccessibleName(/opens after Hidden singles$/);
  // the try is remembered on the check's sheet
  await tile(page, 'Basics check').click();
  await expect(sheet(page, 'Basics check')).toContainText('Your best is 0.');

  await open(page, 'learn', 'light', (s) => {
    for (const id of ['scan', 'notes', 'elim', 'nakedsingle', 'hiddensingle'])
      Object.assign(s.learn.lessons[id] ?? {}, {
        seen: true,
        learned: true,
        drilled: true,
        passed: true,
        mastered: true,
      });
  });
  // Basics is finished, so it's a strip of its skills and its check is gone from the page; its address still works
  await expect(tile(page, 'Basics check')).toHaveCount(0);
  // Intermediate is open, so its check is too: a way to skip ahead (C3)
  await tile(page, 'Intermediate check').click();
  await expect(sheet(page, 'Intermediate check')).toContainText('Get 4 of 5 right to open Advanced.');
  await page.goto('./#/learn/checkpoint/basics');
  await expect(page.getByRole('heading', { level: 1, name: 'Basics check' })).toBeAttached();
  await showEvery(page, 4);
  await expect(page.getByRole('heading', { level: 1, name: '0 of 4 right.' })).toBeVisible();
  // Intermediate is open already: nothing to get
  await expect(page.getByText(/to open/)).toHaveCount(0);
  await page.getByRole('button', { name: 'Close the check' }).click();
  await expect.poll(async () => (await readSave(page)).learn.sessions['checkpoint:basics']).toEqual({ best: 0, of: 4 });
});

test('C3: a passed Basics check opens Intermediate: Naked pairs is the current lesson and Next up, Basics stays open, nothing is mastered', async ({
  page,
}) => {
  await open(page, 'learn', 'light', (s) => {
    s.app.intro = 'skipped';
    s.learn.sessions['checkpoint:basics'] = { best: 3, of: 4 };
  });
  await expect(nextTile(page)).toContainText('Naked pairs');
  await expect(page.getByRole('button', { name: /mastered$/ })).toHaveCount(0);
  // the check wears green, and the skipped Basics lessons still open
  await expect(tile(page, 'Basics check')).toHaveAccessibleName(/passed$/);
  await tile(page, 'Scanning').click();
  await expect(sheet(page, 'Scanning').getByRole('button', { name: 'Start lesson' })).toBeVisible();
  await page.goto('./#/today');
  await expect(page.locator('.today-next').getByRole('heading', { level: 2, name: /Naked pairs/ })).toBeVisible();
});

/**
 * Plays a level check for real, the clock held at `at` so the round is the one the engine deals here: the questions
 * that can be answered from what the engine knows (a number to place, a choice) right first time, `right` of them,
 * the rest by showing the answer.
 */
async function playCheck(page: Page, id: string, at: number, right: number) {
  const c = CHECKPOINTS.find((x) => x.id === id);
  if (!c) throw new Error('no check ' + id);
  let ps = startCheckpoint(c, at);
  let got = 0;
  for (let i = 0; i < c.plan.length; i++) {
    const q = ps.round.task;
    if (!q) throw new Error('round ended early');
    await expect(
      page.getByRole('img', { name: `Question ${String(i + 1)} of ${String(c.plan.length)}`, exact: true }),
    ).toBeVisible();
    const put = q.x.move?.put;
    const reason = q.opts?.all.find((o) => o.right)?.text;
    if (got < right && q.kind === 'place' && put) {
      await page.locator(`.ask .board-cell[data-i="${String(put[0])}"]`).click();
      await page
        .locator('.ask-pad .number-pad-key')
        .nth(put[1] - 1)
        .click();
      await page.getByRole('button', { name: 'Check', exact: true }).click();
      got++;
    } else if (got < right && q.kind === 'explain' && reason) {
      await page.locator('.ask-choice', { hasText: reason }).click();
      got++;
    } else if (got < right && q.kind === 'find' && put) {
      await page.locator(`.ask .board-cell[data-i="${String(put[0])}"]`).click();
      got++;
    }
    await showAnswer(page);
    await onward(page).click();
    ps = nextPractice(ps, false);
  }
  expect(got, 'questions answered right').toBe(right);
}

test('R4-C1: a Basics check passed from Learn after starting Scanning moves the path on to Naked pairs, and it stays there', async ({
  page,
}) => {
  const at = new Date(2026, 11, 16, 12, 0, 0).getTime();
  await page.clock.setFixedTime(at);
  await open(page, 'welcome/where');
  await page.getByRole('dialog', { name: 'Start where?' }).getByRole('button', { name: 'Basics' }).click();
  await expect(page).toHaveURL(/#\/learn\/scan$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Scanning' })).toBeVisible();
  await expect.poll(async () => (await readSave(page)).learn.last?.up).toBe('scan');
  await page.goto('./#/learn');
  await expect(nextTile(page)).toContainText('Scanning');
  await tile(page, 'Basics check').click();
  await sheet(page, 'Basics check').getByRole('button', { name: 'Take the check' }).click();
  await expect(page).toHaveURL(/#\/learn\/checkpoint\/basics$/);
  await playCheck(page, 'basics', at, 3);
  await expect(page.getByRole('heading', { level: 1, name: 'Intermediate is open.' })).toBeVisible();
  await page.getByRole('link', { name: 'Go to Learn' }).click();
  await expect(nextTile(page)).toContainText('Naked pairs');
  await page.goto('./#/today');
  await expect(page.locator('.today-next').getByRole('heading', { level: 2, name: /Naked pairs/ })).toBeVisible();
  await page.reload();
  await expect(page.locator('.today-next').getByRole('heading', { level: 2, name: /Naked pairs/ })).toBeVisible();
  // Scanning's own work is kept
  expect((await readSave(page)).learn.lessons.scan?.seen).toBe(true);
  // Naked pairs mastered: on to Hidden pairs, not back to Scanning
  const s = await readSave(page);
  Object.assign(s.learn.lessons.nakedsubset ?? {}, { seen: true, learned: true, passed: true, mastered: true });
  s.rev += 1;
  await page.evaluate((json) => {
    localStorage.setItem('gsnext.save', json);
  }, JSON.stringify(s));
  await page.goto('about:blank');
  await page.goto('./#/learn');
  await expect(nextTile(page)).toContainText('Hidden pairs');
});

// Codex R4 #2: every way to a check that opens a level. Start where? offers Basics', Intermediate's and Advanced's
// checks; Expert's address with /start was taken too, and its result started a new player on Final step.
test('R4-C2: only the checks Start where? offers skip ahead; Expert’s check opens with Expert, as an ordinary check', async ({
  page,
}) => {
  await open(page, 'learn', 'light', (s) => {
    s.app.intro = 'skipped';
  });
  for (const [id, of, from] of [
    ['basics', 4, 'Basics'],
    ['intermediate', 5, 'Intermediate'],
    ['advanced', 5, 'Advanced'],
  ] as const) {
    await page.goto(`./#/learn/checkpoint/${id}/start`);
    await expect(page.getByRole('img', { name: `Question 1 of ${String(of)}`, exact: true })).toBeVisible();
    await expect(page.getByRole('heading', { level: 1, name: `${from} check` })).toBeAttached();
  }
  await page.goto('./#/learn/checkpoint/expert/start');
  await expect(page).toHaveURL(/#\/learn$/);
  await expect(nextTile(page)).toContainText('Scanning');
  // without /start too, Expert's check waits for Expert
  await page.goto('./#/learn/checkpoint/expert');
  await expect(page).toHaveURL(/#\/learn$/);
  expect(Object.keys((await readSave(page)).learn.sessions).filter((k) => k.startsWith('checkpoint:'))).toEqual([]);

  // Expert open (the Advanced check passed): its check is there from Learn and from the old address, not as a skip
  await open(page, 'learn/checkpoint/expert/start', 'light', (s) => {
    s.app.intro = 'skipped';
    s.learn.sessions['checkpoint:advanced'] = { best: 5, of: 5 };
  });
  await showEvery(page, 5);
  // a miss from Learn changes nothing: Expert is where the player is
  await page.getByRole('button', { name: 'Close the check' }).click();
  await expect(nextTile(page)).toContainText('Simple Coloring');
});

test('C12: a link straight to a locked skill shows it, but Next up stays where the player is', async ({ page }) => {
  await open(page, 'learn/xwing', 'light', (s) => {
    s.app.intro = 'skipped';
  });
  await expect(page.getByRole('heading', { level: 1, name: 'X-Wing' })).toBeVisible();
  await page.goto('./#/today');
  await expect(page.locator('.today-next').getByRole('heading', { level: 2, name: 'Scanning' })).toBeVisible();
  await page.goto('./#/learn');
  await expect(nextTile(page)).toContainText('Scanning');
});

// R4-C7: a check opens with its level, not when the level is done; and a check whose next level is already open
// promised to open it
test('R4-C7: a locked check says it opens with its level; retaking Basics with Intermediate open is just practice', async ({
  page,
}) => {
  await open(page, 'learn', 'light', (s) => {
    s.app.intro = 'skipped';
    s.learn.sessions['checkpoint:basics'] = { best: 3, of: 4 };
  });
  for (const [name, says] of [
    ['Intermediate check', 'Get 4 of 5 right to open Advanced.'],
    ['Advanced check', 'Opens with Advanced.'],
    ['Expert check', 'Opens with Expert.'],
  ] as const) {
    await tile(page, name).click();
    await expect(sheet(page, name)).toContainText(says);
    await sheet(page, name).getByRole('button', { name: 'Close' }).click();
  }
  await tile(page, 'Basics check').click();
  await expect(sheet(page, 'Basics check')).toContainText('4 questions. Your best is 3 right.');
  await sheet(page, 'Basics check').getByRole('button', { name: 'Take the check again' }).click();
  await expect(page).toHaveURL(/#\/learn\/checkpoint\/basics$/);
  await showEvery(page, 4);
  await expect(page.getByRole('heading', { level: 1, name: '0 of 4 right.' })).toBeVisible();
  await expect(page.getByText(/to open|is open/)).toHaveCount(0);

  // Hidden singles done before Scanning: Intermediate is open, so the Basics check opens nothing
  await open(page, 'learn', 'light', (s) => {
    s.app.intro = 'skipped';
    delete s.learn.sessions['checkpoint:basics'];
    Object.assign(s.learn.lessons.hiddensingle ?? {}, { seen: true, learned: true, passed: true, mastered: true });
  });
  await tile(page, 'Basics check').click();
  await expect(sheet(page, 'Basics check')).toContainText('4 questions.');
  await expect(sheet(page, 'Basics check')).not.toContainText('to open');
});

// R4-C6: a stored score no check could give (here 0 of 0 on Expert, as a bad backup code could carry) opened the path
test('R4-C6: a stored Expert score of 0 of 0 opens nothing and doesn’t show as a best', async ({ page }) => {
  await open(page, 'learn', 'light', (s) => {
    s.app.intro = 'skipped';
    s.learn.sessions['checkpoint:expert'] = { best: 0, of: 0 };
  });
  await expect(nextTile(page)).toContainText('Scanning');
  await expect(tile(page, 'Expert check')).not.toHaveAccessibleName(/passed$/);
  await tile(page, 'Expert check').click();
  await expect(sheet(page, 'Expert check')).not.toContainText('best');
  await page.goto('./#/today');
  await expect(page.locator('.today-next').getByRole('heading', { level: 2, name: 'Scanning' })).toBeVisible();
});

// R4-C5: a save from before C12 (or restored from one) already has the locked skill as its last and Up next
test('R4-C5: a saved pointer to a locked skill doesn’t make it Next up in Today or Learn; X-Wing keeps its work', async ({
  page,
}) => {
  await open(page, 'today', 'light', (s) => {
    s.app.intro = 'skipped';
    Object.assign(s.learn.lessons.scan ?? {}, { seen: true });
    Object.assign(s.learn.lessons.xwing ?? {}, { seen: true });
    s.learn.last = { id: 'xwing', up: 'xwing' };
  });
  await expect(page.locator('.today-next').getByRole('heading', { level: 2, name: 'Scanning' })).toBeVisible();
  await page.goto('./#/learn');
  await expect(nextTile(page)).toContainText('Scanning');
  expect((await readSave(page)).learn.lessons.xwing?.seen).toBe(true);
});

test('Intermediate check: What’s next? offers only what’s been taught', async ({ page }) => {
  await open(page, 'learn/checkpoint/intermediate', 'light', (s) => {
    for (const id of [
      'scan',
      'notes',
      'elim',
      'nakedsingle',
      'hiddensingle',
      'nakedsubset',
      'hiddensubset',
      'pointing',
      'boxline',
    ])
      Object.assign(s.learn.lessons[id] ?? {}, {
        seen: true,
        learned: true,
        drilled: true,
        passed: true,
        mastered: true,
      });
  });
  await expect(page.getByRole('heading', { level: 1, name: 'Intermediate check' })).toBeAttached();
  await expect(page.getByText(/checkpoint/i)).toHaveCount(0);
  // four skills to pick from, each one taught by now
  const skills = page.locator('.ask-choices.is-skills .ask-choice');
  await expect(skills).toHaveCount(4);
  await expect(skills.filter({ hasText: /Swordfish|X-Wing|Skyscraper|Kite|Rectangle|Coloring|XY|W-Wing/ })).toHaveCount(
    0,
  );
});

test('Learn: every level shows all its skills, and the ones not open yet say what they wait for (T13)', async ({
  page,
}) => {
  await open(page, 'learn', 'light', master);
  await expect(page.getByRole('heading', { level: 2 })).toHaveText([
    'Basics',
    'Intermediate',
    'Advanced',
    'Expert',
    'Final step',
  ]);
  const level = page.getByRole('region', { name: 'Intermediate' });
  await expect(level.locator('.learn-tile')).toHaveCount(5);
  await expect(level.locator('.learn-tile').first()).toHaveAccessibleName(/open$/);
  await expect(level.locator('.learn-tile').nth(1)).toHaveAccessibleName(/opens after Naked pairs/);
  await expect(page.getByRole('region', { name: 'Final step' }).locator('.learn-tile')).toHaveCount(1);
});

test('Watch: a colored word keeps its spaces in the page text, in WebKit too ("in row 2", not "inrow 2") (T15)', async ({
  page,
}) => {
  await open(page, 'learn/swordfish/watch');
  await expect(page.locator('.teach-words h2')).toBeVisible();
  const total = await page.locator('.ui-steps i').count();
  let words = 0;
  for (let k = 1; k <= total; k++) {
    await expect(page.locator('.ui-steps')).toHaveAttribute('aria-label', `Step ${String(k)} of ${String(total)}`);
    const said = page.locator('.teach-words p');
    const text = (await said.innerText()).replace(/\s/g, ' ');
    for (const w of await said.locator('.teach-word').allInnerTexts()) {
      const word = w.replace(/\s/g, ' ');
      const at = text.indexOf(word);
      expect(text.slice(0, at), text).toMatch(/^$|[ (“]$/);
      expect(text.slice(at + word.length), text).toMatch(/^$|^[ .,:;?!)’”]/);
      words++;
    }
    if (k < total) await page.keyboard.press('ArrowRight');
  }
  expect(words).toBeGreaterThan(5);
});

// D24: at 1024 a lesson's board ran over the words. (Today, Learn, Play and Settings are one centered column in the
// approved design: shell.spec.ts)
for (const [w, h] of [
  [1024, 768],
  [1440, 900],
] as const) {
  test(`D24: two columns at ${w}x${h}: a lesson and Use it`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: h });
    await open(page, 'today', 'light', (s) => {
      s.app.intro = 'skipped';
      master(s);
    });
    // left ends before right starts, and they share the screen's height
    const beside = async (left: string, right: string) => {
      await expect(page.locator(left).first()).toBeVisible();
      await expect(page.locator(right).first()).toBeVisible();
      const [a, b] = [await page.locator(left).first().boundingBox(), await page.locator(right).first().boundingBox()];
      expect((a?.x ?? 0) + (a?.width ?? 0), `${left} ends before ${right}`).toBeLessThanOrEqual(b?.x ?? 0);
      expect(b?.y ?? 9999, `${right} starts beside ${left}`).toBeLessThan((a?.y ?? 0) + (a?.height ?? 0));
      await noSideScroll(page);
    };
    await page.goto('./#/learn/swordfish/watch');
    await beside('.stage-board .board', '.teach-say');
    await page.goto('./#/learn/nakedsubset/useit');
    await beside('.stage .board', '.stage-side');
  });
}

test('D24: a phone held sideways keeps the tab bar', async ({ page }) => {
  await page.setViewportSize({ width: 874, height: 402 });
  await open(page, 'today');
  await expect(page.locator('.tabbar')).toBeVisible();
});

// D26: a fresh Play said "Not yet" four times
test('D26: Play shows best times only once there is one', async ({ page }) => {
  await open(page, 'play');
  await expect(page.getByRole('button', { name: 'Start an Easy puzzle' })).toBeVisible();
  await expect(page.getByText('Not yet')).toHaveCount(0);
  await expect(page.locator('.play-level small')).toHaveCount(0);
  await open(page, 'play', 'light', (s) => {
    s.stats.best = [251, 552, null, null] as never;
  });
  await expect(page.getByRole('radio', { name: /^Medium, .*best time 9 minutes 12 seconds$/ })).toContainText('09:12');
  // the chosen level's row is its next puzzle; its time shows once another is picked
  await page.getByRole('radio', { name: 'Hard' }).click();
  await expect(page.getByRole('radio', { name: /^Easy, .*best time 4 minutes 11 seconds$/ })).toContainText('04:11');
});
