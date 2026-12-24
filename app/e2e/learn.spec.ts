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
  shownTask,
  startCheckpoint,
  applySessionKey,
  buildDrillTask,
  candidates,
  savePractice,
  startPractice,
  hintRungs,
  pool,
  saveUseIt,
  startSpot,
  startUseIt,
  values,
  updateUseIt,
  type UseItBoard,
  type UseItNotes,
} from '../src/engine';
import { spotSettingsOf } from '../src/screens/learn/spotSettings';
import { finishedRound, lastAnswered, nextWrongUseIt, roundOn, shownRound, solvedUseIt, type Kind } from './round-end';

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
      const fg = rgba(cs.color);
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

/** Buttons and links smaller than 44px (the step chips' tap area is their ::before, 12px over and under). */
function smallTargets(page: Page) {
  return page.evaluate(() =>
    [...document.querySelectorAll('button, a[href], [role="radio"]')]
      .filter((el) => {
        if (el.closest('.board, [aria-hidden="true"], [inert]')) return false;
        const r = el.getBoundingClientRect();
        if (!r.width || !r.height || getComputedStyle(el).visibility === 'hidden') return false;
        const extra = el.classList.contains('lesson-stage') ? 24 : 0;
        return r.width < 43.5 || r.height + extra < 43.5;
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
  { name: 'Warm-up, Intermediate', route: 'learn/pointing/practice', board: true, ready: 'Pointing pairs' },
  { name: 'Warm-up', route: 'learn/hiddensingle/practice', board: true, ready: 'Hidden singles' },
  {
    name: 'Practice',
    route: 'learn/hiddensingle/practice',
    board: true,
    ready: 'Hidden singles',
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
    name: 'Keep sharp',
    route: 'keep',
    board: true,
    ready: 'Keep sharp',
    mutate: master,
  },
  {
    name: 'All caught up',
    route: 'keep',
    board: false,
    ready: 'Keep sharp',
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

// the new player (Scanning, Hidden singles) has no parts to tab to, so Tab goes on to its board; the old one's go to the parts
for (const [id, title, on] of [
  ['scan', 'Scanning', /^Row 1, column 1/],
  ['hiddensingle', 'Hidden singles', /^Row 1, column 1/],
  ['swordfish', 'Swordfish', /Watch/],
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
    if (id === 'swordfish') await page.goto('./#/learn/swordfish/watch');
    else await page.getByLabel(new RegExp(`: ${title}$`)).click();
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
  await page.getByLabel(/: Scanning$/).click();
  await expect(page).toHaveURL(/#\/learn\/scan/);
  // going on to Practice, or to another part from its chip, is the same trip
  await expect(page.locator('.teach-words h2')).toBeVisible();
  for (let k = 1; k < 11; k++) await page.keyboard.press('ArrowRight');
  await page.getByRole('button', { name: 'Practice', exact: true }).click();
  await expect(page).toHaveURL(/#\/learn\/scan\/practice$/);
  await page.locator('.lesson-stage').nth(2).click();
  await expect(page).toHaveURL(/#\/learn\/scan\/useit$/);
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

test('Lesson keys (hunt B4): Enter steps Watch on; in Practice H takes the next hint, S only Show me, Escape closes the panel and then the lesson', async ({
  page,
}) => {
  await open(page, 'learn/scan/watch');
  await expect.poll(() => watchStep(page)).toBe(1);
  await page.locator('#screen-title').focus();
  await page.keyboard.press('Enter');
  await expect.poll(() => watchStep(page)).toBe(2);
  await page.goto('./#/learn/hiddensingle/practice');
  await page.getByRole('button', { name: 'Skip warm-up' }).click();
  await expect(page.getByText(/Practice, 1 of \d+/)).toBeVisible();
  await page.locator('#screen-title').focus();
  const hintLine = page.locator('.ui-hint-text');
  await expect(hintLine).toHaveClass(/is-empty/);
  await page.keyboard.press('s'); // nothing offers Show me yet
  await expect(hintLine).toHaveClass(/is-empty/);
  await page.keyboard.press('h');
  await expect(hintLine).not.toHaveClass(/is-empty/);
  // a wrong answer brings up the panel: Escape closes it, a second Escape leaves the lesson
  await page.locator('.board [aria-label*="empty"]').first().click();
  await page.getByRole('button', { name: 'Check', exact: true }).click();
  await page.locator('#screen-title').focus();
  const panel = page.locator('.ui-panel');
  if (await panel.count()) {
    await page.keyboard.press('Escape');
    await expect(panel).toHaveCount(0);
  }
  await page.keyboard.press('Escape');
  await expect(page).toHaveURL(/#\/learn$/);
});

test.describe('Lesson layouts: the board and its controls fit (hunt B1, B2, B7)', () => {
  test.skip(({ browserName }) => browserName !== 'chromium', 'layout is the same in both engines: once');
  const box = (page: Page, sel: string) =>
    page
      .locator(sel)
      .first()
      .evaluate((el) => {
        const r = el.getBoundingClientRect();
        return { top: r.top, bottom: r.bottom, left: r.left, right: r.right, height: r.height };
      });
  const start = async (page: Page, route: string) => {
    await open(page, route);
    if (route.endsWith('practice')) await page.getByRole('button', { name: 'Skip warm-up' }).click();
    await page.locator('.board').first().waitFor();
  };

  test('Practice refits after the fonts finish loading', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 667 });
    let release!: () => void;
    const delayed = new Promise<void>((resolve) => {
      release = resolve;
    });
    await page.route(/\.woff2$/, async (route) => {
      await delayed;
      await route.continue();
    });
    await page.goto('./#/learn/scan/practice', { waitUntil: 'domcontentloaded' });
    const wrap = page.locator('.lesson-board-wrap');
    await expect(wrap).toBeVisible();
    expect(await page.evaluate(() => document.fonts.status)).toBe('loading');
    // Stand in for a stale measurement. Only a fresh fit writes the CSS variable.
    await wrap.evaluate((el) => {
      (el as HTMLElement).style.setProperty('--q-board', '1px');
    });
    release();
    await page.evaluate(() => document.fonts.ready);
    await expect
      .poll(() => wrap.evaluate((el) => parseFloat(getComputedStyle(el).getPropertyValue('--q-board'))))
      .toBeGreaterThan(200);
    await expect(page.getByRole('button', { name: 'Check', exact: true })).toBeInViewport({ ratio: 1 });
  });
  test('laptop 1280x800: Practice and Spot keep the whole board and Check in one view (B1)', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    for (const route of ['learn/hiddensingle/practice', 'learn/xwing/spot']) {
      await start(page, route);
      const b = await box(page, '.lesson-board-wrap .board');
      const c = await box(page, '.q-bar');
      expect(b.bottom, `${route}: board bottom`).toBeLessThanOrEqual(800);
      expect(c.bottom, `${route}: Check`).toBeLessThanOrEqual(800);
      expect(c.left, `${route}: controls beside the board`).toBeGreaterThanOrEqual(b.right);
    }
  });

  test('sideways 874x402: Practice, Spot and Use it boards fit the height; Use it keys beside the board (B2)', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 874, height: 402 });
    for (const route of ['learn/hiddensingle/practice', 'learn/xwing/spot', 'learn/scan/useit']) {
      await start(page, route);
      const b = await box(page, '.board');
      expect(b.height, `${route}: board height`).toBeLessThanOrEqual(402 - 16);
    }
    const b = await box(page, '.board');
    const pad = await box(page, '.number-pad');
    expect(pad.left).toBeGreaterThanOrEqual(b.right);
  });

  // design review B3 and Bob's addendum: on upright phones every kind of question fits: the whole board, the
  // answers, the hint line and Check, and nothing (the bar) sits over the keys
  for (const [w, h] of [
    [402, 874],
    [375, 667],
  ] as const) {
    for (const [id, t, kind] of [
      ['hiddensingle', S.HIDDEN_SINGLE, 'explain'],
      ['hiddensingle', S.HIDDEN_SINGLE, 'place'],
      ['hiddensingle', S.HIDDEN_SINGLE, 'find'],
      ['elim', S.ELIM, 'cut'],
      ['notes', S.NOTES, 'notes'],
    ] as const) {
      test(`phone ${String(w)}x${String(h)}: a ${kind} question fits, with Check in view and nothing over the keys (B3)`, async ({
        page,
      }) => {
        await page.setViewportSize({ width: w, height: h });
        await open(page, `learn/${id}/practice`, 'light', (s) => {
          s.learn.lessons[id] = { ...(s.learn.lessons[id] ?? {}), warm: true } as never;
          s.learn.sessions[`drill:${id}:drill`] = roundOn(t, kind);
        });
        await page.locator('.lesson-board-wrap .board').waitFor();
        if (kind === 'place' || kind === 'cut' || kind === 'notes')
          await page.locator('.board [aria-label*="empty"], .board .board-cell:not(.is-given)').first().click();
        await page.locator('.ui-hint button').click();
        await page.evaluate(() => {
          window.scrollTo(0, 0);
        });
        const b = await box(page, '.lesson-board-wrap .board');
        const bar = await box(page, '.q-bar');
        const hint = await box(page, '.ui-hint');
        expect(b.top, 'board in view').toBeGreaterThanOrEqual(0);
        const column = await page.locator('.lesson-board-wrap').evaluate((el) => el.clientWidth);
        expect(b.right - b.left, 'board at least 72% of its column, rounded down').toBeGreaterThanOrEqual(
          Math.floor(column * 0.72),
        );
        // a short phone may not fit it all: then the rest scrolls under the pinned board, between it and Check (B6)
        const over = await page.locator('.lesson-board-wrap[data-over]').count();
        if (h >= 800) expect(over, 'everything fits on a tall phone').toBe(0);
        // with headroom: a little taller text (Linux fonts, CI) must still fit, so the board has 40px to give
        if (h >= 800) {
          const full = await page.locator('.q-screen').evaluate((e) => e.clientWidth);
          expect(b.right - b.left - full * 0.72, 'board can give 40px before the floor').toBeGreaterThanOrEqual(40);
        }
        expect(bar.bottom, 'Check in view').toBeLessThanOrEqual(h + 0.5);
        if (!over) expect(hint.bottom, 'hint line above the bar').toBeLessThanOrEqual(bar.top + 1);
        // scrolled to the end, nothing is left under the bar
        await page.evaluate(() => {
          window.scrollTo(0, document.documentElement.scrollHeight);
        });
        const hintEnd = await box(page, '.ui-hint');
        const barEnd = await box(page, '.q-bar');
        expect(hintEnd.bottom, 'hint line above the bar').toBeLessThanOrEqual(barEnd.top + 1);
        const last = page.locator('.q-keys .number-pad-key, .q-choice').last();
        if (await last.count()) {
          const k = await last.boundingBox();
          expect(k && k.y + k.height <= barEnd.top + 1, 'nothing under the bar').toBe(true);
        }
      });
    }
  }

  // B8 (was re-check N3): Check with nothing to check says so in the instruction's own place, so the board, the hint
  // line and Check don't move or change size; a hint already taken stays
  for (const [w, h] of [
    [402, 874],
    [375, 667],
    [320, 568],
  ] as const) {
    for (const kind of ['place', 'explain'] as const)
      test(`phone ${String(w)}x${String(h)}: a ${kind} question's "first" note moves nothing (B8)`, async ({
        page,
      }) => {
        await page.setViewportSize({ width: w, height: h });
        await open(page, 'learn/hiddensingle/practice', 'light', (s) => {
          s.learn.lessons.hiddensingle = { ...(s.learn.lessons.hiddensingle ?? {}), warm: true } as never;
          s.learn.sessions['drill:hiddensingle:drill'] = roundOn(S.HIDDEN_SINGLE, kind);
        });
        await page.locator('.lesson-board-wrap .board').waitFor();
        await page.locator('.ui-hint button').click();
        const hintWords = (await page.locator('.ui-hint-words').innerText()).trim();
        const where = async () => {
          const b = await box(page, '.lesson-board-wrap .board');
          const check = await box(page, '.q-bar .ui-btn:last-child');
          // the board stays put (pinned, on a short phone) and Check keeps its size (at 320, a three-line hint plus
          // the note is a line taller: the pinned bar may then slide down to the bottom edge, still whole in view)
          return { board: b, checkW: check.right - check.left };
        };
        const before = await where();
        await page.getByRole('button', { name: 'Check' }).click();
        const note = kind === 'place' ? 'Choose a square and a number first.' : 'Pick an answer first.';
        await expect(page.locator('.q-issue')).toHaveText(note);
        // seen, not only inside the window: its centre is its own, not the pinned board's or bar's. Where its place
        // had scrolled under them, the page scrolls just enough to show it (Codex R3 #3)
        await expect
          .poll(() =>
            page.locator('.q-issue').evaluate((e) => {
              const r = e.getBoundingClientRect();
              const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
              return !!hit && (e.contains(hit) || hit.contains(e));
            }),
          )
          .toBe(true);
        // (the page may settle the board onto its pin: Playwright's own scroll to Hint can leave it a pixel or two off)
        const after = await where();
        expect(after.checkW, 'Check keeps its size').toBe(before.checkW);
        expect(after.board.right - after.board.left, 'the board keeps its size').toBe(
          before.board.right - before.board.left,
        );
        expect(Math.abs(after.board.top - before.board.top), 'the board stays put').toBeLessThanOrEqual(2);
        // the hint taken before stays on screen
        expect((await page.locator('.ui-hint-words').innerText()).trim()).toContain(hintWords);
        const check = await box(page, '.q-bar .ui-btn:last-child');
        expect(check.bottom, 'Check in view').toBeLessThanOrEqual(h + 0.5);
      });
  }

  // B6 (was re-check N6, the bar after the keys): a short phone that can't fit it all keeps the board pinned under the
  // header and Check pinned to the bottom; what's between them scrolls, and at the end nothing is under the bar
  for (const [w, h] of [
    [375, 667],
    [320, 568],
  ] as const) {
    for (const kind of ['explain', 'place'] as const) {
      test(`phone ${String(w)}x${String(h)}: a ${kind} question keeps the board and Check in view while the rest scrolls (B6)`, async ({
        page,
      }) => {
        await page.setViewportSize({ width: w, height: h });
        await open(page, 'learn/hiddensingle/practice', 'light', (s) => {
          s.learn.lessons.hiddensingle = { ...(s.learn.lessons.hiddensingle ?? {}), warm: true } as never;
          s.learn.sessions['drill:hiddensingle:drill'] = roundOn(S.HIDDEN_SINGLE, kind);
        });
        await page.locator('.lesson-board-wrap .board').waitFor();
        const head = await box(page, '.lesson-head');
        const check = page.getByRole('button', { name: 'Check' });
        for (const to of ['top', 'end'] as const) {
          await page.evaluate((to) => {
            window.scrollTo(0, to === 'top' ? 0 : document.documentElement.scrollHeight);
          }, to);
          const b = await box(page, '.lesson-board-wrap .board');
          const bar = await box(page, '.q-bar');
          expect(b.top, `${to}: whole board under the header`).toBeGreaterThanOrEqual(head.bottom - 1);
          expect(b.bottom, `${to}: whole board above Check`).toBeLessThanOrEqual(bar.top + 1);
          await expect(check, `${to}: Check in view`).toBeInViewport({ ratio: 1 });
        }
        // the board's notes still read: a board that scrolls keeps 72% of the window's width (re-check N6, owner OK;
        // Codex R3 #6)
        const b = await box(page, '.lesson-board-wrap .board');
        const col = await page.locator('.q-screen').evaluate((e) => e.clientWidth);
        expect(b.right - b.left, 'board size').toBeGreaterThanOrEqual(Math.floor(Math.min(col, w * 0.72)));
        const last = page.locator('.q-keys .number-pad-key, .q-choice').last();
        const k = await last.boundingBox();
        const bar = await page.locator('.q-bar').boundingBox();
        expect(k && bar && k.y + k.height <= bar.y + 1, 'nothing under the bar').toBe(true);
      });
    }
  }

  test('phone 375x667: Check is in reach without scrolling (B7)', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 667 });
    await start(page, 'learn/hiddensingle/practice');
    await page.locator('.board [aria-label*="empty"]').first().click();
    await page.evaluate(() => {
      window.scrollTo(0, 0);
    });
    const c = await box(page, '.q-bar');
    // in view, pinned to the bottom, at every size (B6)
    expect(c.bottom).toBeLessThanOrEqual(667 + 0.5);
  });
});

// ---------------------------------------------------------------- flows that save

test('Learn: the current lesson sits in the icon column with a compact Start inside the gutter, in view above the tab bar', async ({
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
    const row = page.locator('.learn-lesson.is-now');
    await expect(row).toContainText('Full notes');
    const btn = row.getByRole('link', { name: 'Start: Full notes' });
    await expect(btn).toBeInViewport();
    const b = await btn.boundingBox();
    expect(b && b.x >= 20 - 0.5 && b.x + b.width <= w - 20 + 0.5, `Start inside the gutter at ${String(w)}`).toBe(true);
    // one straight column: the current icon's center lines up with the others'
    const cx = async (sel: string) => {
      const r = await page.locator(sel).first().boundingBox();
      return r ? r.x + r.width / 2 : -1;
    };
    expect(Math.abs((await cx('.learn-ic-now')) - (await cx('.learn-ic-done')))).toBeLessThan(1);
  }
});

test('Watch, last step (re-check N9): the corner squares stay square; lines stay inside the frame', async ({
  page,
}) => {
  await open(page, 'learn/wwing/watch', 'light', master); // still in the old player
  const next = page.getByRole('button', { name: 'Next', exact: true });
  await expect(next).toBeVisible();
  for (let i = 0; i < 20 && (await next.count()); i++) await next.click();
  await expect(page.locator('.lesson-board-wrap .board-overlay')).toBeAttached();
  const corner = page.locator('.lesson-board-wrap .board-row').last().locator('.board-cell').last();
  await expect(corner).toHaveCSS('border-bottom-right-radius', '0px');
  await expect(corner).toHaveCSS('border-bottom-width', '0px');
  const first = page.locator('.lesson-board-wrap .board-row').last().locator('.board-cell').first();
  await expect(first).toHaveCSS('border-bottom-left-radius', '0px');
  await expect(page.locator('.lesson-board-wrap .board-overlay')).toHaveCSS('overflow', 'hidden');
});

test('Use it coach at 375 (re-check N11): the words start at the top of the card; More never covers a word', async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 667 });
  for (const theme of ['light', 'dark'] as const) {
    await open(page, 'learn/hiddensingle/useit', theme, master);
    const card = await page.locator('.use-side .ui-coach').boundingBox();
    const text = await page.locator('.use-side .ui-coach-text').boundingBox();
    expect(card && text && text.y - card.y, 'no empty band above the words').toBeLessThanOrEqual(12);
    const more = page.locator('.use-side .ui-coach-more');
    if (await more.count()) {
      // it stands beside the clamped line (the fix round: a word was cut in half under it)
      const m = await more.boundingBox();
      const line = await page.locator('.use-side .ui-coach-line').boundingBox();
      expect(m && line && m.x - (line.x + line.width), 'More after the line').toBeGreaterThanOrEqual(0);
    }
  }
});

