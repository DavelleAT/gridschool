// Readability and design fixes (full review, section 2: D rows). Each test names its row.
import { expect, test, type Page } from '@playwright/test';
import type { SaveV1 } from '../src/save';
import { S } from '../src/engine';
import { finishedRound, roundOn, solvedUseIt } from './round-end';

type Save = SaveV1;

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
  await page.goto('about:blank');
  await page.goto('./#/' + route);
}

test('D6: a yes-or-no question has two equal buttons, so the look never hints the answer', async ({ page }) => {
  await open(page, 'learn/strong/practice', 'light', (s) => {
    Object.assign(s.learn.lessons.strong ?? {}, { warm: true });
    s.learn.sessions['drill:strong:drill'] = roundOn(S.STRONG, 'spot');
  });
  const yes = page.getByRole('button', { name: 'Yes', exact: true });
  const no = page.getByRole('button', { name: 'No', exact: true });
  await expect(yes).toBeVisible();
  expect(await yes.getAttribute('class')).toBe(await no.getAttribute('class'));
  const bg = (l: typeof yes) => l.evaluate((e) => getComputedStyle(e).backgroundColor);
  expect(await bg(yes)).toBe(await bg(no));
});

/** WCAG contrast of two rgb() colors. */
const contrast = (a: string, b: string) => {
  const lum = (c: string) => {
    const [r = 0, g = 0, bl = 0] = (/rgba?\(([^)]+)\)/.exec(c)?.[1] ?? '0,0,0')
      .split(/[\s,/]+/)
      .map(Number)
      .map((v) => v / 255)
      .map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
  };
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return ((hi ?? 0) + 0.05) / ((lo ?? 0) + 0.05);
};

for (const theme of ['light', 'dark'] as const) {
  test(`D16 ${theme}: an unselected answer's circle stands out from its card (3:1)`, async ({ page }) => {
    await open(page, 'learn/strong/practice', theme, (s) => {
      Object.assign(s.learn.lessons.strong ?? {}, { warm: true });
      s.learn.sessions['drill:strong:drill'] = roundOn(S.STRONG, 'explain');
    });
    const mark = page.locator('.q-choice-mark').first();
    await expect(mark).toBeVisible();
    const [ring, card] = await mark.evaluate((e) => [
      /inset 0px 0px 0px 2px (rgba?\([^)]+\))|(rgba?\([^)]+\)) 0px 0px 0px 2px inset/
        .exec(getComputedStyle(e).boxShadow)
        ?.slice(1)
        .find(Boolean) ?? '',
      getComputedStyle(e.closest('.q-choice') ?? e).backgroundColor,
    ]);
    expect(contrast(ring, card)).toBeGreaterThanOrEqual(3);
  });
}

for (const theme of ['light', 'dark'] as const) {
  test(`D15 ${theme}: the answer sheets show their rounded top and padding; a shown answer is a neutral sheet`, async ({
    page,
  }) => {
    await open(page, 'learn/strong/practice', theme, (s) => {
      Object.assign(s.learn.lessons.strong ?? {}, { warm: true });
      s.learn.sessions['drill:strong:drill'] = roundOn(S.STRONG, 'explain');
    });
    await page.getByText(/Both squares will end up/).click();
    await page.getByRole('button', { name: 'Check', exact: true }).click();
    const sheet = page.locator('.ui-panel');
    await expect(sheet).toHaveClass(/ui-panel-wrong/);
    // the color is drawn by ::after, which paints over the corner patch (::before): before, the patch hid the top
    const look = () =>
      sheet.evaluate((e) => {
        const after = getComputedStyle(e, '::after');
        const title = e.querySelector('.ui-panel-title')?.getBoundingClientRect().top ?? 0;
        return {
          bg: after.backgroundColor,
          radius: after.borderTopLeftRadius,
          pad: title - e.getBoundingClientRect().top,
        };
      });
    const wrong = await look();
    const tang = await page.evaluate(() => {
      const d = document.createElement('i');
      d.style.color = 'var(--tang)';
      document.body.append(d);
      const c = getComputedStyle(d).color;
      d.remove();
      return c;
    });
    expect(wrong.bg).toBe(tang);
    expect(parseFloat(wrong.radius)).toBeGreaterThan(20);
    expect(wrong.pad).toBeGreaterThanOrEqual(16);
    // Hint, then the hint row's Do it, shows the answer: not the wrong answer's tang
    for (let k = 0; k < 5 && !(await page.locator('.ui-panel-shown').count()); k++) {
      await page
        .getByRole('button', { name: /^(Do it|Show me|Hint|Where\?)$/ })
        .first()
        .click();
    }
    await expect(sheet).toHaveClass(/ui-panel-shown/);
    const shown = await look();
    expect(shown.bg).not.toBe(tang);
    expect(shown.pad).toBeGreaterThanOrEqual(16);
  });
}

