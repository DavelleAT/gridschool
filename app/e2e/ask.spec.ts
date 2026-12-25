// The question screen (the warm-up, Practice, the level checks): every kind of question at every size. The whole board,
// the answers and the one button are on screen together, take their own taps, and stay where they are while a question
// is answered; then the hint steps, a wrong answer's reason, Try another, the keys and the focus.
import { expect, test, type Page } from '@playwright/test';
import { S, buildDrillTask, pool, type DrillKind, type Technique } from '../src/engine';
import type { SaveV1 } from '../src/save';
import { helpButton, onward, roundOn, showAnswer } from './round-end';

const readSave = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem('gsnext.save') ?? '{}') as SaveV1);

async function open(page: Page, route: string, theme: 'light' | 'dark' = 'light', mutate?: (s: SaveV1) => void) {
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

const round =
  (id: string, t: Technique, kind: DrillKind, idx = 0) =>
  (s: SaveV1) => {
    s.learn.lessons[id] = { ...(s.learn.lessons[id] ?? {}), warm: true } as never;
    s.learn.sessions[`drill:${id}:drill`] = roundOn(t, kind, idx);
  };
/** Opens Practice on that question, its words measured. */
async function ask(
  page: Page,
  [id, t, kind, idx = 0]: readonly [string, Technique, DrillKind, number?],
  theme: 'light' | 'dark' = 'light',
) {
  await open(page, `learn/${id}/practice`, theme, round(id, t, kind, idx));
  await expect(page.locator('.ask .board')).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  await expect(page.locator('.teach-probe')).toHaveCount(0);
}
const cell = (page: Page, i: number) => page.locator(`.ask .board-cell[data-i="${String(i)}"]`);
const words = (page: Page) => page.locator('.ask-said');

const CASES = [
  ['hiddensingle', S.HIDDEN_SINGLE, 'explain'],
  ['hiddensingle', S.HIDDEN_SINGLE, 'place'],
  ['hiddensingle', S.HIDDEN_SINGLE, 'find'],
  ['elim', S.ELIM, 'cut'],
  ['notes', S.NOTES, 'notes'],
  ['strong', S.STRONG, 'spot'],
  ['swordfish', S.SWORDFISH, 'spot'],
  ['together', S.TOGETHER, 'order'],
] as const;

/** Where everything is: the board, what's under it, and each button that should take a tap. */
const layout = (page: Page) =>
  page.evaluate(() => {
    const r = (e: Element | null) => {
      const b = e?.getBoundingClientRect();
      return b ? { x: b.x, y: b.y, w: b.width, h: b.height, right: b.right, bottom: b.bottom } : null;
    };
    const say = document.querySelector('.teach-say') as HTMLElement;
    const buttons = [...document.querySelectorAll<HTMLElement>('.ask button:not(:disabled)')].filter(
      (e) => !e.closest('.board') && e.getAttribute('aria-disabled') !== 'true',
    );
    return {
      board: r(document.querySelector('.ask .board')),
      foot: r(document.querySelector('.ask-foot')),
      scroll: document.documentElement.scrollHeight - innerHeight,
      wide: document.documentElement.scrollWidth - innerWidth,
      long: say.scrollHeight - say.clientHeight,
      // the words under the top row, not up into it
      up:
        (document.querySelector('.ui-stage-top')?.getBoundingClientRect().bottom ?? 0) -
        (document.querySelector('.ask-said')?.getBoundingClientRect().top ?? 0),
      off: buttons
        .filter((e) => {
          const b = e.getBoundingClientRect();
          const hit = document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2);
          // a tap area may reach past the edge, as long as 44px of it is on screen
          const on = Math.min(b.bottom, innerHeight) - Math.max(b.y, 0);
          return on < 43.5 || b.right > innerWidth + 0.5 || !hit || !e.contains(hit);
        })
        .map((e) => e.textContent.trim() || e.ariaLabel),
      small: buttons
        .filter((e) => {
          const b = e.getBoundingClientRect();
          return b.width < 43.5 || b.height < 43.5;
        })
        .map((e) => e.textContent.trim() || e.ariaLabel),
    };
  });