test('Practice why-question: after Do it, each wrong reason says why it is wrong, with no marker words (R3)', async ({
  page,
}) => {
  await open(page, 'learn/hiddensingle/practice', 'light', (s) => {
    s.learn.lessons.hiddensingle = { ...(s.learn.lessons.hiddensingle ?? {}), warm: true } as never;
    s.learn.sessions['drill:hiddensingle:drill'] = roundOn(S.HIDDEN_SINGLE, 'explain');
  });
  const rung = page.getByRole('button', { name: /^(Hint|Where\?|Show me|Do it)$/ });
  for (let k = 0; k < 5; k++) {
    const label = await rung.first().innerText();
    await rung.first().click();
    if (label === 'Do it') break;
  }
  const whys = page.locator('.q-choice-why');
  await expect(whys.first()).toBeVisible();
  await expect(whys).toHaveCount((await page.locator('.q-choice').count()) - 1);
  for (const t of await whys.allInnerTexts()) expect(t).not.toMatch(/outlined|\(marked\)|\(red\)|shaded/);
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT, fullPage: true });
});

test('Practice why-question: a wrong pick keeps its reason on its own row, and only that one (review2 #6)', async ({
  page,
}) => {
  for (const theme of ['light', 'dark'] as const) {
    await open(page, 'learn/hiddensingle/practice', theme, (s) => {
      s.learn.lessons.hiddensingle = { ...(s.learn.lessons.hiddensingle ?? {}), warm: true } as never;
      s.learn.sessions['drill:hiddensingle:drill'] = roundOn(S.HIDDEN_SINGLE, 'explain');
    });
    const choices = page.locator('.q-choice');
    await expect(choices.first()).toBeVisible();
    let wrong = -1;
    for (let k = 0; k < (await choices.count()) && wrong < 0; k++) {
      await choices.nth(k).click();
      await page.getByRole('button', { name: 'Check' }).click();
      const again = page.getByRole('button', { name: 'Try again' });
      if (await again.isVisible()) {
        wrong = k;
        await again.click();
      } else break;
    }
    expect(wrong, 'a wrong option was picked').toBeGreaterThanOrEqual(0);
    const whys = page.locator('.q-choice-why');
    await expect(whys).toHaveCount(1);
    await expect(choices.nth(wrong).locator('.q-choice-why')).toBeVisible();
    if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-${theme}.png` });
    // it's saved with the question
    await page.reload();
    await expect(page.locator('.q-choice').nth(wrong).locator('.q-choice-why')).toBeVisible();
    await expect(page.locator('.q-choice-why')).toHaveCount(1);
  }
});

test('Lesson stage chips on a laptop (re-check N15): at most 140px each, left-aligned under the title', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await open(page, 'learn/swordfish/watch', 'light', master);
  await expect(page.locator('.lesson-stage')).toHaveCount(4);
  const chips = await page.locator('.lesson-stage').evaluateAll((els) => els.map((e) => e.getBoundingClientRect()));
  expect(chips).toHaveLength(4);
  for (const c of chips) expect(c.width).toBeLessThanOrEqual(140);
  const nav = await page.locator('.lesson-stages').boundingBox();
  expect(nav && Math.abs((chips[0]?.left ?? 0) - nav.x) < 1, 'left-aligned').toBe(true);
});

test('Learn: Start on the current lesson opens it on Watch; locked lessons say they are locked', async ({ page }) => {
  await open(page, 'learn');
  await expect(page.getByRole('button', { name: 'Full notes, locked' })).toBeVisible();
  await page.getByRole('link', { name: 'Start: Scanning' }).click();
  await expect(page).toHaveURL(/#\/learn\/scan/);
  await expect(page.getByRole('heading', { level: 1, name: 'Scanning' })).toBeVisible();
  await expect.poll(() => watchStep(page)).toBe(1);
  await expect.poll(async () => (await readSave(page)).learn.last?.id).toBe('scan');
});

test('Learn: a locked skill opens nothing; a toast says which skill comes first', async ({ page }) => {
  await open(page, 'learn');
  await page.getByRole('button', { name: 'Elimination, locked' }).click();
  await expect(page.locator('.ui-toast').filter({ hasText: 'Opens after Full notes.' })).toBeVisible();
  await expect(page.locator('#app-live')).toHaveText('Opens after Full notes.');
  await expect(page).toHaveURL(/#\/learn$/);
  // the side branch's skills too (audit E4), once its group is open
  await page.getByRole('button', { name: /^Corner and center notes/ }).click();
  await page.getByRole('button', { name: 'Center notes, opens after Corner notes' }).click();
  await expect(page.locator('.ui-toast').filter({ hasText: 'Opens after Corner notes.' })).toBeVisible();
  await expect(page).toHaveURL(/#\/learn$/);
});

/** The step Watch is on, as it's read out, in the new player (.teach) or the old one. */
const watchStep = async (page: Page) =>
  Number(
    /Step (\d+) of/.exec(await page.locator('.teach-words .sr-only, .watch-card-top .sr-only').innerText())?.[1] ?? 0,
  );

test('Learn after opening an advanced lesson: earlier levels say what is really learned (hunt B9)', async ({
  page,
}) => {
  await open(page, 'learn/xwing/watch');
  await expect.poll(() => watchStep(page)).toBe(1);
  await page.goto('./#/learn');
  await expect(page.locator('.learn-count')).toHaveText('0 of 20 mastered');
  await expect(page.getByText('All 5 mastered')).toHaveCount(0);
  await expect(page.getByText('All 4 mastered')).toHaveCount(0);
  // the level's header says only how many: no description (owner, 12/13)
  const basics = page.getByRole('button', { name: /^Basics\s*0 of 5$/ });
  if ((await basics.getAttribute('aria-expanded')) === 'false') await basics.click();
  await expect(page.getByRole('link', { name: /^Scanning, (open|up next)$/ })).toBeVisible();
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
  await expect(page.locator('.learn-count')).toHaveText('0 of 20 mastered');
  // the main path goes on to Full notes; the side branch's Corner notes opens too, Center after it (audit E4)
  const notes = page.getByRole('link', { name: /^Full notes, (open|up next)$/ });
  await expect(notes).toBeVisible();
  await expect(page.getByRole('button', { name: 'Elimination, locked' })).toBeVisible();
  // the optional branch hangs right under Full notes, shut until you open it (owner, 12/13)
  await expect(page.locator('.learn-lesson, .learn-side').nth(2)).toHaveClass(/learn-side/);
  const side = page.getByRole('button', { name: /^Corner and center notes/ });
  await expect(side).toHaveAttribute('aria-expanded', 'false');
  await side.click();
  await expect(page.getByRole('link', { name: 'Corner notes, open' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Center notes, opens after Corner notes' })).toBeVisible();
  await notes.click();
  await expect(page).toHaveURL(/#\/learn\/notes$/);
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
    const now = page.locator('.learn-lesson.is-now');
    const placed = async (when: string) => {
      await expect(now).toBeVisible();
      const cut = await page.evaluate(() =>
        [...document.querySelectorAll('.learn-lvl-h, .learn-lesson, .learn-side, .learn-cp, .learn-intro')]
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
    await now.getByRole('link').first().click();
    await expect(page).not.toHaveURL(/#\/learn$/);
    await page.goBack();
    await expect(page).toHaveURL(/#\/learn$/);
    await placed('back from a lesson');
  });

// C14: the optional group was "Another way to take notes", out of line with the lessons, its locked rows numbered 1, 2
test('Learn: the optional group is "Corner and center notes", in line with the lessons; locked rows show a lock', async ({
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
  const side = page.getByRole('button', { name: /^Corner and center notes/ });
  await side.click();
  const left = (sel: string) =>
    page
      .locator(sel)
      .first()
      .evaluate((e) => Math.round(e.getBoundingClientRect().left));
  expect(
    Math.abs(
      (await left('.learn-side-head .learn-row-text b')) -
        (await left('.learn-lvl-body > .learn-lesson .learn-lesson-name')),
    ),
  ).toBeLessThan(2);
  expect(
    Math.abs((await left('.learn-ic-side')) - (await left('.learn-lvl-body > .learn-lesson .learn-ic'))),
  ).toBeLessThan(6);
  // no numbers in the icon column; a lock on each locked lesson, the side branch's too
  await expect(page.locator('.learn-ic-n')).toHaveCount(0);
  for (const name of ['Elimination, locked', 'Center notes, opens after Corner notes'])
    await expect(page.getByRole('button', { name }).locator('.learn-ic svg')).toHaveCount(1);
});

test('Learn (owner 12/13): the optional notes group starts shut, open only while one of its lessons is current', async ({
  page,
}) => {
  const side = page.getByRole('button', { name: /^Corner and center notes/ });
  await open(page, 'learn');
  await expect(side).toHaveAttribute('aria-expanded', 'false');
  // Corner was opened once, then Scanning: it isn't current any more
  await open(page, 'learn', 'light', (s) => {
    Object.assign(s.learn.lessons.corner ?? {}, { seen: true });
    Object.assign(s.learn, { last: { id: 'scan', up: 'scan' } });
  });
  await expect(side).toHaveAttribute('aria-expanded', 'false');
  // Corner current: open on the path (Scanning done), as a stored pointer must be to count (R4-C5)
  await open(page, 'learn', 'light', (s) => {
    Object.assign(s.learn.lessons.scan ?? {}, { seen: true, learned: true, passed: true, mastered: true });
    Object.assign(s.learn.lessons.corner ?? {}, { seen: true });
    Object.assign(s.learn, { last: { id: 'corner', up: 'corner' } });
  });
  await expect(side).toHaveAttribute('aria-expanded', 'true');
});

// both players: X-Wing is written as steps, Swordfish still has the old frames
for (const [id, back] of [
  ['xwing', 'Back'],
  ['swordfish', 'Previous step'],
] as const)
  test(`Watch, ${id}: Next and Back step through, and where you are is saved`, async ({ page }) => {
    await open(page, `learn/${id}/watch`);
    await expect.poll(() => watchStep(page)).toBe(1);
    await page.getByRole('button', { name: 'Next', exact: true }).click();
    await page.getByRole('button', { name: 'Next', exact: true }).click();
    await expect.poll(() => watchStep(page)).toBe(3);
    await page.getByRole('button', { name: back, exact: true }).click();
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
    page.locator('.watch-swipe').evaluate(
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
  // D11: the chip names the part you're in on every step, and nothing beside it repeats the count
  const top = page.locator('.watch-card-top');
  await expect(top.locator('.ui-chip [aria-hidden="true"]')).toHaveText('What it is');
  for (let k = 0; k < 30; k++) {
    if (/Why|More|Careful|In short/.test(await top.locator('[aria-hidden="true"]').first().innerText())) break;
    await page.keyboard.press('ArrowRight');
  }
  await expect(top.locator('.ui-chip [aria-hidden="true"]')).toHaveText(
    /^(Why it works|More examples|Careful|In short)$/,
  );
  await expect(top.locator('.lesson-micro')).toHaveCount(0);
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

// D27: a right answer's square is the intro's green, not the selection's pink
for (const theme of ['light', 'dark'] as const)
  test(`Practice ${theme}: a right answer's square turns green (D27)`, async ({ page }) => {
    await open(page, 'learn/scan/practice', theme);
    const area = page.locator('.lesson-board-wrap .board-cell.m-area:not(.is-given)');
    await expect(area.first()).toBeVisible();
    // tap the area's open squares until one is right; a wrong one goes back with Try again
    for (let k = 0, n = await area.count(); k < n; k++) {
      await area.nth(k).click();
      await page.getByRole('button', { name: 'Check', exact: true }).click();
      const tryAgain = page.getByRole('button', { name: 'Try again' });
      await expect(tryAgain.or(page.getByText('Right!', { exact: false })).first()).toBeVisible();
      if (await tryAgain.count()) {
        await tryAgain.click();
        continue;
      }
      break;
    }
    const sq = page.locator('.lesson-board-wrap.is-right .board-cell.m-answer');
    await expect(sq).toHaveCount(1);
    const seen = theme === 'light' ? 'rgb(34, 203, 144)' : 'rgb(59, 232, 168)';
    await expect.poll(() => sq.evaluate((e) => getComputedStyle(e).backgroundColor)).toBe(seen);
  });

test('Practice: the warm-up, then a round: a wrong answer, the hint ladder, the answer, saved', async ({ page }) => {
  test.setTimeout(60_000);
  await open(page, 'learn/hiddensingle/practice');
  await expect(page.getByText(/Warm-up, 1 of \d+/)).toBeVisible();
  await page.getByRole('button', { name: 'Skip warm-up' }).click();
  await expect(page.getByText(/Practice, 1 of \d+/)).toBeVisible();
  // the mastery rule, said before the round, not only after it (audit E6), in the hint line beside Hint (C18)
  // the goal in the top line from the start, the hint rule beside Hint (Codex R3 #3)
  await expect(page.getByText(/^Practice, 1 of \d+ · Get 5 of \d+ right first time$/)).toBeVisible();
  await expect(page.locator('.ui-hint-words')).toHaveText('Hints don’t count.');
  await expect.poll(async () => (await readSave(page)).learn.lessons.hiddensingle?.warm).toBe(true);
  // a Check with nothing picked says what to do first
  await page.getByRole('button', { name: 'Check', exact: true }).click();
  await expect(page.locator('.q-issue')).toBeVisible();
  // heard through the app's live region (audit D3, D8), the line itself no longer a status that's inserted filled
  await expect(page.locator('#app-live')).toHaveText((await page.locator('.q-issue').innerText()).trim());
  await expect(page.locator('.q-issue')).not.toHaveAttribute('role', 'status');
  // climb the ladder to the answer
  for (let k = 0; k < 6; k++) {
    const next = page.locator('.ui-hint button');
    if (!(await next.count())) break;
    await next.click();
  }
  await expect(page.getByRole('heading', { name: 'Here it is' })).toBeVisible();
  await expect(page.locator('#app-live')).toHaveText(/^Here it is\. \S/);
  await page
    .getByRole('button', { name: /Next|One more like this/ })
    .last()
    .click();
  await expect(page.getByText(/Practice, [12] of \d+/)).toBeVisible();
  await expect.poll(async () => !!(await readSave(page)).learn.sessions['drill:hiddensingle:drill']).toBe(true);
  await expect.poll(async () => (await readSave(page)).today.days.length).toBeGreaterThan(0);
  await page.reload();
  await expect(page.getByText(/Practice, [12] of \d+/)).toBeVisible();
});

test('Use it: the coach ladder; Show me and Do it stop the solve counting, and the card says why (T10)', async ({
  page,
}) => {
  test.setTimeout(120_000);
  await open(page, 'learn/scan/useit');
  await expect(page.getByText('Mistakes: 0 of 3')).toBeVisible();
  const coach = page.locator('.ui-coach .ui-btn');
  await expect(coach).toHaveText('Hint');
  await coach.click();
  // no "Hint 1 of 3" counter (R7: fewer words)
  await expect(page.locator('.ui-coach-kicker')).toHaveText('Hint');
  await expect(coach).toHaveText('Where?');
  await coach.click();
  await expect(coach).toHaveText(/^Show me/);
  // its cost beside it, never behind More (C5)
  await expect(page.locator('.ui-coach-note')).toHaveText('Won’t count');
  await coach.click();
  // a hint is never cut on a phone with room (R1): no More, the whole line shows
  if ((page.viewportSize()?.height ?? 0) > 700) {
    await expect(page.locator('.ui-coach-more')).toHaveCount(0);
    await expect(page.locator('.ui-coach-line.is-clamped')).toHaveCount(0);
  }
  for (let k = 0; k < 400 && (await coach.count()); k++) await coach.click();
  await expect(page.getByRole('heading', { name: 'You finished it' })).toBeVisible();
  const why = 'It doesn’t count: Show me or Do it was used. Hint and Where? are fine.';
  await expect(page.getByText(why)).toBeVisible();
  await expect.poll(async () => (await readSave(page)).today.days.length).toBe(1);
  expect((await readSave(page)).learn.lessons.scan?.applyDone ?? []).toEqual([]);
  // audit A5: a reload keeps the finished card and its result, not a new puzzle
  await page.reload();
  await expect(page.getByRole('heading', { name: 'You finished it' })).toBeVisible();
  await expect(page.getByText(why)).toBeVisible();
  // one solve is enough for Scanning: no "Puzzle 1 of 2" count to work through (C29)
  await expect(page.locator('.use-nav .lesson-micro')).toHaveText('Solve any one');
  await expect(page.getByText('Puzzle 1 of', { exact: false })).toHaveCount(0);
});

test('Use it: a wrong digit counts as practice today (audit A10); Notes on comes back after a reload (A11)', async ({
  page,
}) => {
  await open(page, 'learn/nakedsingle/useit');
  await expect(page.getByText('Mistakes: 0 of 3')).toBeVisible();
  expect((await readSave(page)).today.days).toEqual([]);
  await page.locator('.board [aria-label*="empty"]').first().click();
  for (let d = 1; d <= 9; d++) {
    const key = page.locator('.number-pad-key').nth(d - 1);
    if ((await key.getAttribute('aria-disabled')) === 'true') continue;
    await key.click();
    if (/Mistakes: [1-9]/.test(await page.locator('.use-meta').innerText())) break;
  }
  await expect.poll(async () => (await readSave(page)).today.days.length).toBe(1);
  await page.getByRole('button', { name: /^Notes/ }).click();
  await expect(page.getByRole('button', { name: /^Notes/ })).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(async () => JSON.stringify((await readSave(page)).learn.sessions)).toContain('"mode":"erase"');
  await page.reload();
  await expect(page.getByRole('button', { name: /^Notes/ })).toHaveAttribute('aria-pressed', 'true');
});

test('Use it: a wrong digit is heard, with the count (audit D1)', async ({ page }) => {
  await open(page, 'learn/nakedsingle/useit');
  await page.locator('.board [aria-label*="empty"]').first().click();
  for (let d = 1; d <= 9; d++) {
    const key = page.locator('.number-pad-key').nth(d - 1);
    if ((await key.getAttribute('aria-disabled')) === 'true') continue;
    await key.click();
    if (/Mistakes: [1-9]/.test(await page.locator('.use-meta').innerText())) break;
  }
  await expect(page.locator('#app-live')).toHaveText(/^\d is not right\. Mistakes: 1 of 3\.$/);
  // the first mistake says once what the limit does (R17)
  // in the chip's terms: "Mistakes: 1 of 3" allows three (C11)
  await expect(page.locator('.ui-coach')).toContainText('A 4th mistake and this one won’t count.');
  await expect(page.locator('.ui-coach')).not.toContainText('More than 3');
});

test('Use it: press and hold a key to do the other thing once: in place mode, a hold rubs out that note (parity)', async ({
  page,
}) => {
  await open(page, 'learn/nakedsingle/useit');
  const first = page.locator('.board [aria-label*="empty, notes"]').first();
  const sq = page.locator(`.board [data-i="${(await first.getAttribute('data-i')) ?? ''}"]`);
  await sq.click();
  const label = (await sq.getAttribute('aria-label')) ?? '';
  const d = Number(/notes (\d)/.exec(label)?.[1]);
  const key = page.locator('.number-pad-key').nth(d - 1);
  const k = await key.boundingBox();
  if (!k) throw new Error('no key');
  await page.mouse.move(k.x + k.width / 2, k.y + k.height / 2);
  await page.mouse.down();
  await expect(sq).not.toHaveAttribute('aria-label', label);
  await page.mouse.up();
  const after = (await sq.getAttribute('aria-label')) ?? '';
  expect(after).toContain('empty');
  expect(/notes ([\d ]+)/.exec(after)?.[1]?.split(' ') ?? []).not.toContain(String(d));
  // still placing digits: the hold didn't switch the mode
  await expect(page.getByRole('button', { name: /^Notes/ })).toHaveAttribute('aria-pressed', 'false');
});

test('Full notes Use it: with every note right, the hints end without a Do it to void the box (Codex #5)', async ({
  page,
}) => {
  // the box filled in right by hand, and the hints used up
  const s = startUseIt(S.NOTES, 0) as UseItNotes;
  const fits = candidates(s.multi.x.b);
  const notesBy = Object.fromEntries((s.multi.cells ?? []).map((i) => [i, new Set(values(fits[i] ?? 0))]));
  const kept = saveUseIt({ ...s, multi: { ...s.multi, notesBy, hint: hintRungs(s.multi).length } });
  await open(page, 'learn/notes/useit', 'light', (v) => {
    v.learn.sessions[applySessionKey(S.NOTES, s.p)] = kept;
  });
  await expect(page.locator('.ui-hint-words')).toHaveText('All the notes are right. Check them.');
  await expect(page.locator('.ui-hint .ui-btn')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Do it' })).toHaveCount(0);
});

test('Practice: with no hint before Do it, the line says Do it gives the answer (C6)', async ({ page }) => {
  await open(page, 'learn/notes/practice');
  await expect(page.getByText('Warm-up, 1 of 2')).toBeVisible();
  await expect(page.locator('.ui-hint .ui-btn')).toHaveText('Do it');
  await expect(page.locator('.ui-hint-words')).toHaveText('Stuck? Do it fills in the answer.');
  // a question with hints keeps the usual line
  await open(page, 'learn/scan/practice');
  await expect(page.locator('.ui-hint .ui-btn')).toHaveText('Hint');
  await expect(page.locator('.ui-hint-words')).toHaveText('Stuck? Try a hint.');
});

test('Use it: Start over is there after notes alone, and asks first (A15, B16)', async ({ page }) => {
  await open(page, 'learn/nakedsingle/useit');
  const restart = page.getByRole('button', { name: 'Start over' });
  await expect(restart).toBeDisabled();
  // erase one note: nothing placed, but Start over can bring it back (B16)
  const first = page.locator('.board [aria-label*="empty, notes"]').first();
  const i = (await first.getAttribute('data-i')) ?? '';
  const sq = page.locator(`.board [data-i="${i}"]`);
  const before = (await sq.getAttribute('aria-label')) ?? '';
  await sq.click();
  await page.getByRole('button', { name: /^Notes/ }).click();
  await page
    .locator('.number-pad-key')
    .nth(Number(/notes (\d)/.exec(before)?.[1]) - 1)
    .click();
  await expect(sq).not.toHaveAttribute('aria-label', before);
  await expect(restart).toBeEnabled();
  // it asks first (A15): Keep going changes nothing
  await restart.click();
  const dialog = page.getByRole('dialog', { name: 'Start this puzzle over?' });
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: 'Keep going' }).click();
  await expect(dialog).toHaveCount(0);
  await expect(sq).not.toHaveAttribute('aria-label', before);
  await restart.click();
  await page.getByRole('button', { name: 'Yes, start over' }).click();
  await expect(sq).toHaveAttribute('aria-label', before);
  await expect(restart).toBeDisabled();
});