test('D12: on a wide screen the rail has the only Settings gear', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  for (const route of ['today', 'learn']) {
    await open(page, route);
    await expect(page.locator('#screen-title')).toBeVisible();
    await expect(page.getByRole('link', { name: 'Settings' }).locator('visible=true')).toHaveCount(1);
  }
  await page.setViewportSize({ width: 402, height: 874 });
  await expect(page.getByRole('link', { name: 'Settings' }).locator('visible=true')).toHaveCount(1);
});

test('D17: in dark mode the Next-up card is a dark card with a mint edge, and done lesson tabs are soft mint', async ({
  page,
}) => {
  await open(page, 'today', 'dark');
  const hero = page.locator('.ui-hero');
  await expect(hero).toBeVisible();
  const [heroBg, surface] = await hero.evaluate((e) => {
    const probe = document.createElement('i');
    probe.style.color = 'var(--surface)';
    document.body.append(probe);
    const s = getComputedStyle(probe).color;
    probe.remove();
    return [getComputedStyle(e).backgroundColor, s];
  });
  expect(heroBg).toBe(surface);
  await open(page, 'learn/scan/practice', 'dark', (s) => {
    Object.assign(s.learn.lessons.scan ?? {}, { seen: true, learned: true });
  });
  const done = page.locator('.lesson-stage.is-done').first();
  await expect(done).toBeVisible();
  const [bg, ink] = await done.evaluate((e) => [getComputedStyle(e).backgroundColor, getComputedStyle(e).color]);
  expect(contrast(bg, ink)).toBeGreaterThanOrEqual(4.5);
  expect(bg).not.toBe('rgb(58, 224, 138)'); // not the bright mint (#3ae08a)
});

for (const vp of [
  { width: 402, height: 874 },
  { width: 375, height: 667 },
]) {
  test.describe(`D13 at ${String(vp.width)}x${String(vp.height)}`, () => {
    test.use({ viewport: vp });
    /** No shown sticker digit overlaps any of the given boxes (text, Pip's line, Pip). */
    const clear = async (page: Page, sticker: string, others: string) => {
      const hits = await page.evaluate(
        ([st, ot]) => {
          const boxes = (sel: string) =>
            [...document.querySelectorAll(sel)]
              .filter((e) => getComputedStyle(e).display !== 'none')
              .map((e) => ({ e: e.getAttribute('class') ?? '', r: e.getBoundingClientRect() }));
          const out: string[] = [];
          for (const a of boxes(st))
            for (const b of boxes(ot)) {
              const { r: p } = a;
              const { r: q } = b;
              if (p.left < q.right && q.left < p.right && p.top < q.bottom && q.top < p.bottom)
                out.push(`${a.e} over ${b.e}`);
            }
          return out;
        },
        [sticker, others] as const,
      );
      expect(hits).toEqual([]);
    };

    test('Mastered: the stickers stay off the headline and Pip, and Pip has one shadow', async ({ page }) => {
      await open(page, 'learn/scan/mastered', 'light', (s) => {
        Object.assign(s.learn.lessons.scan ?? {}, { mastered: true, passed: true, applyDone: ['x'] });
      });
      await expect(page.locator('.mst-hx')).toBeVisible();
      await expect(page.locator('.mst-pip [data-part="cap"]')).toHaveCount(1);
      await clear(
        page,
        '.mst-st',
        '.mst-hx, .mst-lead, .mst-close, .mst-pip [data-part="cap"], .mst-pip [data-part="body"]',
      );
      await expect(page.locator('.mst-pip [data-part="shadow"]')).toBeHidden();
    });

    test('Practice round end: the stickers stay off the headline and Pip’s line; confetti stays in the stage', async ({
      page,
    }) => {
      await open(page, 'learn/hiddensingle/practice', 'light', (s) => {
        for (const id of ['scan', 'corner', 'nakedsingle', 'hiddensingle'])
          Object.assign(s.learn.lessons[id] ?? {}, { learned: true, drilled: true });
        s.learn.sessions['drill:hiddensingle:drill'] = finishedRound([
          'first',
          'first',
          'later',
          'first',
          'first',
          'first',
        ]);
      });
      await expect(page.locator('.re-hx')).toBeVisible();
      await expect(page.locator('.re-pip [data-part="cap"]')).toHaveCount(1);
      await clear(page, '.re-st', '.re-hx, .re-tally, .re-say, .re-pip [data-part="cap"], .re-pip [data-part="body"]');
      await expect(page.locator('.re-pip [data-part="shadow"]')).toBeHidden();
      await page.emulateMedia({ reducedMotion: 'no-preference' });
      await page.reload();
      const confetti = page.locator('.re-stage .confetti');
      await expect(confetti).toBeAttached();
      const [c, h] = await Promise.all([confetti.boundingBox(), page.locator('.re-hx').boundingBox()]);
      expect((c?.y ?? 0) + (c?.height ?? 0)).toBeLessThanOrEqual(h?.y ?? 0);
      expect(await confetti.evaluate((e) => getComputedStyle(e).overflow)).toBe('hidden');
    });
  });
}