for (const [w, h] of [
  [320, 568],
  [375, 667],
  [402, 874],
  [768, 1024],
  [874, 402],
  [1280, 800],
] as const)
  for (const theme of ['light', 'dark'] as const)
    test(`${String(w)}x${String(h)} ${theme}: every kind of question fits with nothing to scroll, and nothing moves from the question to its answer (B3, B6, D8, D11)`, async ({
      page,
      viewport,
      browserName,
    }) => {
      test.skip(browserName !== 'chromium' || (viewport?.width ?? 0) > 900, 'the sizes are set here: once is enough');
      test.setTimeout(90_000);
      await page.setViewportSize({ width: w, height: h });
      for (const q of CASES) {
        await ask(page, q, theme);
        const first = await layout(page);
        const same = async (when: string) => {
          const what = `${q[0]} ${q[2]}, ${when}`;
          const L = await layout(page);
          expect(L.scroll, `${what}: the page scrolls`).toBeLessThanOrEqual(0);
          expect(L.wide, `${what}: wider than the window`).toBeLessThanOrEqual(0);
          expect(L.long, `${what}: words cut off`).toBeLessThanOrEqual(1);
          expect(L.up, `${what}: words over the top row`).toBeLessThanOrEqual(1);
          expect(L.off, `${what}: buttons off screen or covered`).toEqual([]);
          expect(L.small, `${what}: buttons under 44px`).toEqual([]);
          expect(L.board, `${what}: the board moved`).toEqual(first.board);
          expect(L.foot, `${what}: what's under the board moved`).toEqual(first.foot);
        };
        expect(first.board?.y, 'whole board').toBeGreaterThanOrEqual(0);
        expect(first.board?.bottom, 'whole board').toBeLessThanOrEqual(h);
        if (w < h)
          expect(first.board?.w, `${q[0]} ${q[2]}: board size`).toBeGreaterThanOrEqual(
            Math.floor(Math.min(w, 560) * 0.72),
          );
        await same('asked');
        for (let k = 0; k < 6 && !(await onward(page).count()); k++) {
          await helpButton(page).click();
          await same(`after hint ${String(k + 1)}`);
        }
        await expect(onward(page)).toBeVisible();
      }
    });

// its four skills and its help share the space under the board, the most any question puts there
for (const [w, h] of [
  [320, 568],
  [375, 667],
] as const)
  test(`${String(w)}x${String(h)}: the last skill's warm-up keeps its words clear of the top row at every hint`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: w, height: h });
    await open(page, 'learn/together/practice');
    await expect(page.locator('.ask-choices.is-skills')).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    for (let k = 0; k < 5; k++) {
      const L = await layout(page);
      expect(L.up, `hint ${String(k)}`).toBeLessThanOrEqual(1);
      expect(L.long, `hint ${String(k)}`).toBeLessThanOrEqual(1);
      expect(L.off, `hint ${String(k)}`).toEqual([]);
      if (await onward(page).count()) break;
      await helpButton(page).click();
    }
  });

test('Practice: the warm-up, then a round: the hint steps, the answer, saved', async ({ page }) => {
  await open(page, 'learn/hiddensingle/practice');
  await expect(page.getByRole('img', { name: /^Warm-up, 1 of \d+$/ })).toBeVisible();
  await page.getByRole('button', { name: 'Skip the warm-up' }).click();
  await expect(page.getByRole('img', { name: 'Question 1 of 6' })).toBeVisible();
  await expect.poll(async () => (await readSave(page)).learn.lessons.hiddensingle?.warm).toBe(true);
  // no Check to press until there's something to check (a number pad keeps its key, turned off)
  await expect(page.getByRole('button', { name: 'Check', exact: true, disabled: false })).toHaveCount(0);
  await expect(helpButton(page)).toHaveText('Hint');
  const asked = await words(page).innerText();
  await helpButton(page).click();
  await expect.poll(() => words(page).innerText()).not.toBe(asked);
  await showAnswer(page);
  // a miss: another like it, or on; both are read out by name
  await expect(page.getByRole('button', { name: 'Try another' })).toBeVisible();
  await onward(page).click();
  await expect(page.getByRole('img', { name: 'Question 2 of 6' })).toBeVisible();
  await expect.poll(async () => !!(await readSave(page)).learn.sessions['drill:hiddensingle:drill']).toBe(true);
  await expect.poll(async () => (await readSave(page)).today.days.length).toBeGreaterThan(0);
  await page.waitForTimeout(700);
  await page.reload();
  await expect(page.getByRole('img', { name: 'Question 2 of 6' })).toBeVisible();
});