test('Use it: four wrong digits and the solve does not count', async ({ page }) => {
  test.setTimeout(120_000);
  await open(page, 'learn/scan/useit');
  for (let r = 0; r < 8; r++) {
    if (/[4-9] mistakes\./.test(await page.locator('.use-meta').innerText())) break;
    await page.locator('.board [aria-label*="empty"]').first().click();
    for (let d = 1; d <= 9; d++) {
      const key = page.locator('.number-pad-key').nth(d - 1);
      if ((await key.getAttribute('aria-disabled')) === 'true') continue;
      await key.click();
    }
  }
  const coach = page.locator('.ui-coach .ui-btn');
  for (let k = 0; k < 400 && (await coach.count()); k++) await coach.click();
  await expect(page.getByRole('heading', { name: 'You finished it' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Start over' })).toBeVisible();
  expect((await readSave(page)).learn.lessons.scan?.applyDone ?? []).toEqual([]);
});

test('Mastered (D11): one way on, "Next skill: <name>", and Back to Today; no Next up card or extra links', async ({
  page,
}) => {
  await open(page, 'learn/scan/mastered', 'dark', (s) => {
    Object.assign(s.learn.lessons.scan ?? {}, { mastered: true, passed: true, applyDone: ['x'] });
  });
  const links = page.locator('.mst a');
  await expect(links).toHaveCount(3); // Close, Next skill, Back to Today
  await expect(page.getByRole('link', { name: 'Back to Today' })).toBeVisible();
  await page.getByRole('link', { name: 'Next skill: Full notes' }).click();
  await expect(page).toHaveURL(/#\/learn\/notes/);
});

// C13: Next skill went to the next skill in order even when it was already mastered (another Mastered screen)
test('Mastered: Next skill passes over skills already mastered', async ({ page }) => {
  await open(page, 'learn/nakedsubset/mastered', 'light', (s) => {
    for (const id of ['nakedsubset', 'hiddensubset'])
      Object.assign(s.learn.lessons[id] ?? {}, { mastered: true, passed: true, applyDone: ['x'] });
  });
  await page.getByRole('link', { name: 'Next skill: Pointing pairs' }).click();
  await expect(page).toHaveURL(/#\/learn\/pointing$/);
});

// R4-C9: with every skill mastered, a replayed Use it puzzle offered Next skill, which reopened the same skill
test('Use it: replaying a puzzle with every skill mastered offers Back to Learn, not Next skill', async ({ page }) => {
  const [key, kept] = solvedUseIt(0);
  await open(page, 'learn/hiddensingle/useit', 'light', (s) => {
    for (const L of Object.values(s.learn.lessons))
      Object.assign(L, { seen: true, learned: true, drilled: true, passed: true, applied: true, mastered: true });
    s.learn.sessions[key] = kept;
    Object.assign(s.learn.lessons.hiddensingle ?? {}, { applyDone: [key.split(':')[2]] });
    delete (s.learn.lessons.hiddensingle as { cheer?: unknown } | undefined)?.cheer;
  });
  await expect(page.getByRole('heading', { name: 'Solved!' })).toBeVisible();
  await expect(page.locator('.ui-finished').getByRole('button', { name: 'Next skill' })).toHaveCount(0);
  await page.locator('.ui-finished').getByRole('button', { name: 'Back to Learn' }).click();
  await expect(page).toHaveURL(/#\/learn$/);
});

test('Spot practice: Skip moves on to the next board', async ({ page }) => {
  await open(page, 'learn/xwing/spot');
  await expect(page.getByRole('heading', { name: 'Find the X-Wing' })).toBeVisible();
  await page.getByRole('button', { name: 'Skip', exact: true }).click();
  await expect.poll(async () => (await readSave(page)).learn.lessons.xwing?.spot?.n).toBe(1);
});

test('Spot practice: a board reopened after a reload has no clock, so it can’t set a best time (audit A8)', async ({
  page,
}) => {
  await open(page, 'learn/xwing/spot');
  const timer = page.getByRole('timer');
  await expect(timer).toHaveAttribute('aria-label', /^\d+ seconds?$/);
  await expect.poll(async () => (await readSave(page)).learn.lessons.xwing?.spot?.seen?.n).toBe(0);
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Find the X-Wing' })).toBeVisible();
  await page.waitForTimeout(1600);
  await expect(timer).toHaveAttribute('aria-label', 'No clock on this board');
});

test('Spot practice: a fast double tap on Skip moves on one board, not two (hunt B3)', async ({ page }) => {
  await open(page, 'learn/xwing/spot');
  await expect.poll(async () => (await readSave(page)).learn.lessons.xwing?.spot?.n).toBe(0);
  await page.getByRole('button', { name: 'Skip', exact: true }).dblclick();
  await expect.poll(async () => (await readSave(page)).learn.lessons.xwing?.spot?.n).toBe(1);
  // a tap after the guard moves on again
  await page.getByRole('button', { name: 'Skip', exact: true }).click();
  await expect.poll(async () => (await readSave(page)).learn.lessons.xwing?.spot?.n).toBe(2);
});

test('Spot practice: the timer counts up, nothing happens at any time, and the first board says why (T14)', async ({
  page,
}) => {
  await open(page, 'learn/xwing/spot', 'light', (s) => {
    Object.assign(s.learn.lessons.xwing ?? {}, {
      spot: { level: 1, best: 1, streak: 0, n: 0, prev: '', spent: -1, fast: 5 },
    });
  });
  const ring = page.getByRole('timer');
  await expect(ring).toHaveAttribute('aria-label', /^[01] seconds?$/);
  await expect(page.getByText('Your best: 5 seconds')).toBeVisible();
  await expect(page.getByText('Beat your time. Take as long as you need.')).toBeVisible();
  // the ring reads as a clock, and the tab names the step: no "Spot practice" line over the question (C35)
  await expect(page.locator('.spot-timer-n')).toHaveText(/^\ds$/);
  await expect(page.locator('.lesson-micro', { hasText: 'Spot practice' })).toHaveCount(0);
  await expect(ring).toHaveAttribute('aria-label', /^[3-9] seconds$/, { timeout: 8000 });
  await expect(page.getByRole('button', { name: 'Check', exact: true })).toBeEnabled();
  // only the first Spot board ever says it
  await page.getByRole('button', { name: 'Skip', exact: true }).click();
  await expect.poll(async () => (await readSave(page)).learn.how.spot).toBeGreaterThan(0);
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Find the X-Wing' })).toBeVisible();
  await expect(page.getByText('Beat your time. Take as long as you need.')).toHaveCount(0);
});

// C16 (Review 4, fresh eyes #55, #56): when a basic skill's Spot practice ends, its tab stayed out of the header
// (it vanished mid-visit) and the line read "They leave Keep sharp too."
test('Spot practice ending mid-visit keeps its tab, ticked, until the lesson closes (C16)', async ({ page }) => {
  await open(page, 'learn/nakedsingle/spot', 'light', (s) => {
    s.learn.lessons.nakedsingle = {
      ...(s.learn.lessons.nakedsingle ?? {}),
      learned: true,
      spot: { level: 1, best: 1, streak: 0, n: 0, prev: '', spent: -1, got: 1 },
    } as Save['learn']['lessons']['nakedsingle'];
  });
  // the board this save deals, worked out as the app works it out
  const dealt = startSpot(S.NAKED_SINGLE, spotSettingsOf(await readSave(page)), 0).run;
  if ('enough' in dealt) throw new Error('no board');
  const tabs = page.getByRole('navigation', { name: 'Lesson steps' });
  await expect(tabs.getByRole('link', { name: 'Spot' })).toBeVisible();
  await page
    .locator('.lesson-board-wrap .board-cell')
    .nth(dealt.task.x.move?.key[0] ?? -1)
    .click();
  await page.getByRole('button', { name: 'Check', exact: true }).click();
  await expect(
    page.getByText('You’ll use naked singles in every puzzle, so Spot practice for them ends here.'),
  ).toBeVisible();
  await expect(page.getByText('They leave Keep sharp too')).toHaveCount(0);
  await expect(tabs.getByRole('link', { name: 'Spot (done)' })).toBeVisible();
  // another step of the same visit: still there, ticked
  await tabs.getByRole('link', { name: 'Practice' }).click();
  await expect(page).toHaveURL(/#\/learn\/nakedsingle\/practice/);
  await expect(tabs.getByRole('link', { name: 'Spot (done)' })).toBeVisible();
  // a new visit: Spot practice has ended, so no tab
  await page.goto('about:blank');
  await page.goto('./#/learn/nakedsingle/practice');
  await expect(tabs.getByRole('link', { name: 'Practice' })).toBeVisible();
  await expect(tabs.getByRole('link', { name: /Spot/ })).toHaveCount(0);
});

// C33 (Review 4): a wrong "why" said its reason twice, on its row and in the sheet. C34: after a miss then a right
// answer, "Try another" didn't say what it does.
test('Practice why: a wrong pick says why once; after a miss, "One more like this" (C33, C34)', async ({ page }) => {
  await open(page, 'learn/scan/practice', 'light', (s) => {
    s.learn.lessons.scan = { ...(s.learn.lessons.scan ?? {}), warm: true } as never;
    s.learn.sessions['drill:scan:drill'] = roundOn(S.SCAN, 'explain');
  });
  const all = buildDrillTask(S.SCAN, 'explain', 'drill', 0, 0).opts?.all ?? [];
  const wrong = all.findIndex((o) => !o.right),
    right = all.findIndex((o) => o.right);
  const why = all[wrong]?.why ?? '';
  expect(why).not.toBe('');
  const choices = page.getByRole('radio');
  await choices.nth(wrong).click();
  await page.getByRole('button', { name: 'Check', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Not quite' })).toBeVisible();
  // once: in the sheet, not on the row as well
  await expect(page.getByText(why, { exact: true })).toHaveCount(1);
  await expect(page.locator('.q-choice-why')).toHaveCount(0);
  // the sheet gone, the row keeps the reason
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(page.locator('.q-choice-why')).toHaveText(why);
  await choices.nth(right).click();
  await page.getByRole('button', { name: 'Check', exact: true }).click();
  await expect(page.getByRole('heading', { name: /^Right!/ })).toBeVisible();
  await expect(page.getByRole('button', { name: 'One more like this' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Try another' })).toHaveCount(0);
  await page.getByRole('button', { name: 'One more like this' }).click();
  await expect(page.getByText(/^Practice, 1 of 6 · Another question$/)).toBeVisible();
});

// C17 (Codex R5 #2): at 320 a Scanning why option ran on behind the Check bar before any sheet opened. Every board:
// each option scrolls into full view, clear of the board above and the bar below, in at most two lines.
test('Practice why at 320: every Scanning option can be read whole, in two lines at most (C17)', async ({ page }) => {
  // 14 boards, three page loads each: CI's WebKit takes 1.4-1.9s a board, over the 20s default
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 320, height: 568 });
  for (let idx = 0; idx < pool(S.SCAN, 'drill').length; idx++) {
    await open(page, 'learn/scan/practice', 'light', (s) => {
      s.learn.lessons.scan = { ...(s.learn.lessons.scan ?? {}), warm: true } as never;
      s.learn.sessions['drill:scan:drill'] = roundOn(S.SCAN, 'explain', idx);
    });
    const choices = page.getByRole('radio');
    await expect(choices).toHaveCount(buildDrillTask(S.SCAN, 'explain', 'drill', idx, 0).opts?.all.length ?? 0);
    for (const c of await choices.all()) {
      await c.scrollIntoViewIfNeeded();
      const seen = await c.evaluate((e) => {
        const b = e.getBoundingClientRect(),
          x = b.left + b.width / 2;
        const r = document.createRange();
        r.selectNodeContents(e.querySelector('span') ?? e);
        const lines = new Set([...r.getClientRects()].filter((q) => q.width > 1).map((q) => Math.round(q.top))).size;
        return { whole: [b.top + 3, b.bottom - 3].every((y) => e.contains(document.elementFromPoint(x, y))), lines };
      });
      const what = `board ${String(idx)}: ${(await c.textContent()) ?? ''}`;
      expect(seen.whole, what).toBe(true);
      expect(seen.lines, what).toBeLessThanOrEqual(2);
    }
  }
});

// C40 (Review 4, fresh eyes #39): coming back to a round left while looking back at an answer opened on that answer
// ("Looking back"), not on the question still to answer.
test('Practice: a round left while looking back reopens on its question; Back still looks back (C40)', async ({
  page,
}) => {
  const base = startPractice(S.HIDDEN_SINGLE, 1000).round;
  const first = base.task;
  if (!first) throw new Error('no question dealt');
  const saved = savePractice({
    ...base,
    i: 1,
    hist: [{ ...first, state: 'right', tries: 0, hint: 0 }],
    task: buildDrillTask(S.HIDDEN_SINGLE, base.plan[1]?.[1] ?? 'explain', 'drill', 1, 1),
    view: 0,
  });
  await open(page, 'learn/hiddensingle/practice', 'light', (s) => {
    s.learn.lessons.hiddensingle = { ...(s.learn.lessons.hiddensingle ?? {}), warm: true } as never;
    s.learn.sessions['drill:hiddensingle:drill'] = saved;
  });
  await expect(page.getByText(/^Practice, 2 of 6$/)).toBeVisible();
  await expect(page.getByText(/Looking back/)).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Check', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Previous question' }).click();
  await expect(page.getByText(/^Practice, 1 of 6 · Looking back$/)).toBeVisible();
});

// C5 (Review 4): at 320 the hint card read "Look in… More" beside a bright Show me, its cost ("won't count") hidden
// behind More; the growing hint text once pushed keys off screen.
test('Use it at 320: Show me keeps "Won’t count" beside it; the keys don’t move up the ladder (C5)', async ({
  page,
}) => {
  for (const theme of ['light', 'dark'] as const) {
    await page.setViewportSize({ width: 320, height: 568 });
    // a fresh puzzle each time (the hint rung is saved with it)
    await open(page, 'learn/scan/useit', theme, (s) => {
      s.learn.sessions = {};
    });
    const coach = page.locator('.ui-coach .ui-btn');
    await expect(coach).toHaveText('Hint');
    const keyTop = async () => (await page.locator('.number-pad-key').first().boundingBox())?.y ?? -1;
    const metaTop = async () => (await page.locator('.use-meta').boundingBox())?.y ?? -1;
    const before = await keyTop(),
      metaBefore = await metaTop();
    await coach.click();
    await expect(coach).toHaveText('Where?');
    await coach.click();
    await expect(coach).toHaveText(/^Show me/);
    const note = page.locator('.ui-coach-note');
    await expect(note).toHaveText('Won’t count');
    await expect(coach).toHaveAccessibleName('Show me Won’t count');
    await expect(note).toBeInViewport({ ratio: 1 });
    // More opens only the hint's words: the cost isn't among them
    await expect(page.locator('.ui-coach-line')).not.toContainText('count');
    expect(Math.abs((await keyTop()) - before), 'keys keep still').toBeLessThanOrEqual(1);
    // and the card keeps its height: nothing above it slides under the header
    expect(Math.abs((await metaTop()) - metaBefore), 'mistakes line keeps still').toBeLessThanOrEqual(1);
    await expect(page.locator('.number-pad-key').last()).toBeInViewport({ ratio: 1 });
    if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-${theme}.png` });
  }
});

// C22 (Review 4, fresh eyes #50): the erase keys said "Erase from this square / 0 marked in total", but a tap picks a
// note (Check erases them).
test('Practice erase: the keys say "Pick notes to erase" and count what is picked (C22)', async ({ page }) => {
  await open(page, 'learn/elim/practice', 'light', (s) => {
    s.learn.lessons.elim = { ...(s.learn.lessons.elim ?? {}), warm: true } as never;
    s.learn.sessions['drill:elim:drill'] = roundOn(S.ELIM, 'cut');
  });
  const x = buildDrillTask(S.ELIM, 'cut', 'drill', 0, 0).x;
  const [cell] = x.move?.cut[0] ?? [-1];
  await page.locator('.lesson-board-wrap .board-cell').nth(cell).click();
  const label = page.locator('.q-erase .q-keys-label');
  await expect(label).toContainText('Pick notes to erase');
  await expect(label).toContainText('0 picked');
  await expect(page.getByText(/Erase from this square|marked in total/)).toHaveCount(0);
  await page.locator('.q-erase .number-pad-key:not([aria-disabled="true"])').first().click();
  await expect(label).toContainText('1 picked');
});

// C39 (Review 4, fresh eyes #27, #28, #43): the "In short" chip over "In short: …"; "crossed off" squares that are
// only tinted; Full notes' box step that changed nothing and didn't say so.
test('Watch words match the pictures (C39)', async ({ page }) => {
  await open(page, 'learn/scan/watch');
  const next = page.locator('[data-lesson-key="main"]');
  const words = page.locator('.teach-words');
  for (let k = 0; k < 3; k++) await next.click();
  await expect(words.locator('p')).toHaveText(
    'This 3 is one row down. It sees three more of the five squares, so none of those can be 3 either.',
  );
  await expect(page.locator('.board-cell.m-out')).toHaveCount(4);
  for (let k = 0; k < 7; k++) await next.click();
  await expect(words.locator('h2')).toHaveText('In short');
  await expect(words.locator('p')).toHaveText(
    'Look at one row, column or box. If every empty square but one sees a 3, the 3 goes in that square. This works for any number.',
  );
  await open(page, 'learn/notes/watch');
  for (let k = 0; k < 4; k++) await next.click();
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

test('Keep sharp: nothing to practice until two skills are finished', async ({ page }) => {
  await open(page, 'keep');
  await expect(page.getByRole('heading', { name: 'Nothing to practice yet' })).toBeVisible();
  await open(page, 'keep', 'light', master);
  await expect(page.getByRole('button', { name: 'Check', exact: true })).toBeVisible();
});

test('Keep sharp: with nothing due and today done it rests (All caught up); Keep sharp anyway once all is learned', async ({
  page,
}) => {
  await open(page, 'keep', 'light', (s) => {
    master(s);
    keptToday(s);
  });
  await expect(page.getByRole('heading', { name: 'All caught up' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Learn something new' })).toHaveAttribute('href', /#\/learn$/);
  await expect(page.getByRole('link', { name: 'Play a puzzle instead' })).toHaveAttribute('href', /#\/play$/);
  await open(page, 'keep', 'light', (s) => {
    for (const L of Object.values(s.learn.lessons))
      Object.assign(L, { mastered: true, passed: true, learned: true, drilled: true });
    keptToday(s);
  });
  await page.getByRole('button', { name: 'Keep sharp anyway' }).click();
  await expect(page.getByRole('button', { name: 'Check', exact: true })).toBeVisible();
});

test('Today and Learn (Bob, step 8): with every main-path skill learned and Corner and Center skipped, "All 20 mastered" and "20 of 20 mastered"', async ({
  page,
}) => {
  await open(page, 'today', 'light', (s) => {
    for (const [id, L] of Object.entries(s.learn.lessons))
      if (id !== 'corner' && id !== 'center')
        Object.assign(L, { mastered: true, passed: true, learned: true, drilled: true });
  });
  await expect(page.getByText('All 20 mastered', { exact: true })).toBeVisible();
  await page.goto('./#/learn');
  await expect(page.locator('.learn-count')).toHaveText('20 of 20 mastered');
});

// R4-C4: the current row's name opened the saved step (Use it, already done) while its button said Pass Practice
test('Learn: the current lesson’s name and its button both open the step that’s left', async ({ page }) => {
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
  const row = page.locator('.learn-lesson.is-now');
  await expect(row.getByRole('link', { name: 'Pass Practice: Scanning' })).toHaveAttribute(
    'href',
    '#/learn/scan/practice',
  );
  await expect(row.getByRole('link', { name: 'Scanning, up next' })).toHaveAttribute('href', '#/learn/scan/practice');
  await row.getByRole('link', { name: 'Scanning, up next' }).click();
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
  await expect(page.getByText('All 20 mastered', { exact: true })).toBeVisible();
  await page.evaluate(() => {
    window.scrollTo(0, document.documentElement.scrollHeight);
  });
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(50);
  await page.locator('.tabbar').getByRole('link', { name: 'Learn' }).click();
  await expect(page.locator('.learn-count')).toHaveText('20 of 20 mastered');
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
  await expect(page.getByText('Mistakes: 0 of 3')).toBeVisible();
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
  await expect(page.getByText(line)).toBeVisible();
  await expect(B.getByText('Mistakes: 0 of 3')).toBeVisible();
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
  await expect(page.getByText(line)).toBeHidden();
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

test('Mastered: the level shelf counts what you have mastered in this level, and Next skill is in place at once (audit C22, round 3 B)', async ({
  page,
}) => {
  await open(page, 'learn/scan/mastered', 'light', (s) => {
    for (const id of ['scan', 'corner'])
      Object.assign(s.learn.lessons[id] ?? {}, { mastered: true, passed: true, applyDone: ['x'] });
  });
  // Corner is a side branch: it is in no level, so the shelf counts Basics only
  await expect(page.locator('.mst-shelf-cap')).toHaveText('Basics · 1 of 5 mastered · Full notes is next');
  await expect(page.locator('.mst-shelf-row li.is-done')).toHaveCount(1);
  await expect(page.locator('.mst-shelf-row li.is-next')).toHaveCount(1);
  const first = page.getByRole('list', { name: 'Basics' }).getByRole('listitem').first();
  await expect(first.locator('.mst-name')).toHaveText('Scanning');
  await expect(first.locator('.sr-only')).toHaveText('Scanning, mastered');
  // with motion on, a fast tap doesn't land on a half-faded card
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.reload();
  const nextSkill = page.getByRole('link', { name: /^Next skill/ });
  await nextSkill.waitFor();
  await expect
    .poll(() => nextSkill.evaluate((e) => Number(getComputedStyle(e).opacity)), { timeout: 350, intervals: [25] })
    .toBeGreaterThan(0.99);
});

test('Watch: every walkthrough counts its steps with the same bar, short or long (audit C5, D32)', async ({ page }) => {
  for (const id of ['swordfish', 'xywing', 'together']) {
    await open(page, `learn/${id}/watch`, 'light', master);
    for (let k = 0; k < 4; k++) {
      const said = await page.locator('.watch-card .sr-only').first().textContent();
      const m = /Step (\d+) of (\d+)/.exec(said ?? '');
      expect(m, said ?? '').not.toBeNull();
      const pct = Math.round((Number(m?.[1]) / Number(m?.[2])) * 100);
      await expect(page.locator('.watch-progress i')).toHaveAttribute('style', new RegExp(`width: ${String(pct)}%`));
      await page.getByRole('button', { name: 'Next', exact: true }).click();
    }
  }
});

test.describe('Use it on a small phone (audit C2)', () => {
  test.use({ viewport: { width: 375, height: 667 } });
  for (const t of ['scan', 'nakedsingle'])
    test(`${t}: board, coach, tools and pad all fit without scrolling, and a hint doesn't resize the board`, async ({
      page,
    }) => {
      await open(page, `learn/${t}/useit`);
      const board = page.getByRole('grid', { name: 'Puzzle' });
      await expect(board).toBeVisible();
      const fit = () =>
        page.evaluate(() => {
          const keys = [...document.querySelectorAll('.use-side button')].map((b) => b.getBoundingClientRect().bottom);
          return {
            scrolls: document.documentElement.scrollHeight > innerHeight + 1,
            lowest: Math.max(...keys),
            vh: innerHeight,
            board: Math.round(document.querySelector('.use-wide .board')?.getBoundingClientRect().width ?? 0),
          };
        });
      const before = await fit();
      expect(before.scrolls).toBe(false);
      expect(before.lowest).toBeLessThanOrEqual(before.vh);
      expect(before.board).toBeGreaterThanOrEqual(256);
      await page.locator('.use-side .ui-coach .ui-btn').click();
      expect((await fit()).board).toBe(before.board);
    });
});

test('Today: no locked rows in the daily list, and the count and title match what is there (audit C14)', async ({
  page,
}) => {
  // a first lesson under way, no skill finished: Keep sharp and Spot practice aren't open yet
  await open(page, 'today', 'dark', (s) => {
    Object.assign(s.learn.lessons.scan ?? {}, { learned: true, step: 1 });
  });
  const list = page.getByRole('list', { name: 'Today’s list' });
  await expect(list).toBeVisible();
  await expect(list.getByText(/Opens after|Finish a skill first/)).toHaveCount(0);
  const n = await list.getByRole('listitem').count();
  await expect(page.locator('#today-three-title')).toHaveText('Today’s list');
  await expect(page.locator('.today-three .today-sec-count')).toHaveText(new RegExp(`of ${String(n)} done$`));
});

test.describe('Round end (step 7 design): one tile per question, the card, the buttons at the bottom', () => {
  const seed = (kinds: Kind[], lesson: Record<string, unknown>) => (s: Save) => {
    master(s);
    s.learn.lessons.hiddensingle = { ...(s.learn.lessons.hiddensingle ?? {}), ...lesson } as never;
    s.learn.sessions['drill:hiddensingle:drill'] = finishedRound(kinds);
  };
  const sizes = [
    [402, 874],
    [375, 667],
  ] as const;

  test('not clean: Round done, one score line, 1 more to pass; one main button; fits with no scroll (T12)', async ({
    page,
  }) => {
    for (const theme of ['light', 'dark'] as const) {
      for (const [w, h] of sizes) {
        await page.setViewportSize({ width: w, height: h });
        await open(page, 'learn/hiddensingle/practice', theme, (s) => {
          seed(['first', 'later', 'first', 'hint', 'first', 'first'], { warm: true, mastered: false, passed: false })(
            s,
          );
        });
        await expect(page.getByRole('heading', { level: 1, name: 'Round done' })).toBeVisible();
        await expect(page.locator('.re-tally')).toHaveText('4 right first time. Pass is 5 of 6.');
        await expect(page.locator('.re-tile')).toHaveCount(6);
        await expect(page.getByText('1 more right first time to pass.', { exact: true })).toBeVisible();
        await expect(page.locator('.re')).not.toContainText('of 5');
        await expect(page.locator('.re-act .ui-btn')).toHaveCount(1);
        const sh = await page.evaluate(() => document.documentElement.scrollHeight);
        expect(sh, `no scroll at ${String(w)}x${String(h)} ${theme}`).toBeLessThanOrEqual(h);
        const look = await page.getByRole('button', { name: 'See your answers' }).boundingBox();
        expect(look && look.y + look.height <= h, 'See your answers in view').toBe(true);
        expect(await lowContrast(page), `contrast ${theme}`).toEqual([]);
      }
    }
  });

  test('See your answers opens each answer from the top: the question reads whole under the header, its board in view (Codex C23)', async ({
    page,
  }) => {
    test.skip((page.viewportSize()?.width ?? 0) > 899, 'phones');
    for (const [w, h] of [
      [320, 568],
      [375, 667],
    ] as const) {
      await page.setViewportSize({ width: w, height: h });
      // every answer shown ("Here it is"): the longest sheets
      await open(page, 'learn/scan/practice', 'light', (s) => {
        s.learn.lessons.scan = { ...(s.learn.lessons.scan ?? {}), warm: true } as never;
        s.learn.sessions['drill:scan:drill'] = shownRound(S.SCAN);
      });
      await page.getByRole('button', { name: 'See your answers' }).click();
      for (let k = 0; k < 6; k++) {
        await expect(page.locator('.q-title')).toBeVisible();
        const head = await page.locator('.lesson-head').evaluate((e) => e.getBoundingClientRect().bottom);
        const title = await page.locator('.q-title').evaluate((e) => e.getBoundingClientRect().top);
        expect(title, `question ${String(k + 1)} at ${String(w)}`).toBeGreaterThanOrEqual(head - 1);
        const board = await page.locator('.lesson-board-wrap').evaluate((e) => e.getBoundingClientRect().top);
        expect(board).toBeLessThan(h);
        const next = page.getByRole('button', { name: 'Next', exact: true });
        if (!(await next.count())) break;
        await next.click();
      }
    }
  });

  test('passed, not mastered: Round passed! (not Clean, T12), the Up next card for Use it is the way on; the tiles are colored digit squares with a key for the colors shown (the Alive mock); a tile opens its answer', async ({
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
    await expect(page.getByRole('heading', { level: 1, name: 'Round passed!' })).toBeVisible();
    await expect(page.locator('.re-tally')).toHaveText('5 right first time. Pass is 5 of 6.');
    // rounds 3-5 (owner's picks): Today's Up next card, its button the one way to Use it; Another round under it
    const card = page.locator('.re-next .ui-hero');
    await expect(card).toContainText(/Use it puzzles?/);
    await expect(card).toContainText('Next: Use it');
    await expect(page.getByRole('img', { name: /^1 of \d done$/ })).toBeVisible();
    await expect(page.locator('.re-act .ui-btn')).toHaveText(['Another round']);
    // each tile shows its question's digit on a square colored for how it went; the key names only the colors shown
    await expect(page.locator('.re-key span')).toHaveText(['right first time', 'on a later try']);
    const tiles = page.locator('.re-tile');
    for (const d of await tiles.allInnerTexts()) expect(d).toMatch(/^[1-9]$/);
    const bg = (i: number) => tiles.nth(i).evaluate((e) => getComputedStyle(e).backgroundColor);
    expect(await bg(0)).not.toBe(await bg(2));
    // D17: not color alone; each tile and each key swatch has its shape (a filled square, a turn-back arrow), clear of the
    // number and inside the tile
    const shape = (l: typeof tiles) => l.evaluate((e) => e.querySelector('svg')?.innerHTML ?? '');
    const keys = page.locator('.re-key-shape');
    await expect(keys).toHaveCount(2);
    expect(await shape(keys.nth(0))).not.toBe(await shape(keys.nth(1)));
    expect(await shape(tiles.nth(0).locator('.re-tile-shape'))).toBe(await shape(keys.nth(0)));
    expect(await shape(tiles.nth(2).locator('.re-tile-shape'))).toBe(await shape(keys.nth(1)));
    const fit = await tiles.nth(2).evaluate((e) => {
      const t = e.getBoundingClientRect();
      const s = e.querySelector('.re-tile-shape')?.getBoundingClientRect();
      const d = e.querySelector('.re-tile-d')?.getBoundingClientRect();
      if (!s || !d) return null;
      return {
        size: s.width,
        inside: s.left >= t.left && s.right <= t.right + 0.5 && s.top >= t.top && s.bottom <= t.bottom + 0.5,
        clear: s.left >= d.right - 1 || s.bottom <= d.top + 1,
      };
    });
    expect(fit?.inside, 'the shape inside its tile').toBe(true);
    expect(fit?.clear, 'the shape clear of the number').toBe(true);
    expect(fit?.size).toBeGreaterThanOrEqual(14);
    await page.getByRole('button', { name: 'Question 3, right on a later try. See your answer.' }).click();
    await expect(page.getByText(/Looking back/)).toBeVisible();
  });

  test('clean, not mastered: the Up next card takes you to Use it', async ({ page }) => {
    await open(page, 'learn/hiddensingle/practice', 'light', (s) => {
      seed(['first', 'first', 'first', 'first', 'first', 'first'], {
        warm: true,
        mastered: false,
        passed: true,
        applied: false,
        applyDone: [],
      })(s);
    });
    await page.locator('.re-next .ui-hero').click();
    await expect(page).toHaveURL(/#\/learn\/hiddensingle\/useit/);
  });
});

test('Round end on a laptop (re-check N1): a centered column, Another round in view within 1s of the last answer', async ({
  page,
}) => {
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
    await page.getByRole('button', { name: 'See results' }).click();
    const t0 = Date.now();
    const again = page.getByRole('button', { name: 'Another round' });
    await expect(async () => {
      const box = await again.boundingBox();
      expect(box && box.y + box.height <= 800, 'Another round in view').toBe(true);
      const op = await page.evaluate(() => {
        let el: Element | null = document.querySelector('.re-act .ui-btn');
        let o = 1;
        for (; el; el = el.parentElement) o *= Number(getComputedStyle(el).opacity);
        return o;
      });
      expect(op).toBeGreaterThan(0.95);
    }).toPass({ timeout: 3000, intervals: [50] });
    expect(Date.now() - t0, `Another round shown within 1s (${theme})`).toBeLessThanOrEqual(1000);
    // a column like the other full-screen flows, centered
    const re = await page.locator('.re').boundingBox();
    expect(re && re.width <= 560, `column width ${String(re?.width)}`).toBe(true);
    const tile = await page.locator('.re-tile').first().boundingBox();
    expect(tile && tile.width <= 100, `tile ${String(tile?.width)}`).toBe(true);
    expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBeLessThanOrEqual(800);
  }
});

test('Mastered on the phone (M1, re-check N2, D11): Next skill and Back to Today show without scrolling, with room to spare', async ({
  page,
}) => {
  for (const theme of ['light', 'dark'] as const) {
    for (const [w, h] of [
      [402, 874],
      [375, 667],
    ] as const) {
      await page.setViewportSize({ width: w, height: h });
      await open(page, 'learn/hiddensingle/mastered', theme, (s) => {
        master(s);
        Object.assign(s.learn.lessons.hiddensingle ?? {}, { applied: true, applyDone: ['x'] });
      });
      await expect(page.getByRole('link', { name: 'Back to Today' })).toBeVisible();
      const targets = [
        page.getByRole('link', { name: /^Next skill: / }),
        page.getByRole('link', { name: 'Back to Today' }),
      ];
      for (const l of targets) {
        const b = await l.boundingBox();
        expect(b && b.y + b.height <= h, `${await l.innerText()} in view at ${String(w)} ${theme}`).toBe(true);
        expect(b && b.height >= 44, 'a 44px target').toBe(true);
      }
      // headroom for fonts that set taller (Linux CI): the column has 40px it can give before anything is cut
      // (the buttons sit at the bottom on an auto margin, and the level shelf floats in the middle on two: those margins
      // are the room left)
      const spare = await page.evaluate(() => {
        const m = (sel: string, side: 'marginTop' | 'marginBottom') => {
          const e = document.querySelector(sel);
          return e ? parseFloat(getComputedStyle(e)[side]) : 0;
        };
        return m('.mst-act', 'marginTop') + m('.mst-shelf', 'marginTop') + m('.mst-shelf', 'marginBottom');
      });
      expect(spare, `spare room at ${String(w)} ${theme}`).toBeGreaterThanOrEqual(40);
      expect(await page.locator('.mst').evaluate((e) => e.scrollHeight - e.clientHeight)).toBeLessThanOrEqual(0);
    }
  }
});

test('Use it tools (design review M3): Undo and Redo as in Play; a wrong digit stays counted after Undo', async ({
  page,
}) => {
  await open(page, 'learn/nakedsingle/useit');
  const undo = page.getByRole('button', { name: 'Undo' });
  const redo = page.getByRole('button', { name: 'Redo' });
  await expect(undo).toBeDisabled();
  await expect(redo).toBeDisabled();
  // a right digit, from the coach's Do it
  const coach = page.locator('.ui-coach .ui-btn');
  for (let i = 0; i < 4 && (await page.locator('.board-cell.is-user').count()) === 0; i++) await coach.click();
  await expect(page.locator('.board-cell.is-user')).toHaveCount(1);
  await expect(undo).toBeEnabled();
  await undo.click();
  await expect(page.locator('.board-cell.is-user')).toHaveCount(0);
  await redo.click();
  await expect(page.locator('.board-cell.is-user')).toHaveCount(1);
  // a wrong digit: undo doesn't take the count back (a right one by chance is undone and the next digit tried)
  await page.locator('.board [aria-label*="empty"]').first().click();
  for (let d = 1; d <= 9; d++) {
    const key = page.locator('.number-pad-key').nth(d - 1);
    if ((await key.getAttribute('aria-disabled')) === 'true') continue;
    const placed = await page.locator('.board-cell.is-user').count();
    await key.click();
    if (/Mistakes: [1-9]/.test(await page.locator('.use-meta').innerText())) break;
    if ((await page.locator('.board-cell.is-user').count()) > placed) {
      await undo.click();
      await page.locator('.board [aria-label*="empty"]').first().click();
    }
  }
  await expect(page.locator('.use-meta').getByText('Mistakes: 1 of 3')).toBeVisible();
  await undo.click();
  await expect(page.locator('.use-meta').getByText('Mistakes: 1 of 3')).toBeVisible();
});

test('Use it after Show me (design review M2): the coach keeps to three lines with More, so the keys stay on screen', async ({
  page,
}) => {
  for (const [w, h] of [
    [402, 874],
    [375, 667],
  ] as const) {
    await page.setViewportSize({ width: w, height: h });
    await open(page, 'learn/hiddensingle/useit');
    const coach = page.locator('.ui-coach > .ui-btn');
    for (let i = 0; i < 3; i++) await coach.click();
    await page.evaluate(() => {
      window.scrollTo(0, 0);
    });
    const last = await page.locator('.number-pad-key').last().boundingBox();
    expect(last && last.y + last.height <= h, `keys on screen at ${String(w)}`).toBe(true);
    const more = page.getByRole('button', { name: 'More', exact: true });
    if (await more.count()) {
      await more.click();
      await expect(page.getByRole('button', { name: 'Less', exact: true })).toHaveAttribute('aria-expanded', 'true');
    }
  }
});

test('Use it Erase key (design review M3): it rubs out the notes in the selected square, and Undo brings them back', async ({
  page,
}) => {
  await open(page, 'learn/hiddensingle/useit');
  const erase = page.getByRole('button', { name: 'Erase', exact: true });
  await expect(erase).toBeDisabled();
  const idx = await page
    .locator('.board-cell')
    .evaluateAll((els) => els.findIndex((e) => [...e.querySelectorAll('.board-notes i')].some((i) => i.textContent)));
  const cell = page.locator('.board-cell').nth(idx);
  const notes = () => cell.locator('.board-notes i:not(:empty)');
  const before = await notes().count();
  expect(before).toBeGreaterThan(0);
  await cell.click();
  await erase.click();
  await expect(notes()).toHaveCount(0);
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(notes()).toHaveCount(before);
});

test('Watch, last step (design review M4, M5): a long walkthrough shows a one-line progress bar, and a found answer is green', async ({
  page,
}) => {
  for (const theme of ['light', 'dark'] as const) {
    await open(page, 'learn/swordfish/watch', theme);
    await expect(page.locator('.watch-card .sr-only').first()).toContainText('Step 1 of');
    for (let i = 0; i < 20; i++) {
      const next = page.getByRole('button', { name: 'Next', exact: true });
      if (!(await next.count())) break;
      await next.click();
      await expect(page.locator('.watch-card .sr-only').first()).toContainText(`Step ${String(i + 2)} of`);
    }
    await expect(page.getByRole('button', { name: 'Practice', exact: true })).toBeVisible();
    const bar = page.locator('.watch-progress');
    await expect(bar).toBeVisible();
    const box = await bar.boundingBox();
    expect(box && box.height <= 10).toBe(true);
    await expect(page.locator('.watch-progress i')).toHaveAttribute('style', /100%/);
    // the lessons that find a number are in the new player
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

test('Watch on a small phone (design review M4): the last step fits 375x667 without scrolling', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 667 });
  await open(page, 'learn/swordfish/watch');
  await expect(page.locator('.watch-card .sr-only').first()).toContainText('Step 1 of');
  for (let i = 0; i < 20; i++) {
    const next = page.getByRole('button', { name: 'Next', exact: true });
    if (!(await next.count())) break;
    await next.click();
    await expect(page.locator('.watch-card .sr-only').first()).toContainText(`Step ${String(i + 2)} of`);
  }
  await expect(page.getByRole('button', { name: 'Practice', exact: true })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBeLessThanOrEqual(667);
});

test.describe('Use it, a finished puzzle (design review M8, M9)', () => {
  for (const [w, h] of [
    [402, 874],
    [375, 667],
  ] as const)
    for (const theme of ['light', 'dark'] as const)
      test(`${String(w)}x${String(h)} ${theme}: the counts under the title, it all fits, and Spot practice is an ink link at 16px`, async ({
        page,
      }) => {
        await page.setViewportSize({ width: w, height: h });
        const [key, kept] = solvedUseIt(0);
        await open(page, 'learn/hiddensingle/useit', theme, (s) => {
          s.learn.sessions[key] = kept;
          Object.assign(s.learn.lessons.hiddensingle ?? {}, {
            passed: true,
            applied: true,
            applyDone: [key.split(':')[2]],
          });
        });
        await expect(page.getByRole('heading', { name: 'Solved!' })).toBeVisible();
        // the Alive direction: the counts (mistakes, hints, puzzles solved) as words on the page; no corner 7 and 2
        for (const st of await page.locator('.ui-finished .ui-finished-st').all()) await expect(st).toBeHidden();
        await expect(page.locator('.ui-finished .use-fig b')).toHaveCount(3);
        const next = await page.locator('.ui-finished .ui-btn', { hasText: 'Next puzzle' }).boundingBox();
        expect(next && next.y + next.height <= h, 'Next puzzle on screen').toBe(true);
        expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBeLessThanOrEqual(h);
        const spot = page.getByRole('link', { name: 'Spot practice' });
        await expect(spot).toHaveCSS('font-size', '16px');
        const ink = await page.evaluate(() => {
          const probe = document.createElement('i');
          probe.style.color = 'var(--ink)'; // on the page, not a card: the theme's ink; violet only means "look here"
          document.body.append(probe);
          return getComputedStyle(probe).color;
        });
        await expect(spot).toHaveCSS('color', ink);
      });
});

/** Whether `words` in the coach's line are drawn inside its visible box (C11): a clamped line keeps its whole text in
    the DOM, so the text alone can't say the player sees it. */
const coachShows = (page: Page, words: string) =>
  page.locator('.ui-coach-line').evaluate((e, want) => {
    const box = e.getBoundingClientRect();
    const walk = document.createTreeWalker(e, NodeFilter.SHOW_TEXT);
    for (let n = walk.nextNode(); n; n = walk.nextNode()) {
      const at = (n.textContent ?? '').indexOf(want);
      if (at < 0) continue;
      const r = document.createRange();
      r.setStart(n, at);
      r.setEnd(n, at + want.length);
      const rects = [...r.getClientRects()].filter((x) => x.width > 1);
      // nothing under More either: it stands after the line, never over it
      const more = e.parentElement?.querySelector('.ui-coach-more')?.getBoundingClientRect();
      return (
        rects.length > 0 &&
        rects.every(
          (x) =>
            x.top >= box.top - 1 &&
            x.bottom <= box.bottom + 1 &&
            x.left >= box.left - 1 &&
            x.right <= box.right + 1 &&
            !(more && x.right > more.left && x.left < more.right && x.bottom > more.top && x.top < more.bottom),
        )
      );
    }
    return false;
  }, words);

test('Use it past the limit (M12, re-check N4): a "4 mistakes" chip on one line; the puzzle line stays on one line', async ({
  page,
}) => {
  const [key, kept] = solvedUseIt(4, false);
  for (const [w, h] of [
    [402, 874],
    [375, 667],
    [320, 568],
  ] as const) {
    for (const theme of ['light', 'dark'] as const) {
      await page.setViewportSize({ width: w, height: h });
      await open(page, 'learn/hiddensingle/useit', theme, (s) => {
        s.learn.sessions[key] = kept;
      });
      const chip = page.locator('.use-meta .use-over');
      await expect(chip).toHaveText('4 mistakes. This one won’t count.');
      await expect(page.locator('.use-meta')).not.toContainText('4 of 3');
      // on screen too, not only for screen readers (C11), and first, so a short phone's one line shows it before More
      // (Codex R5 #1: at 320 and 375 "count" was cut off below the line)
      await expect(page.locator('.ui-coach-line')).toHaveText(
        'Won’t count: more than 3 mistakes. You can still finish it.',
      );
      expect(await coachShows(page, 'Won’t count'), `"Won’t count" on screen at ${String(w)} ${theme}`).toBe(true);
      const one = async (sel: string) =>
        page.locator(sel).evaluate((e) => {
          const r = document.createRange();
          r.selectNodeContents(e);
          // the 1px screen-reader-only part (". This one won’t count.") is no line of its own: WebKit rounds its top
          // a pixel off the visible text's
          const lines = new Set([...r.getClientRects()].filter((x) => x.width > 1).map((x) => Math.round(x.top)));
          return lines.size;
        });
      expect(await one('.use-meta .use-over'), `chip on one line at ${String(w)}`).toBe(1);
      expect(await one('.use-nav .lesson-micro'), `the puzzle line on one line at ${String(w)}`).toBe(1);
      expect(await lowContrast(page), `contrast ${theme}`).toEqual([]);
    }
  }
});

test('Use it, the 4th mistake (C11, Codex R5 #1): "Won’t count" is on screen at once, before More, at 320, 375 and 402', async ({
  page,
}) => {
  const [key, kept] = solvedUseIt(3, false);
  const { cell, digits } = nextWrongUseIt(3);
  for (const [w, h] of [
    [402, 874],
    [375, 667],
    [320, 568],
  ] as const) {
    for (const theme of ['light', 'dark'] as const) {
      await page.setViewportSize({ width: w, height: h });
      await open(page, 'learn/hiddensingle/useit', theme, (s) => {
        s.learn.sessions[key] = kept;
      });
      await expect(page.locator('.use-meta')).toContainText('Mistakes: 3 of 3');
      await page.locator(`.board [data-i="${String(cell)}"]`).click();
      for (const d of digits) {
        const k = page.locator('.number-pad-key').nth(d - 1);
        if ((await k.getAttribute('aria-disabled')) === 'true') continue;
        await k.click();
        break;
      }
      await expect(page.locator('.use-meta .use-over')).toHaveText('4 mistakes. This one won’t count.');
      await expect(page.locator('.ui-coach-line')).toContainText(/^Won’t count: that’s 4 mistakes\. \S/);
      expect(await coachShows(page, 'Won’t count'), `"Won’t count" on screen at ${String(w)} ${theme}`).toBe(true);
    }
  }
});

test('Lesson stage chips (design review M10): each one takes a tap across a 44px-tall area', async ({ page }) => {
  await open(page, 'learn/swordfish/watch');
  await expect(page.locator('.lesson-stage')).toHaveCount(4);
  // every step, Watch under Close too: a real 44px row of its own, inside the header (Codex R3 #1)
  const hits = await page.locator('.lesson-stage').evaluateAll((els) =>
    els.map((e) => {
      const r = e.getBoundingClientRect();
      const x = r.left + r.width / 2,
        mid = r.top + r.height / 2;
      return [mid - 21, mid + 21].every((y) => e.contains(document.elementFromPoint(x, y)));
    }),
  );
  expect(hits).toEqual([true, true, true, true]);
});

test('Watch caption (design review P5): the caption starts right under the step chip, with no empty band above', async ({
  page,
}) => {
  await open(page, 'learn/swordfish/watch');
  const top = await page.locator('.watch-card-top').boundingBox();
  const text = await page.locator('.watch-text').boundingBox();
  expect(top && text && text.y - (top.y + top.height)).toBeLessThan(16);
});

test('Basics check (audit E8, D9, C3): open from day one as a way to skip ahead (a miss changes nothing); after Basics it keeps its best', async ({
  page,
}) => {
  await open(page, 'learn');
  const row = page.locator('.learn-cp').first();
  await expect(row).toContainText('4 questions. Pass to open Intermediate');
  // Intermediate's check waits for its level: its address goes back to the path
  await page.goto('./#/learn/checkpoint/intermediate');
  await expect(page).toHaveURL(/#\/learn$/);
  await page.locator('.learn-cp a').first().click();
  await expect(page).toHaveURL(/#\/learn\/checkpoint\/basics$/);
  await expect(page.getByText('Get 3 right and Intermediate opens.')).toBeVisible();
  for (let i = 0; i < 4; i++) {
    const on = page.getByRole('button', { name: /^(Next|See results)$/ });
    for (let k = 0; k < 5 && !(await on.count()); k++) await page.locator('.ui-hint button').first().click();
    await on.click();
  }
  await expect(page.locator('.re-card')).toContainText(
    'Basics check done. 3 right opens Intermediate. Try it again any time.',
  );
  await page.getByRole('link', { name: 'Back to your path' }).click();
  // nothing opened
  await expect(page.locator('.learn-lesson.is-now')).toContainText('Scanning');
  await page.getByRole('button', { name: /^Intermediate/ }).click();
  await expect(page.locator('#learn-lvl-1').getByRole('link')).toHaveCount(0);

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
  // Basics' checkpoint is open
  // each check sits right under its own level, named for it (D9)
  await expect(page.locator('.learn-lvl-wrap').first().locator('.learn-lvl')).toContainText('Basics');
  await expect(page.locator('.learn-lvl-wrap').first().locator('.learn-cp')).toContainText('Basics check');
  await expect(page.locator('.learn-cp').nth(1)).toContainText('Intermediate check');
  // Intermediate is open, so its check is too: a way to skip ahead (C3)
  await expect(page.locator('.learn-cp').nth(1)).toContainText('5 questions. Pass to open Advanced');
  await page.locator('.learn-cp a').first().click();
  await expect(page).toHaveURL(/#\/learn\/checkpoint\/basics$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Basics check' })).toBeVisible();
  await expect(page.getByText('Question 1 of 4')).toBeVisible();
  for (let i = 0; i < 4; i++) {
    const on = page.getByRole('button', { name: /^(Next|See results)$/ });
    for (let k = 0; k < 5 && !(await on.count()); k++) await page.locator('.ui-hint button').first().click();
    await on.click();
  }
  await expect(page.getByRole('heading', { name: 'Checkpoint done' })).toBeVisible();
  await expect(page.locator('.re-tally')).toHaveText('0 of 4 right first time.');
  await page.getByRole('link', { name: 'Back to your path' }).click();
  await expect(page.locator('.learn-cp').first()).toContainText('Best: 0 of 4 right first time');
  await expect.poll(async () => (await readSave(page)).learn.sessions['checkpoint:basics']).toEqual({ best: 0, of: 4 });
});

test('C3: a passed Basics check opens Intermediate: Naked pairs is the current lesson and Next up, Basics stays open, nothing is mastered', async ({
  page,
}) => {
  await open(page, 'learn', 'light', (s) => {
    s.app.intro = 'skipped';
    s.learn.sessions['checkpoint:basics'] = { best: 3, of: 4 };
  });
  await expect(page.locator('.learn-lesson.is-now')).toContainText('Naked pairs');
  await expect(page.getByText('0 of 20 mastered')).toBeVisible();
  // the skipped Basics lessons are still links
  await page.getByRole('button', { name: /^Basics/ }).click();
  await expect(page.locator('#learn-lvl-0').getByRole('link')).not.toHaveCount(0);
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
    const q = shownTask(ps.round);
    if (!q) throw new Error('round ended early');
    await expect(page.getByText(`Question ${String(i + 1)} of ${String(c.plan.length)}`)).toBeVisible();
    const put = q.x.move?.put;
    const pick = q.opts?.all.findIndex((o) => o.right) ?? -1;
    if (got < right && q.kind === 'place' && put) {
      await page.locator(`.lesson-board-wrap .board-cell[data-i="${String(put[0])}"]`).click();
      await page
        .locator('.q-keys .number-pad-key')
        .nth(put[1] - 1)
        .click();
      await page.getByRole('button', { name: 'Check', exact: true }).click();
      got++;
    } else if (got < right && (q.kind === 'explain' || q.kind === 'order') && pick >= 0) {
      await page.locator('.q-choice').nth(pick).click();
      await page.getByRole('button', { name: 'Check', exact: true }).click();
      got++;
    }
    const on = page.getByRole('button', { name: /^(Next|See results)$/ });
    for (let k = 0; k < 6 && !(await on.count()); k++) await page.locator('.ui-hint button').first().click();
    await on.click();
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
  await page.getByRole('button', { name: 'Start with Basics' }).click();
  await expect(page).toHaveURL(/#\/learn\/scan$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Scanning' })).toBeVisible();
  await expect.poll(async () => (await readSave(page)).learn.last?.up).toBe('scan');
  await page.goto('./#/learn');
  await expect(page.locator('.learn-lesson.is-now')).toContainText('Scanning');
  await page.locator('.learn-cp a').first().click();
  await expect(page).toHaveURL(/#\/learn\/checkpoint\/basics$/);
  await playCheck(page, 'basics', at, 3);
  await expect(page.locator('.re-card')).toContainText('Intermediate is open. You start with Naked pairs');
  await page.getByRole('link', { name: 'See your path' }).click();
  await expect(page.locator('.learn-lesson.is-now')).toContainText('Naked pairs');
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
  await expect(page.locator('.learn-lesson.is-now')).toContainText('Hidden pairs');
});

// Codex R4 #2: every way to a check that opens a level. Start where? offers Basics', Intermediate's and Advanced's
// checks; Expert's address with /start was taken too, and its result started a new player on Final step.
test('R4-C2: only the checks Start where? offers skip ahead; Expert’s check opens with Expert, as an ordinary check', async ({
  page,
}) => {
  await open(page, 'learn', 'light', (s) => {
    s.app.intro = 'skipped';
  });
  for (const [id, n, to] of [
    ['basics', 3, 'Intermediate'],
    ['intermediate', 4, 'Advanced'],
    ['advanced', 4, 'Expert'],
  ] as const) {
    await page.goto(`./#/learn/checkpoint/${id}/start`);
    await expect(page.getByText('Question 1 of')).toBeVisible();
    await expect(page.getByText(`Get ${String(n)} right and ${to} opens.`)).toBeVisible();
  }
  await page.goto('./#/learn/checkpoint/expert/start');
  await expect(page).toHaveURL(/#\/learn$/);
  await expect(page.locator('.learn-lesson.is-now')).toContainText('Scanning');
  // without /start too, Expert's check waits for Expert
  await page.goto('./#/learn/checkpoint/expert');
  await expect(page).toHaveURL(/#\/learn$/);
  expect(Object.keys((await readSave(page)).learn.sessions).filter((k) => k.startsWith('checkpoint:'))).toEqual([]);

  // Expert open (the Advanced check passed): its check is there from Learn and from the old address, not as a skip
  await open(page, 'learn/checkpoint/expert/start', 'light', (s) => {
    s.app.intro = 'skipped';
    s.learn.sessions['checkpoint:advanced'] = { best: 5, of: 5 };
  });
  await expect(page.getByText('Question 1 of 5')).toBeVisible();
  for (let i = 0; i < 5; i++) {
    const on = page.getByRole('button', { name: /^(Next|See results)$/ });
    for (let k = 0; k < 6 && !(await on.count()); k++) await page.locator('.ui-hint button').first().click();
    await on.click();
  }
  // a miss from Learn changes nothing: Expert is where the player is
  await expect(page.getByRole('link', { name: 'Back to your path' })).toBeVisible();
  await page.getByRole('link', { name: 'Back to your path' }).click();
  await expect(page.locator('.learn-lesson.is-now')).toContainText('Simple Coloring');
});

test('C12: a link straight to a locked skill shows it, but Next up stays where the player is', async ({ page }) => {
  await open(page, 'learn/xwing', 'light', (s) => {
    s.app.intro = 'skipped';
  });
  await expect(page.getByRole('heading', { level: 1, name: 'X-Wing' })).toBeVisible();
  await page.goto('./#/today');
  await expect(page.locator('.today-next').getByRole('heading', { level: 2, name: 'Scanning' })).toBeVisible();
  await page.goto('./#/learn');
  await expect(page.locator('.learn-lesson.is-now')).toContainText('Scanning');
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
  const rows = page.locator('.learn-cp');
  await expect(rows.nth(1)).toContainText('5 questions. Pass to open Advanced');
  await expect(rows.nth(2)).toContainText('Advanced check');
  await expect(rows.nth(2)).toContainText('Opens with Advanced');
  await expect(rows.nth(3)).toContainText('Opens with Expert');
  await rows.first().getByRole('link').click();
  await expect(page).toHaveURL(/#\/learn\/checkpoint\/basics$/);
  await expect(page.getByText('Just practice: it won’t change your progress.')).toBeVisible();
  await expect(page.getByText(/opens\./)).toHaveCount(0);
  for (let i = 0; i < 4; i++) {
    const on = page.getByRole('button', { name: /^(Next|See results)$/ });
    for (let k = 0; k < 6 && !(await on.count()); k++) await page.locator('.ui-hint button').first().click();
    await on.click();
  }
  await expect(page.getByRole('link', { name: 'Back to your path' })).toBeVisible();
  await expect(page.locator('.re-card')).not.toContainText('opens');
  await expect(page.locator('.re-card')).not.toContainText('is open');

  // Hidden singles done before Scanning: Intermediate is open, so the Basics check opens nothing
  await open(page, 'learn', 'light', (s) => {
    s.app.intro = 'skipped';
    delete s.learn.sessions['checkpoint:basics'];
    Object.assign(s.learn.lessons.hiddensingle ?? {}, { seen: true, learned: true, passed: true, mastered: true });
  });
  await expect(page.locator('.learn-cp').first()).toContainText('4 questions from Basics');
});

// R4-C6: a stored score no check could give (here 0 of 0 on Expert, as a bad backup code could carry) opened the path
test('R4-C6: a stored Expert score of 0 of 0 opens nothing and doesn’t show as a best', async ({ page }) => {
  await open(page, 'learn', 'light', (s) => {
    s.app.intro = 'skipped';
    s.learn.sessions['checkpoint:expert'] = { best: 0, of: 0 };
  });
  await expect(page.locator('.learn-lesson.is-now')).toContainText('Scanning');
  await expect(page.locator('.learn-cp').nth(3)).not.toContainText('Best');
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
  await expect(page.locator('.learn-lesson.is-now')).toContainText('Scanning');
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
  await expect(page.getByText('Question 1 of 5')).toBeVisible();
  // one heading, the level's, with the count under it: no "checkpoint" chip, no count line over the question (C21)
  await expect(page.locator('.screen-header')).toContainText('Intermediate checkQuestion 1 of 5');
  await expect(page.getByText(/checkpoint/i)).toHaveCount(0);
  await expect(page.locator('.q-ask-top')).toBeHidden();
  await expect(page.getByRole('radiogroup', { name: 'Choose a skill' })).toBeVisible();
  await expect(page.getByRole('radio', { name: /Pointing/ })).toBeVisible();
  await expect(page.getByRole('radio', { name: /X-Wing/ })).toHaveCount(0);
});

test('Learn: a later level opens and closes in place; its skills show, the locked ones aren’t links (T13)', async ({
  page,
}) => {
  await open(page, 'learn', 'light', master);
  const row = page.getByRole('button', { name: /^Intermediate/ });
  await expect(row).toHaveAttribute('aria-expanded', 'false');
  await row.click();
  await expect(page).toHaveURL(/#\/learn$/);
  await expect(row).toHaveAttribute('aria-expanded', 'true');
  const list = page.locator('#learn-lvl-1');
  await expect(list.locator('li')).not.toHaveCount(0);
  // its first skill is open (Basics is done): a link to its lesson; the ones after it say locked and aren't links
  await expect(list.getByRole('link')).toHaveCount(1);
  await expect(list.locator('li').first().getByRole('link')).toHaveAttribute('href', /#\/learn\//);
  await expect(list.locator('li').last()).toContainText('locked');
  await expect(list.locator('li').last().getByRole('link')).toHaveCount(0);
  await row.click();
  await expect(row).toHaveAttribute('aria-expanded', 'false');
  await expect(list).toHaveCount(0);
});

test('Watch: a word with a marker keeps its space in the page text, in WebKit too ("number’s places", not "number’splaces") (T15)', async ({
  page,
}) => {
  await open(page, 'learn/swordfish/watch');
  for (let i = 0; i < 13; i++) await page.getByRole('button', { name: 'Next', exact: true }).click();
  const cap = page.locator('.watch-card p').filter({ hasText: 'places in three rows' }).first();
  await expect(cap).toBeVisible();
  expect(await cap.innerText()).toContain('a number’s places in three rows');
});

test('Mastered shows the Practice round that passed ("5 of 6"), not the last ten answers (T17)', async ({ page }) => {
  await open(page, 'learn/hiddensingle/practice', 'light', (s) => {
    s.learn.lessons.hiddensingle = {
      ...(s.learn.lessons.hiddensingle ?? {}),
      warm: true,
      learned: true,
      mastered: false,
      passed: false,
      applyDone: pool(S.HIDDEN_SINGLE, 'apply').map(applyKey),
      // older answers that the round end never showed: they don't reach Mastered
      attempts: Array.from({ length: 10 }, () => ({ ok: false })),
    } as never;
    s.learn.sessions['drill:hiddensingle:drill'] = lastAnswered(['first', 'first', 'later', 'first', 'first']);
  });
  await page.getByRole('button', { name: 'See results' }).click();
  await expect(page.locator('.re')).toContainText('5 right first time');
  await page.goto('./#/learn/hiddensingle/mastered');
  const facts = page.locator('.mst');
  await expect(facts).toContainText('5 of 6');
  await expect(facts).toContainText('Practice passed');
  await expect(facts).not.toContainText('found in practice');
});

test('Learn: what you open or close stays that way for the session (owner, 12/13)', async ({ page }) => {
  await open(page, 'learn');
  const basics = page.getByRole('button', { name: /^Basics/ });
  const advanced = page.getByRole('button', { name: /^Advanced/ });
  await expect(basics).toHaveAttribute('aria-expanded', 'true');
  await expect(advanced).toHaveAttribute('aria-expanded', 'false');
  await basics.click();
  await advanced.click();
  await page.goto('./#/today');
  await page.goto('./#/learn');
  await expect(basics).toHaveAttribute('aria-expanded', 'false');
  await expect(advanced).toHaveAttribute('aria-expanded', 'true');
  await expect(page.locator('#learn-lvl-2 li')).toHaveCount(5);
});

// D6: the solve that masters a skill was the weakest celebration: the board snapped, "Solved!" was plain text and
// "Skill mastered." a gray line
/** Hidden singles, one number from the solve that masters it. */
function lastNumber() {
  const p = pool(S.HIDDEN_SINGLE, 'apply')[0];
  let s = startUseIt(S.HIDDEN_SINGLE, 0) as UseItBoard;
  const gaps = [...s.sol.keys()].filter((i) => !s.b[i]);
  for (const i of gaps.slice(0, -1))
    s = updateUseIt({ ...s, sel: i }, { type: 'place', cell: i, digit: s.sol[i] ?? 0 }).board;
  const cell = gaps.at(-1) ?? 0;
  return {
    cell,
    digit: s.sol[cell] ?? 0,
    seed: (x: Save) => {
      Object.assign(x.learn.lessons.hiddensingle ?? {}, {
        seen: true,
        warm: true,
        learned: true,
        drilled: true,
        passed: true,
        mastered: false,
        applyDone: pool(S.HIDDEN_SINGLE, 'apply').slice(1).map(applyKey),
        applyIdx: 0,
      });
      if (p) x.learn.sessions[applySessionKey(S.HIDDEN_SINGLE, p)] = saveUseIt(s);
    },
  };
}

for (const [w, h] of [
  [320, 568],
  [402, 874],
  [874, 402],
  [1024, 768],
] as const)
  test(`D6: the solve that masters a skill shows Solved!, the Skill mastered line and the way on, all on screen, ${w}x${h}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: w, height: h });
    const last = lastNumber();
    await open(page, 'learn/hiddensingle/useit', 'light', last.seed);
    await page.locator(`.use-wide .board-cell[data-i="${String(last.cell)}"]`).click();
    await page.keyboard.press(String(last.digit));
    const sticker = page.locator('.mastery-sticker');
    await expect(sticker).toHaveText('Skill masteredHidden singles');
    await expect(page.locator('.mastery-title')).toHaveText('Solved!');
    const on = page.getByRole('button', { name: 'See your new skill' });
    for (const el of [page.locator('.mastery-title'), sticker, on]) await expect(el).toBeInViewport({ ratio: 1 });
    await noSideScroll(page);
    // the play screen's copies are gone, and a reload keeps the card, still
    await expect(page.locator('.mastery-ghost')).toBeEmpty();
    await page.reload();
    await expect(sticker).toBeVisible();
    await on.click();
    await expect(page).toHaveURL(/hiddensingle\/mastered$/);
  });

test('D6: with motion on the board moves to its finished size and the button waits its turn', async ({ page }) => {
  const last = lastNumber();
  await open(page, 'learn/hiddensingle/useit', 'light', last.seed);
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.locator(`.use-wide .board-cell[data-i="${String(last.cell)}"]`).click();
  const was = await page.locator('.use-wide .board').boundingBox();
  // every animation is held at its start as the finished screen comes in
  await page.evaluate(() => {
    const hold = new MutationObserver(() => {
      if (!document.querySelector('.mastery-solve')) return;
      for (const a of document.getAnimations()) {
        a.pause();
        a.currentTime = 0;
      }
    });
    hold.observe(document.body, { childList: true, subtree: true });
  });
  await page.keyboard.press(String(last.digit));
  const board = page.locator('.use-done-board .board');
  await expect(board).toBeVisible();
  const at0 = await board.boundingBox();
  expect(Math.abs((at0?.width ?? 0) - (was?.width ?? 0))).toBeLessThan(2);
  expect(Math.abs((at0?.y ?? 0) - (was?.y ?? 0))).toBeLessThan(2);
  const on = page.locator('.mastery-solve .q-done-act .ui-btn').first();
  await expect(on).toBeHidden();
  await page.evaluate(() => {
    for (const a of document.getAnimations()) if (a.effect?.getComputedTiming().endTime !== Infinity) a.finish();
  });
  await expect(on).toBeVisible();
  expect((await board.boundingBox())?.width ?? 0).toBeLessThan((was?.width ?? 0) - 40);
});

// D24: at 1024 a lesson's board ran over the words. (Today, Learn, Play and Settings are one centered column in the
// approved design: shell.spec.ts)
for (const [w, h] of [
  [768, 1024],
  [1024, 768],
  [1440, 900],
] as const) {
  test(`D24: two columns at ${w}x${h}: a lesson, Use it and Mastered`, async ({ page }) => {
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
    await beside('.lesson-watch .board', '.watch-say');
    await page.goto('./#/learn/nakedsubset/useit');
    await beside('.use-wide .board', '.use-side');
    await page.goto('./#/learn/scan/mastered');
    await beside('.mst-replay', '.mst-act');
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
  await expect(page.getByRole('heading', { name: 'Best times' })).toHaveCount(0);
  await open(page, 'play', 'light', (s) => {
    s.stats.best = [251, null, null, null] as never;
  });
  await expect(page.locator('.play-bests li').first()).toHaveText('Easy04:11');
});

// D13: between the solve and Mastered the page went blank for a moment
test('D13: See your new skill never shows an empty page, and the new skill stands out on its shelf', async ({
  page,
}) => {
  const last = lastNumber();
  await open(page, 'learn/hiddensingle/useit', 'light', last.seed);
  await page.locator(`.use-wide .board-cell[data-i="${String(last.cell)}"]`).click();
  await page.keyboard.press(String(last.digit));
  const on = page.getByRole('button', { name: 'See your new skill' });
  await expect(on).toBeVisible();
  // every screen's code is fetched while the page is idle
  await page.waitForFunction(() =>
    performance.getEntriesByType('resource').some((r) => /Mastered-.*\.js/.test(r.name)),
  );
  await page.waitForTimeout(300);
  await page.evaluate(() => {
    const w = window as unknown as { blank: number };
    w.blank = 0;
    new MutationObserver(() => {
      // React hides a screen that's waiting for code (display: none): that is a blank page too
      const up = [...document.querySelectorAll<HTMLElement>('.use-finish, .mst')].some(
        (e) => e.getClientRects().length,
      );
      if (!up) w.blank++;
    }).observe(document.body, { childList: true, subtree: true, attributes: true });
  });
  await on.click();
  await expect(page.locator('.mst')).toBeVisible();
  expect(await page.evaluate(() => (window as unknown as { blank: number }).blank)).toBe(0);
  await expect(page.locator('.mst-shelf li.is-new')).toContainText('Hidden singles');
  const sizes = await page.locator('.mst-name').evaluateAll((els) => els.map((e) => getComputedStyle(e).fontSize));
  expect(new Set(sizes)).toEqual(new Set(['11px']));
  // this visit only
  await page.reload();
  await expect(page.locator('.mst-shelf li.is-this')).toBeVisible();
  await expect(page.locator('.mst-shelf li.is-new')).toHaveCount(0);
});

test.describe('D13: slow code', () => {
  // the service worker would answer before the slowed request
  test.use({ serviceWorkers: 'block' });
  test('D13: the new skill still stands out when Mastered’s code is slow to arrive', async ({ page }) => {
    const last = lastNumber();
    await page.route(/Mastered-.*\.js/, async (route) => {
      await new Promise((r) => setTimeout(r, 2500));
      await route.continue();
    });
    await open(page, 'learn/hiddensingle/useit', 'light', last.seed);
    await page.locator(`.use-wide .board-cell[data-i="${String(last.cell)}"]`).click();
    await page.keyboard.press(String(last.digit));
    await page.getByRole('button', { name: 'See your new skill' }).click();
    await expect(page.locator('.mst')).toBeVisible({ timeout: 10000 });
    await expect(page.locator('.mst-shelf li.is-new')).toContainText('Hidden singles');
  });
});

// E7: the shapes setting is off to start with, and nothing ever mentioned it
test('E7: the first mistake mentions the color-blind shapes setting, once', async ({ page }) => {
  const last = lastNumber();
  await open(page, 'learn/hiddensingle/useit', 'light', last.seed);
  const wrong = [1, 2, 3, 4, 5, 6, 7, 8, 9].filter((d) => d !== last.digit);
  const cell = page.locator(`.use-wide .board-cell[data-i="${String(last.cell)}"]`);
  const tip = page.locator('.ui-toast', { hasText: 'Color-blind shapes' });
  await cell.click();
  await page.keyboard.press(String(wrong[0]));
  await expect(tip).toBeVisible();
  await expect.poll(async () => (await readSave(page)).app.shapesTip).toBe(true);
  await expect(tip).toBeHidden({ timeout: 6000 });
  await page.keyboard.press(String(wrong[1]));
  await expect(page.locator('.use-meta')).toContainText('Mistakes: 2 of 3');
  await page.waitForTimeout(2000);
  await expect(tip).toHaveCount(0);
});