for (const [w, h] of [
  [402, 874],
  [375, 667],
] as const)
  test(`Mastered shelf (round 3 B) at ${String(w)}x${String(h)}: Advanced's five skills sit in one row, clear of the words and the buttons`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: w, height: h });
    await open(page, 'learn/xwing/mastered', 'dark', (s) => {
      for (const id of ['strong', 'xwing'])
        Object.assign(s.learn.lessons[id] ?? {}, { mastered: true, passed: true, applyDone: ['x'] });
    });
    const items = page.locator('.mst-shelf-row li');
    // L3: Advanced is five skills now (Expert has the other five)
    await expect(items).toHaveCount(5);
    await expect(page.locator('.mst-shelf-cap')).toHaveText('Advanced · 2 of 5 mastered · Skyscraper is next');
    const tops = await items.evaluateAll((els) => els.map((e) => (e as HTMLElement).offsetTop));
    expect(new Set(tops).size).toBe(1);
    const box = (sel: string) =>
      page
        .locator(sel)
        .first()
        .evaluate((e) => e.getBoundingClientRect().toJSON() as DOMRect);
    const [shelf, words, act] = await Promise.all([box('.mst-shelf-row'), box('.mst-hx'), box('.mst-act')]);
    expect(shelf.top).toBeGreaterThanOrEqual(words.bottom);
    expect(shelf.bottom + 20).toBeLessThanOrEqual(act.top);
  });