test('the help climbs Hint, Where?, Show me, Do it; with no hints it starts at Do it (C6)', async ({ page }) => {
  await ask(page, ['hiddensingle', S.HIDDEN_SINGLE, 'place']);
  const seen: string[] = [];
  for (let k = 0; k < 6 && !(await onward(page).count()); k++) {
    seen.push(await helpButton(page).innerText());
    await helpButton(page).click();
  }
  expect(seen[0]).toBe('Hint');
  expect(seen.at(-1)).toBe('Do it');
  expect(seen).toContain('Where?');
  await open(page, 'learn/notes/practice');
  await expect(page.getByRole('img', { name: 'Warm-up, 1 of 2' })).toBeVisible();
  await expect(helpButton(page)).toHaveText('Do it');
});

test('a wrong reason says why once, in the question’s place, and can’t be picked again; after a miss, "Try another" (C33, C34)', async ({
  page,
}) => {
  const all = buildDrillTask(S.SCAN, 'explain', 'drill', 0, 0).opts?.all ?? [];
  await ask(page, ['scan', S.SCAN, 'explain']);
  const asked = await words(page).innerText();
  const choices = page.locator('.ask-choice');
  await expect(choices).toHaveCount(3);
  const shown = await choices.locator('.ask-choice-text').allInnerTexts();
  const wrong = shown.findIndex((x) => !all.find((o) => o.text === x)?.right);
  const right = shown.findIndex((x) => all.find((o) => o.text === x)?.right);
  await choices.nth(wrong).click();
  await expect.poll(() => words(page).innerText()).not.toBe(asked);
  const why = await words(page).innerText();
  await expect(choices.nth(wrong)).toBeDisabled();
  await expect(choices.nth(wrong)).toHaveText(/, not this one$/);
  // kept with the question
  await page.waitForTimeout(700);
  await page.reload();
  await expect(words(page)).toHaveText(why.replace(/\n+/g, ''));
  await expect(choices.nth(wrong)).toBeDisabled();
  await choices.nth(right).click();
  await expect(choices).toHaveCount(1);
  await expect(page.locator('.ask-choice.is-right')).toHaveText(shown[right] ?? '');
  await page.getByRole('button', { name: 'Try another' }).click();
  await expect(page.getByRole('img', { name: 'Question 1 of 6, another one like it' })).toBeVisible();
  await expect(choices).toHaveCount(3);
});