test('D11: a Use it solve that masters the skill has one way on, "See your new skill", and no "1 of 2 solved"', async ({
  page,
}) => {
  const [key, kept] = solvedUseIt(0);
  await open(page, 'learn/hiddensingle/useit', 'light', (s) => {
    s.learn.sessions[key] = kept;
    Object.assign(s.learn.lessons.hiddensingle ?? {}, {
      passed: true,
      applied: true,
      mastered: true,
      cheer: true,
      applyDone: [key.split(':')[2]],
    });
  });
  await expect(page.getByRole('heading', { name: 'Solved!' })).toBeVisible();
  const card = page.locator('.ui-finished');
  await expect(card.locator('.ui-btn')).toHaveCount(1);
  await expect(card.getByText(/solved$/)).toHaveCount(0);
  await card.getByRole('button', { name: 'See your new skill' }).click();
  await expect(page).toHaveURL(/#\/learn\/hiddensingle\/mastered$/);
});

for (const theme of ['light', 'dark'] as const)
  test(`Use it Solved (picks A + U3b) ${theme}: the stat stickers sit centred under the title, confetti falls inside the card and nothing rests on the words; none with reduced motion`, async ({
    page,
  }) => {
    const [key, kept] = solvedUseIt(1);
    await open(page, 'learn/hiddensingle/useit', theme, (s) => {
      s.learn.sessions[key] = kept;
      Object.assign(s.learn.lessons.hiddensingle ?? {}, { passed: true, applied: true, applyDone: [] });
    });
    const card = page.locator('.use-done .ui-finished-ok');
    await expect(card.getByRole('heading', { name: 'Solved!' })).toBeVisible();
    // reduced motion (the helper's default): no confetti at all
    await expect(card.locator('.confetti')).toHaveCount(0);
    // centred: the stickers' middle is the card's middle
    const mid = await card.evaluate((c) => {
      const r = c.getBoundingClientRect();
      const s = c.querySelector('.use-stats > :first-child')?.getBoundingClientRect();
      const e = c.querySelector('.use-stats > :last-child')?.getBoundingClientRect();
      return s && e ? Math.abs((s.left + e.right) / 2 - (r.left + r.right) / 2) : 99;
    });
    expect(mid).toBeLessThanOrEqual(2);
    // a mistake is tang, hints pink, puzzles solved mint (each sticker's own color)
    const colors = await card
      .locator('.use-fig b')
      .evaluateAll((els) => els.map((e) => getComputedStyle(e).backgroundColor));
    expect(new Set(colors).size).toBe(colors.length);
    // motion on: the bits stay inside the card (under the title) and, at rest, none is left in view
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.reload();
    const bits = card.locator('.confetti');
    await expect(bits).toBeAttached();
    const inside = await card.evaluate((c) => {
      const box = c.querySelector('.confetti')?.getBoundingClientRect();
      const title = c.querySelector('.ui-finished-title')?.getBoundingClientRect();
      const r = c.getBoundingClientRect();
      return !!box && !!title && box.top >= title.bottom - 1 && box.bottom <= r.bottom + 1;
    });
    expect(inside).toBe(true);
    await card.evaluate((c) =>
      Promise.all(
        c
          .querySelector('.confetti')
          ?.getAnimations({ subtree: true })
          .map((a) => a.finished) ?? [],
      ),
    );
    const resting = await card.evaluate((c) => {
      const box = c.querySelector('.confetti')?.getBoundingClientRect();
      if (!box) return -1;
      return [...c.querySelectorAll('.confetti i')].filter((i) => {
        const r = i.getBoundingClientRect();
        return r.bottom > box.top && r.top < box.bottom && r.right > box.left && r.left < box.right;
      }).length;
    });
    expect(resting).toBe(0);
  });

for (const [w, h, route] of [
  [375, 667, 'learn/strong/practice'],
  [375, 667, 'learn/wwing/watch'],
  [402, 874, 'learn/hiddensingle/useit'],
] as const)
  test.describe(`D5 at ${String(w)}x${String(h)}, ${route}`, () => {
    test.use({ viewport: { width: w, height: h } });
    test('lesson tabs: a 44px tap height, and the header stays whole on a solid band when the page scrolls', async ({
      page,
    }) => {
      for (const theme of ['light', 'dark'] as const) {
        await open(page, route, theme);
        const tab = page.locator('.lesson-stage').first();
        await expect(tab).toBeVisible();
        const tap = await tab.evaluate((e) => {
          const r = e.getBoundingClientRect();
          const b = getComputedStyle(e, '::before');
          return r.height - parseFloat(b.top) - parseFloat(b.bottom);
        });
        expect(tap).toBeGreaterThanOrEqual(44);
        // more below the board than the screen holds (a long answer sheet, bigger text): the page scrolls
        await page.evaluate(() => {
          const spacer = document.createElement('div');
          spacer.style.height = '900px';
          document.querySelector('.screen-header')?.parentElement?.append(spacer);
        });
        // WebKit sometimes drops a wheel sent right after the page grows: wheel again until it scrolls
        await expect
          .poll(async () => {
            await page.mouse.wheel(0, 600);
            return page.evaluate(() => window.scrollY);
          })
          .toBeGreaterThan(50);
        const head = page.locator('.screen-header');
        const box = await head.boundingBox();
        expect(box?.y).toBe(0);
        const tabs = await page.locator('.lesson-stages').boundingBox();
        expect((tabs?.y ?? 0) > 0 && (tabs?.y ?? 0) + (tabs?.height ?? 0) <= (box?.height ?? 0)).toBe(true);
        const bg = await head.evaluate((e) => getComputedStyle(e).backgroundColor);
        expect(bg).toMatch(/^rgb\(/); // opaque, not rgba(…, 0)
      }
    });
  });

test.describe('D3 at 874x402 (a phone held sideways)', () => {
  test.use({ viewport: { width: 874, height: 402 } });
  for (const route of ['learn/strong/watch', 'learn/xwing/practice', 'learn/hiddensingle/spot', 'learn/wwing/useit'])
    test(`${route}: the board starts at the top and all nine rows are in view; title and stage chips sit beside it`, async ({
      page,
    }) => {
      for (const theme of ['light', 'dark'] as const) {
        await open(page, route, theme);
        const board = page.locator('.board').first();
        await expect(board).toBeVisible();
        const b = await board.boundingBox();
        const head = await page.locator('.screen-header').boundingBox();
        expect(b?.y ?? 99).toBeLessThanOrEqual(20);
        expect((b?.y ?? 0) + (b?.height ?? 999)).toBeLessThanOrEqual(402);
        expect(head?.x ?? 0).toBeGreaterThanOrEqual((b?.x ?? 0) + (b?.width ?? 0));
        await expect(page.locator('.lesson-stage').first()).toBeVisible();
      }
    });
});

test.describe('D4 at 375x667 (a short phone)', () => {
  test.use({ viewport: { width: 375, height: 667 } });
  test('Use it: the coach is one line (More opens the rest), and the board takes the room: 310px or more', async ({
    page,
  }) => {
    for (const theme of ['light', 'dark'] as const) {
      await open(page, 'learn/wwing/useit', theme);
      const board = page.locator('.use-board-fit .board');
      await expect(board).toBeVisible();
      expect((await board.boundingBox())?.width ?? 0).toBeGreaterThanOrEqual(310);
      const coach = page.locator('.use-side .ui-coach');
      expect((await coach.boundingBox())?.height ?? 999).toBeLessThanOrEqual(64);
      const line = coach.locator('.ui-coach-line');
      const lines = await line.evaluate((e) => Math.round(e.clientHeight / parseFloat(getComputedStyle(e).lineHeight)));
      expect(lines).toBe(1);
      const more = coach.getByRole('button', { name: 'More' });
      await more.click();
      await expect(coach.getByRole('button', { name: 'Less' })).toHaveAttribute('aria-expanded', 'true');
      // everything still on screen, with no page scroll
      expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBeLessThanOrEqual(667);
    }
  });
});

test('review2 #3: a strong link’s line never runs over a number or a note, on any Strong links Watch step', async ({
  page,
}) => {
  for (const theme of ['light', 'dark'] as const) {
    await open(page, 'learn/strong/watch', theme);
    const top = page.locator('.watch-card-top .sr-only');
    await expect(top).toContainText('Step 1 of');
    const total = Number(/of (\d+)/.exec(await top.innerText())?.[1] ?? 0);
    let lines = 0;
    for (let k = 1; k <= total; k++) {
      await expect(top).toContainText(`Step ${String(k)} of`);
      const hits = await page.evaluate(() => {
        const out: string[] = [];
        const glyphs = [...document.querySelectorAll('.board .board-digit, .board .board-notes i:not(.n-link)')].filter(
          (e) => e.textContent.trim(),
        );
        const chains = [...document.querySelectorAll<SVGLineElement>('.lesson-overlay .lesson-chain')];
        for (const ln of chains) {
          const m = ln.getScreenCTM();
          if (!m) continue;
          const p = (x: number, y: number) => new DOMPoint(x, y).matrixTransform(m);
          const a = p(ln.x1.baseVal.value, ln.y1.baseVal.value),
            b = p(ln.x2.baseVal.value, ln.y2.baseVal.value);
          for (let u = 0; u <= 1; u += 0.02) {
            const x = a.x + (b.x - a.x) * u,
              y = a.y + (b.y - a.y) * u;
            for (const g of glyphs) {
              // the glyph's ink: its box less the line-height padding round the number
              const r = g.getBoundingClientRect();
              const padY = r.height * 0.18,
                padX = r.width * 0.12;
              if (x > r.left + padX && x < r.right - padX && y > r.top + padY && y < r.bottom - padY)
                out.push(`${g.className || 'note'} ${g.textContent}`);
            }
          }
        }
        return { hits: [...new Set(out)], n: chains.length };
      });
      lines += hits.n;
      expect(hits.hits, `${theme} step ${String(k)}`).toEqual([]);
      if (k < total) await page.keyboard.press('ArrowRight');
    }
    expect(lines).toBeGreaterThan(0);
  }
});