test('a right answer first time offers no other question', async ({ page }) => {
  const [at, d] = buildDrillTask(S.HIDDEN_SINGLE, 'place', 'drill', 0, 0).x.move?.put ?? [-1, 0];
  await ask(page, ['hiddensingle', S.HIDDEN_SINGLE, 'place']);
  await cell(page, at).click();
  await page
    .locator('.ask-pad .number-pad-key')
    .nth(d - 1)
    .click();
  await page.getByRole('button', { name: 'Check', exact: true }).click();
  await expect(onward(page)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Try another' })).toHaveCount(0);
});

// D27: a right answer's square is green, not the selection's pink; and a wrong one's words read at 4.5:1
for (const theme of ['light', 'dark'] as const)
  test(`Practice ${theme}: the right square turns green, a wrong one is marked and still reads (D27)`, async ({
    page,
  }) => {
    const x = buildDrillTask(S.HIDDEN_SINGLE, 'find', 'drill', 0, 0).x;
    const at = x.move?.put?.[0] ?? -1;
    const other = x.b.findIndex((v, i) => !v && i !== at);
    await ask(page, ['hiddensingle', S.HIDDEN_SINGLE, 'find'], theme);
    // a square's fill is drawn over it
    const color = (i: number) => cell(page, i).evaluate((e) => getComputedStyle(e, '::after').backgroundColor);
    const plain = await color(at);
    await cell(page, other).click();
    await expect(onward(page)).toHaveCount(0);
    await expect(cell(page, other)).toHaveAttribute('aria-label', /not this one/);
    await cell(page, at).click();
    await expect(onward(page)).toBeVisible();
    const green = await page.evaluate(() => {
      const i = document.createElement('i');
      i.style.color = 'var(--seen)';
      document.body.append(i);
      const c = getComputedStyle(i).color;
      i.remove();
      return c;
    });
    expect(green).not.toBe(plain);
    await expect.poll(() => color(at)).toBe(green);
  });

test('the keys: H takes the hint, 1 to 9 the pad, Enter goes on, Escape leaves (B4)', async ({ page }) => {
  const [at, d] = buildDrillTask(S.HIDDEN_SINGLE, 'place', 'drill', 0, 0).x.move?.put ?? [-1, 0];
  await ask(page, ['hiddensingle', S.HIDDEN_SINGLE, 'place']);
  const asked = await words(page).innerText();
  await page.locator('#screen-title').focus();
  await page.keyboard.press('s'); // nothing offers Show me yet
  expect(await words(page).innerText()).toBe(asked);
  await page.keyboard.press('h');
  await expect.poll(() => words(page).innerText()).not.toBe(asked);
  await cell(page, at).click();
  await page.keyboard.press(String(d));
  await expect(page.locator('.ask-pad .number-pad-key').nth(d - 1)).toHaveAttribute('aria-pressed', 'true');
  await page.locator('#screen-title').focus();
  await page.keyboard.press('Enter');
  await expect(onward(page)).toBeVisible();
  await page.locator('#screen-title').focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('img', { name: 'Question 2 of 6' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page).toHaveURL(/#\/learn$/);
});

test('the focus is never lost: a pressed answer that goes away hands it to the way on, a new question to its words (C10)', async ({
  page,
  browserName,
}) => {
  // Safari tabs to buttons only with Option held
  const tab = browserName === 'webkit' ? 'Alt+Tab' : 'Tab';
  await ask(page, ['hiddensingle', S.HIDDEN_SINGLE, 'explain']);
  const active = () =>
    page.evaluate(() => {
      const e = document.activeElement;
      return e === document.body || !e ? 'body' : e.matches('.ask-words') ? 'words' : e.textContent.trim();
    });
  // by keyboard: Tab reaches every answer, in order
  await page.locator('.ask-choice').first().focus();
  for (const k of [1, 2]) {
    await page.keyboard.press(tab);
    await expect(page.locator('.ask-choice').nth(k)).toBeFocused();
  }
  const all = buildDrillTask(S.HIDDEN_SINGLE, 'explain', 'drill', 0, 0).opts?.all ?? [];
  const text = all.find((o) => o.right)?.text ?? '';
  await page.locator('.ask-choice', { hasText: text }).focus();
  await page.keyboard.press('Enter');
  await expect(onward(page)).toBeVisible();
  await expect.poll(active).toMatch(/^Next/);
  await page.keyboard.press('Enter');
  await expect(page.getByRole('img', { name: 'Question 2 of 6' })).toBeVisible();
  await expect.poll(active).toBe('words');
});

test('a yes-or-no question: two equal buttons, so the look never hints the answer (D6)', async ({ page }) => {
  const errors: string[] = [];
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  page.on('pageerror', (e) => errors.push(e.message));
  await ask(page, ['strong', S.STRONG, 'spot']);
  const look = (name: string) =>
    page
      .getByRole('button', { name, exact: true })
      .evaluate((e) => [
        String(e.getAttribute('class')),
        getComputedStyle(e).backgroundColor,
        e.getBoundingClientRect().width,
      ]);
  expect(await look('Yes')).toEqual(await look('No'));
  expect(errors, 'console errors').toEqual([]);
});

// F4: CI's Linux text runs about 0.7px a letter wider than a Mac's or a phone's; a Mac checks at that width too
test('320x568: every reason in every lesson fits its button, in three lines at most', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await ask(page, ['xwing', S.XWING, 'explain', 2]);
  if (process.platform === 'darwin') await page.addStyleTag({ content: '.ask-choice { letter-spacing: 0.75px }' });
  const reasons = Object.values(S).flatMap((t) =>
    t === S.TOGETHER
      ? []
      : pool(t, 'drill').flatMap((_, i) => buildDrillTask(t, 'explain', 'drill', i).opts?.all.map((a) => a.text) ?? []),
  );
  const long = await page.evaluate(
    (all) => {
      const el = document.querySelector<HTMLElement>('.ask-choice-text');
      if (!el) throw new Error('no answer');
      return all.filter((text) => {
        el.textContent = text;
        const r = document.createRange();
        r.selectNodeContents(el);
        return new Set([...r.getClientRects()].map((x) => Math.round(x.top))).size > 3;
      });
    },
    [...new Set(reasons)],
  );
  expect(long).toEqual([]);
});

test('the words are measured again once the fonts arrive', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 667 });
  let release!: () => void;
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route(/\.woff2$/, async (route) => {
    await held;
    await route.continue();
  });
  await page.goto('./#/learn/scan/practice', { waitUntil: 'domcontentloaded' });
  const said = page.locator('.ask-words').first();
  await expect(said).toBeVisible();
  // stands in for a stale measurement
  await said.evaluate((el) => {
    el.style.fontSize = '1px';
  });
  release();
  await page.evaluate(() => document.fonts.ready);
  await expect.poll(() => said.evaluate((el) => parseFloat(getComputedStyle(el).fontSize))).toBeGreaterThanOrEqual(21);
  expect((await layout(page)).off).toEqual([]);
});
