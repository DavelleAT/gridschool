// The lesson player (engine/steps): every step of every lesson fits at every size, push to see, and where someone left off.
import { expect, test, type Page } from '@playwright/test';
import { IDS, stepLesson, wrongTap, yourSquares, type Technique } from '../src/engine';
import type { SaveV1 } from '../src/save/types';

const SIZES = [
  [320, 568],
  [375, 667],
  [402, 714],
  [402, 874],
  [768, 1024],
  [1280, 800],
  [874, 402],
] as const;

async function open(
  page: Page,
  route: string,
  mutate?: (s: SaveV1) => void,
  motion: 'reduce' | 'no-preference' = 'reduce',
) {
  await page.emulateMedia({ reducedMotion: motion });
  await page.goto('./');
  await page.waitForFunction(() => !!localStorage.getItem('gsnext.save'));
  const s = JSON.parse(await page.evaluate(() => localStorage.getItem('gsnext.save') ?? '')) as SaveV1;
  s.app.welcomed = true;
  mutate?.(s);
  s.rev += 1;
  await page.evaluate((json) => {
    localStorage.setItem('gsnext.save', json);
  }, JSON.stringify(s));
  await page.goto('about:blank');
  await page.goto('./#/' + route);
}
const readSave = async (page: Page) =>
  JSON.parse(await page.evaluate(() => localStorage.getItem('gsnext.save') ?? '')) as SaveV1;
const at =
  (id: string, lesson = 'xwing') =>
  (s: SaveV1) => {
    s.learn.lessons[lesson] = { watchStep: id } as never;
  };
const name = (page: Page) => page.locator('.teach-words h2');
const next = (page: Page) => page.locator('[data-lesson-key="main"]');
/** The two numbers, by the row each is in now. */
const rows = async (page: Page) =>
  (await page.locator('.push-num').evaluateAll((b) => b.map((x) => x.getAttribute('aria-label') ?? ''))).map((l) =>
    Number(/is in row (\d)/.exec(l)?.[1]),
  );

/** Every lesson, and its number of steps (engine/steps/README.md). */
const STEPS = {
  scan: 11,
  notes: 10,
  elim: 10,
  nakedsingle: 8,
  hiddensingle: 14,
  corner: 14,
  center: 13,
  nakedsubset: 19,
  hiddensubset: 20,
  pointing: 18,
  boxline: 18,
  strong: 15,
  xwing: 20,
  skyscraper: 18,
  kite: 17,
  er: 17,
  colouring: 22,
  swordfish: 20,
  xywing: 16,
  xyzwing: 17,
  wwing: 16,
  together: 16,
};

for (const [lesson, count] of Object.entries(STEPS))
  for (const bigger of [false, true])
    test(`${lesson}${bigger ? ', Bigger text' : ''}: every step fits at every size, nothing cut, nothing moves`, async ({
      page,
    }, info) => {
      test.skip(info.project.name.endsWith('laptop'), 'sets its own sizes');
      // the longest lessons took 45 seconds on GitHub in WebKit
      test.setTimeout(120_000);
      await open(page, `learn/${lesson}/watch`, (s) => {
        s.settings.textSize = bigger ? 'bigger' : 'default';
      });
      await expect(name(page)).toBeVisible();
      await page.evaluate(() => document.fonts.ready);
      const total = await page.locator('.ui-steps i').count();
      expect(total).toBe(count);
      const bad: string[] = [];
      const tops = new Map<string, number>();
      // through every step at one size, then back again at the next
      let k = 1;
      for (const [w, h] of SIZES) {
        await page.setViewportSize({ width: w, height: h });
        const by = k === 1 ? 1 : -1;
        for (let n = 0; n < total; n++, k += by) {
          if (n) await page.keyboard.press(by > 0 ? 'ArrowRight' : 'ArrowLeft');
          await expect(page.locator('.ui-steps')).toHaveAttribute(
            'aria-label',
            `Step ${String(k)} of ${String(total)}`,
          );
          // the window's new size has been measured
          await page.evaluate(() => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok))));
          const m = await page.evaluate(() => {
            const r = (s: string) => {
              const b = document.querySelector(s)?.getBoundingClientRect();
              return b ? { t: b.top, b: b.bottom, l: b.left, r: b.right, w: b.width } : null;
            };
            const say = document.querySelector('.teach-say');
            // how far down each of the last two words of the explanation is
            const words: number[] = [];
            const p = document.querySelector('.teach-words p');
            const walk = p ? document.createTreeWalker(p, NodeFilter.SHOW_TEXT) : null;
            while (walk?.nextNode())
              for (const w of (walk.currentNode.textContent ?? '').matchAll(/[^\s.,:?]+/g)) {
                const range = document.createRange();
                range.setStart(walk.currentNode, w.index);
                range.setEnd(walk.currentNode, w.index + w[0].length);
                const b = range.getBoundingClientRect();
                words.push(b.top + b.height / 2);
              }
            return {
              lone: Math.abs((words.at(-1) ?? 0) - (words.at(-2) ?? 0)) > 8,
              h2: r('.teach-words h2'),
              p: r('.teach-words p'),
              say: r('.teach-say'),
              top: r('.ui-stage-top'),
              board: r('.stage-board'),
              foot: r('.teach-foot .ui-btn'),
              // the step squares, at their full size
              squares: [...document.querySelectorAll<HTMLElement>('.ui-steps i')].map((x) => ({
                t: x.offsetTop,
                w: x.offsetWidth,
                r: x.offsetLeft + x.offsetWidth,
              })),
              words: [...document.querySelectorAll('.teach-word')].map((x) => x.getBoundingClientRect().right),
              scrolls:
                document.documentElement.scrollHeight > innerHeight ||
                document.documentElement.scrollWidth > innerWidth ||
                (say?.scrollHeight ?? 0) > (say?.clientHeight ?? 0) + 1,
              small: parseFloat(getComputedStyle(document.querySelector('.teach-words') ?? document.body).fontSize),
            };
          });
          const where = `${String(w)}x${String(h)} step ${String(k)}`;
          if (!m.h2 || !m.p || !m.say || !m.top || !m.board || !m.foot) {
            bad.push(where + ': something is missing');
            continue;
          }
          const besides = m.board.r <= m.say.l + 1;
          if (m.h2.t < m.top.b - 1) bad.push(`${where}: the name is under the top bar`);
          if (m.p.b > (besides ? m.foot.t : m.board.t)) bad.push(`${where}: the words run past their area`);
          if (Math.max(m.p.r, m.h2.r, ...m.words) > w) bad.push(`${where}: words past the edge`);
          // held sideways, all nine rows from the top of the window, and the words beside them (D3)
          if (m.board.t < -0.5 || m.board.b > h + 0.5) bad.push(`${where}: a row of the board is off the screen`);
          if (w > h && (m.board.t > 20 || !besides)) bad.push(`${where}: the board isn’t at the top, beside the words`);
          if (new Set(m.squares.map((x) => x.t)).size > 1 || m.squares.some((x) => x.w < 8 || x.r > w))
            bad.push(`${where}: the step squares don’t fit on one line, 8px or more each`);
          if (m.foot.b > h || (!besides && m.board.b > m.foot.t)) bad.push(`${where}: Next isn’t whole`);
          if (m.board.w < 239.5) bad.push(`${where}: the board is only ${String(m.board.w)}`);
          if (m.small < (bigger ? 18 : 16)) bad.push(`${where}: ${String(m.small)}px words`);
          if (m.lone) bad.push(`${where}: the last word is alone on its line`);
          if (m.scrolls) bad.push(`${where}: something scrolls`);
          // each step's name, board and button stay where they were
          for (const [what, y] of [
            ['name', m.h2.t],
            ['board', m.board.t],
            ['Next', m.foot.t],
          ] as const) {
            const key = `${String(w)}x${String(h)} ${what}`;
            const was = tops.get(key);
            if (was === undefined) tops.set(key, y);
            else if (Math.abs(was - y) > 0.6) bad.push(`${where}: the ${what} moved ${String(y - was)}px`);
          }
        }
        k -= by;
      }
      expect(bad).toEqual([]);
    });

test('push to see: a drag moves both numbers and turns the words, and never the page or the step before', async ({
  page,
}) => {
  await open(page, 'learn/xwing/watch', at('first-way'), 'no-preference');
  await expect(name(page)).toHaveText('The first way');
  expect(await rows(page)).toEqual([2, 8]);
  const first = page.locator('.push-num').first();
  await page.waitForTimeout(600);
  const box = await first.boundingBox();
  const square = (await page.locator('.board-cell').first().boundingBox())?.width ?? 0;
  if (!box) throw new Error('no number');
  const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
  const drag = async (dx: number, dy: number, from = y) => {
    await page.mouse.move(x, from);
    await page.mouse.down();
    await page.mouse.move(x + dx / 2, from + dy / 2, { steps: 4 });
    await page.mouse.move(x + dx, from + dy, { steps: 4 });
    await page.mouse.up();
  };
  // less than a third of the way slides back
  await drag(0, square * 1.5);
  await expect(name(page)).toHaveText('The first way');
  expect(await rows(page)).toEqual([2, 8]);
  await page.waitForTimeout(700); // it has slid back under the pointer
  // sideways isn't a push, a tap or a swipe, though Safari sends a click for it
  await drag(-150 > -x ? -150 : -x + 4, 4);
  await page.waitForTimeout(100);
  await expect(name(page)).toHaveText('The first way');
  expect(await rows(page)).toEqual([2, 8]);
  // past a third finishes it, and the words are the other way's
  await drag(0, square * 3);
  await expect(name(page)).toHaveText('The second way');
  expect(await rows(page)).toEqual([8, 2]);
  await page.waitForTimeout(700);
  // and back up
  await drag(0, -square * 3, y + square * 6);
  await expect(name(page)).toHaveText('The first way');
  expect(await rows(page)).toEqual([2, 8]);
  expect(await page.evaluate(() => [scrollX, scrollY])).toEqual([0, 0]);
});

test('push to see: a finger that drags a number never swipes the lesson; one lost halfway puts it back', async ({
  page,
}) => {
  await open(page, 'learn/xwing/watch', at('same-result'));
  await expect(name(page)).toHaveText('Same result both ways');
  const before = await rows(page);
  const finger = (path: [string, number, number][]) =>
    page
      .locator('.push-num')
      .first()
      .evaluate((el, steps) => {
        const b = el.getBoundingClientRect();
        el.setPointerCapture = () => undefined;
        for (const [type, dx, dy] of steps)
          el.dispatchEvent(
            new PointerEvent(type, {
              bubbles: true,
              pointerId: 7,
              pointerType: 'touch',
              clientX: b.x + 10 + dx,
              clientY: b.y + 10 + dy,
            }),
          );
      }, path);
  await finger([
    ['pointerdown', 0, 0],
    ['pointermove', 160, 8],
    ['pointerup', 200, 10],
  ]);
  await expect(name(page)).toHaveText('Same result both ways');
  expect(await rows(page)).toEqual(before);
  await finger([
    ['pointerdown', 0, 0],
    ['pointermove', 0, 200],
    ['pointercancel', 0, 200],
  ]);
  expect(await rows(page)).toEqual(before);
  expect(
    await page
      .locator('.push-num')
      .first()
      .evaluate((e) => getComputedStyle(e).touchAction),
  ).toBe('none');
});

test('push to see: tap a number, tap the pink corner, and the keys; the words stay in step 10 and a line is read out', async ({
  page,
}) => {
  await open(page, 'learn/xwing/watch', at('first-way'));
  const [a, b] = [page.locator('.push-num').nth(0), page.locator('.push-num').nth(1)];
  await expect(page.locator('.push-way:visible')).toHaveCount(1); // "the 1 with the arrow"
  await expect(a).toHaveAttribute('aria-label', 'The 1 in column 2 is in row 2. Push it to row 8.');
  await expect(b).toHaveAttribute('aria-label', 'The 1 in column 8 is in row 8. Push it to row 2.');
  await a.click();
  await expect(name(page)).toHaveText('The second way');
  await expect(a).toHaveAttribute('aria-label', 'The 1 in column 2 is in row 8. Push it to row 2.');
  // the pink corner is where it can go: row 2, column 2
  await page.locator('.board-cell.is-open').click();
  await expect(name(page)).toHaveText('The first way');
  // Up and Down go to that end; Enter and Space swap. Focus stays on the number
  await a.focus();
  await page.keyboard.press('ArrowUp'); // already there
  await expect(name(page)).toHaveText('The first way');
  await page.keyboard.press('ArrowDown');
  await expect(name(page)).toHaveText('The second way');
  await expect(a).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(name(page)).toHaveText('The first way');
  await page.keyboard.press('Space');
  await expect(name(page)).toHaveText('The second way');
  // Next always works, however the numbers stand
  await next(page).click();
  await expect(name(page)).toHaveText('Same result both ways');
  // either can be pushed, so both have an arrow, each pointing the way it can go
  await expect(page.locator('.push-way:visible')).toHaveCount(2);
  const was = await rows(page);
  const arrows = await page.locator('.push-num').evaluateAll((all) =>
    all.map((e) => {
      const [n, a] = [e, e.querySelector('.push-way') ?? e].map((x) => x.getBoundingClientRect());
      return (a?.top ?? 0) > (n?.top ?? 0) ? 'down' : 'up';
    }),
  );
  expect(arrows).toEqual(was.map((r) => (r === 2 ? 'down' : 'up')));
  await b.click();
  await expect(name(page)).toHaveText('Same result both ways');
  expect(await rows(page)).toEqual([was[1], was[0]]);
  await expect(page.locator('#app-live')).toHaveText(
    'The 1s are in row 2, column 2, and row 8, column 8. Each row has one 1.',
  );
  await next(page).click();
  await expect(name(page)).toHaveText('Where the name comes from');
  await expect(page.locator('.push')).toHaveCount(0);
});

/** Each lesson with numbers to push: its first step about them, the two ways' names, and where the numbers are. */
const PUSHES = [
  ['xwing', 'first-way', 'The first way', 'The second way', ['row 2', 'row 8'], ['row 8', 'row 2']],
  ['strong', 'first-end', 'Say this end is 8', 'Say it isn’t 8', ['column 2'], ['column 7']],
  [
    'swordfish',
    'first-filling',
    'The first way',
    'The second way',
    ['row 2', 'row 8', 'row 5'],
    ['row 8', 'row 5', 'row 2'],
  ],
] as const;
const places = async (page: Page) =>
  (await page.locator('.push-num').evaluateAll((b) => b.map((x) => x.getAttribute('aria-label') ?? ''))).map(
    (l) => / is in (\w+ \d)\./.exec(l)?.[1],
  );

for (const [lesson, id, first, second, one, two] of PUSHES)
  test(`push to see, ${lesson}: a real finger pushes there and back, and never the page or the step`, async ({
    page,
  }, info) => {
    test.skip(!info.project.name.startsWith('chromium-phone'), 'real touches need Chrome’s own protocol, and a phone');
    test.setTimeout(60_000);
    const cdp = await page.context().newCDPSession(page);
    for (const [width, height] of [
      [320, 568],
      [402, 874],
    ] as const) {
      await page.setViewportSize({ width, height });
      await open(page, `learn/${lesson}/watch`, at(id, lesson), 'no-preference');
      await expect(name(page)).toHaveText(first);
      const square = (await page.locator('.board-cell').first().boundingBox())?.width ?? 0;
      const across = lesson === 'strong';
      /** along the number's line, in squares, then sideways to it */
      const finger = async (by: number, off = 0, cancel = false) => {
        // the number has come to rest
        await page
          .locator('.push-num')
          .first()
          .evaluate((e) => Promise.all(e.getAnimations().map((x) => x.finished)));
        const b = await page.locator('.push-num').first().boundingBox();
        if (!b) throw new Error('no number');
        const [x, y] = [b.x + b.width / 2, b.y + b.height / 2];
        const point = (k: number) => {
          const [a, o] = [(by * square * k) / 8, (off * square * k) / 8];
          return [{ x: x + (across ? a : o), y: y + (across ? o : a) }];
        };
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: point(0) });
        for (let k = 1; k <= 8; k++)
          await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: point(k) });
        await cdp.send('Input.dispatchTouchEvent', { type: cancel ? 'touchCancel' : 'touchEnd', touchPoints: [] });
        await page.waitForTimeout(60); // a click would have come by now
        expect(await page.evaluate(() => [scrollX, scrollY, visualViewport?.offsetTop])).toEqual([0, 0, 0]);
      };
      await finger(1); // not far enough: it slides back
      await expect(name(page)).toHaveText(first);
      await finger(0, 4); // across its line isn't a push, a tap or a swipe
      await expect(name(page)).toHaveText(first);
      expect(await places(page)).toEqual(one);
      await finger(4, 1, true); // the phone takes the finger away halfway
      expect(await places(page)).toEqual(one);
      await finger(4, 1);
      await expect(name(page)).toHaveText(second);
      expect(await places(page)).toEqual(two);
      await finger(-4, 1);
      await expect(name(page)).toHaveText(first);
      expect(await places(page)).toEqual(one);
      // a tap does it too
      await page.locator('.push-num').first().tap();
      await expect(name(page)).toHaveText(second);
      expect(await places(page)).toEqual(two);
    }
  });

test('Strong links: push the 8 with the mouse, the keys, or a tap on its other end; the one left behind is struck', async ({
  page,
}) => {
  await open(page, 'learn/strong/watch', at('first-end', 'strong'), 'no-preference');
  const eight = page.locator('.push-num');
  await expect(eight).toHaveCount(1);
  await expect(page.locator('.push')).toHaveAttribute('aria-label', 'One number you can push');
  await expect(eight).toHaveAttribute('aria-label', 'The 8 in row 2 is in column 2. Push it to column 7.');
  const struck = page.locator('.board-cell:has(.n-cut)');
  await expect(struck).toHaveAttribute('data-i', '15');
  await expect(struck).toHaveAttribute('aria-label', /ruled out/);
  await page.waitForTimeout(600);
  const [box, end] = [await eight.boundingBox(), await struck.boundingBox()];
  if (!box || !end) throw new Error('no 8');
  const y = box.y + box.height / 2;
  await page.mouse.move(box.x + box.width / 2, y);
  await page.mouse.down();
  await page.mouse.move(end.x + end.width / 2, y + 6, { steps: 6 });
  // it goes along the row only, as far as its other end, and nothing is struck while it moves
  const held = await eight.boundingBox();
  expect(Math.abs((held?.y ?? 0) - box.y)).toBeLessThan(1);
  expect(Math.abs((held?.x ?? 0) + (held?.width ?? 0) / 2 - (end.x + end.width / 2))).toBeLessThan(3);
  await expect.poll(() => struck.locator('.n-cut').evaluate((e) => getComputedStyle(e, '::after').opacity)).toBe('0');
  await page.mouse.up();
  await expect(name(page)).toHaveText('Say it isn’t 8');
  await expect(struck).toHaveAttribute('data-i', '10');
  await expect(eight).toHaveAttribute('aria-label', 'The 8 in row 2 is in column 7. Push it to column 2.');
  // the arrow points the way it can go
  const [n, way] = [await eight.boundingBox(), await page.locator('.push-way').boundingBox()];
  expect(way?.x).toBeLessThan(n?.x ?? 0);
  // a tap on the struck end brings it back
  await struck.click();
  await expect(name(page)).toHaveText('Say this end is 8');
  // the keys: along its row to the other end, then on to the next step, as anywhere else in a lesson
  await eight.focus();
  await page.keyboard.press('ArrowRight');
  await expect(name(page)).toHaveText('Say it isn’t 8');
  await expect(eight).toBeFocused();
  await page.keyboard.press('ArrowLeft');
  await expect(name(page)).toHaveText('Say this end is 8');
  for (const key of ['Enter', 'Space']) await page.keyboard.press(key);
  await expect(name(page)).toHaveText('Say this end is 8');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  await expect(name(page)).toHaveText('One of them has to be 8');
  await expect(page.locator('.push')).toHaveCount(0);
  // Next and Back work without pushing
  await page.getByRole('button', { name: 'Back', exact: true }).click();
  await page.getByRole('button', { name: 'Back', exact: true }).click();
  await expect(name(page)).toHaveText('Say this end is 8');
  await expect(struck).toHaveAttribute('data-i', '15');
  await next(page).click();
  await expect(name(page)).toHaveText('Say it isn’t 8');
  await expect(struck).toHaveAttribute('data-i', '10');
  expect(await page.evaluate(() => [scrollX, scrollY])).toEqual([0, 0]);
});

test('Swordfish: push any of the three 7s and the other two go with it; one square is pink, two are struck', async ({
  page,
}) => {
  await open(page, 'learn/swordfish/watch', at('first-filling', 'swordfish'));
  await expect(page.locator('.push')).toHaveAttribute('aria-label', 'Three numbers you can push');
  await expect(page.locator('.push-way:visible')).toHaveCount(1); // "the 7 with the arrow"
  const sevens = page.locator('.push-num');
  await expect(sevens.nth(1)).toHaveAttribute('aria-label', 'The 7 in column 5 is in row 8. Push it to row 5.');
  await expect(page.locator('.board-cell.is-open')).toHaveAttribute('data-i', '64');
  await expect(page.locator('.board-cell:has(.n-cut)')).toHaveCount(2);
  await sevens.nth(1).focus();
  await page.keyboard.press('ArrowDown'); // already there
  await expect(name(page)).toHaveText('The first way');
  await page.keyboard.press('ArrowUp');
  await expect(name(page)).toHaveText('The second way');
  expect(await places(page)).toEqual(['row 8', 'row 5', 'row 2']);
  await expect(sevens.nth(1)).toBeFocused();
  await expect(page.locator('.board-cell.is-open')).toHaveAttribute('data-i', '67');
  await page.locator('.board-cell.is-open').click();
  await expect(name(page)).toHaveText('The first way');
  await sevens.nth(2).click();
  await expect(name(page)).toHaveText('The second way');
  await next(page).click();
  await expect(name(page)).toHaveText('Try a different square');
  await expect(page.locator('.push')).toHaveCount(0);
});

test('X-Wing step 13: the two 1s that break the rule are black squares and say so', async ({ page }) => {
  await open(page, 'learn/xwing/watch', at('breaks-a-rule'));
  await expect(name(page)).toHaveText('That breaks a rule');
  const wrong = page.locator('.board-cell.is-wrong');
  await expect(wrong).toHaveCount(2);
  for (const cell of await wrong.all()) {
    await expect(cell).toHaveAttribute('aria-label', /breaks a rule/);
    const look = await cell.evaluate((e) => {
      const digit = e.querySelector('.board-digit') ?? e;
      return [
        getComputedStyle(digit, '::after').content,
        getComputedStyle(e, '::after').backgroundColor,
        getComputedStyle(digit).color,
      ];
    });
    expect(look[0]).toBe('none');
    expect(look[1]).not.toBe(look[2]);
  }
});

for (const theme of ['light', 'dark'] as const)
  test(`${theme}: a green word and an outlined word are filled differently, not only outlined`, async ({ page }) => {
    await open(page, 'learn/wwing/watch', (s) => {
      at('wings-see-ends', 'wwing')(s);
      s.settings.theme = theme;
    });
    await expect(name(page)).toHaveText('Each end sees a wing');
    // how bright each word's fill is: told apart without seeing the colors
    const [end = 0, wing = 0] = await page.evaluate(() => {
      const ctx = document.createElement('canvas').getContext('2d');
      return ['line', 'lit'].map((kind) => {
        const word = document.querySelector('.teach-word-' + kind);
        const field = document.querySelector('.teach-field');
        if (!ctx || !word || !field) throw new Error('no word');
        for (const e of [field, word]) {
          ctx.fillStyle = getComputedStyle(e).backgroundColor;
          ctx.fillRect(0, 0, 1, 1);
        }
        const [r = 0, g = 0, b = 0] = [...ctx.getImageData(0, 0, 1, 1).data].map((v) => (v / 255) ** 2.2);
        return 0.2126 * r + 0.7152 * g + 0.0722 * b;
      });
    });
    expect((Math.max(end, wing) + 0.05) / (Math.min(end, wing) + 0.05)).toBeGreaterThan(1.8);
  });

test('push to see: a thumb-sized touch area on the smallest phone', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await open(page, 'learn/xwing/watch', at('first-way'));
  const size = await page
    .locator('.push-num')
    .first()
    .evaluate((e) => [getComputedStyle(e, '::before').width, getComputedStyle(e, '::before').height].map(parseFloat));
  for (const s of size) expect(s).toBeGreaterThanOrEqual(51.5);
});

test('Scanning step 5: the right square moves on, a wrong one doesn’t, and Show me does it for you', async ({
  page,
}) => {
  await open(page, 'learn/scan/watch', (s) => {
    s.learn.lessons.scan = { watchStep: 'only-square', watchFrame: 4 } as never;
  });
  await expect(name(page)).toHaveText('One square left');
  await expect(next(page)).toHaveText('Show me');
  await page.locator('.board-cell[data-i="58"]').click();
  await expect(name(page)).toHaveText('One square left');
  await page.locator('.board-cell[data-i="77"]').click();
  await expect(name(page)).toHaveText('The 3 goes here');
  await page.getByRole('button', { name: 'Back', exact: true }).click();
  await next(page).click();
  await expect(name(page)).toHaveText('The 3 goes here');
  await expect(page.locator('.board-cell[data-i="77"]')).toHaveText('3');
});

for (const lesson of [
  'hiddensingle',
  'elim',
  'nakedsubset',
  'hiddensubset',
  'pointing',
  'boxline',
  'xwing',
  'skyscraper',
  'kite',
  'colouring',
  'swordfish',
  'xywing',
])
  for (const bigger of [false, true])
    test(`your move, ${lesson}${bigger ? ', Bigger text' : ''}: every reason fits, nothing moves, and it’s done in any order`, async ({
      page,
    }, info) => {
      test.skip(info.project.name.endsWith('laptop'), 'sets its own sizes');
      test.setTimeout(60_000);
      const steps = await stepLesson(IDS.indexOf(lesson) as Technique);
      const at0 = steps.steps.findIndex((s) => s.yours);
      const step = steps.steps[at0];
      if (!step) throw new Error('no step');
      // the first square of each reason
      const reasons = new Map<string, number>();
      for (let i = 0; i < 81; i++) {
        const why = wrongTap(steps, step, i)?.why;
        if (why && !reasons.has(why)) reasons.set(why, i);
      }
      const right = yourSquares(steps, step).reverse();
      const words = page.locator('.teach-words p');
      const square = (i: number) => page.locator(`.board-cell[data-i="${String(i)}"]`);
      const plain = (p: string) => p.replace(/\{\w+\|([^}]+)\}/g, '$1');
      const heard = async () => (await words.innerText()).replace(/\s+/g, ' ').replace(/\u2060/g, '');
      for (const [w, h, home] of [
        [320, 568, 0],
        [375, 667, 0],
        [402, 812, 34],
        [874, 402, 0],
        [1280, 800, 0],
      ] as const) {
        await page.setViewportSize({ width: w, height: h });
        await open(page, `learn/${lesson}/watch`, (s) => {
          at('your-move', lesson)(s);
          s.settings.textSize = bigger ? 'bigger' : 'default';
        });
        await page.evaluate((b) => {
          document.documentElement.style.setProperty('--safe-b', `${String(b)}px`);
        }, home);
        await page.evaluate(() => {
          window.dispatchEvent(new Event('resize'));
        });
        await expect(name(page)).toHaveText('Your move');
        await page.evaluate(() => document.fonts.ready);
        await expect(page.locator('.teach-probe')).toHaveCount(0);
        const places = () =>
          page.evaluate(() =>
            ['.teach-words h2', '.stage-board', '.teach-foot .ui-btn'].map((q) => {
              const b = document.querySelector(q)?.getBoundingClientRect();
              return [q, Math.round(b?.top ?? -1), q.includes('board') ? Math.round(b?.width ?? -1) : 0];
            }),
          );
        const was = await places();
        const where = `${String(w)}x${String(h)}`;
        const fits = async (what: string) => {
          expect(await places(), `${where} ${what}: moved`).toEqual(was);
          const cut = await page.evaluate(() => {
            const say = document.querySelector('.teach-say');
            const p = document.querySelector('.teach-words p')?.getBoundingClientRect();
            const area = say?.getBoundingClientRect();
            return (
              (say?.scrollHeight ?? 0) > (say?.clientHeight ?? 0) + 1 ||
              (p?.bottom ?? 0) > (area?.bottom ?? 0) + 1 ||
              document.documentElement.scrollWidth > innerWidth ||
              document.documentElement.scrollHeight > innerHeight
            );
          });
          expect(cut, `${where} ${what}: cut off`).toBe(false);
        };
        await expect(next(page)).toHaveText('Next');
        await fits('the question');
        for (const [why, i] of reasons) {
          await square(i).click();
          expect(await heard(), why).toBe(plain(wrongTap(steps, step, i)?.p ?? ''));
          await fits(why);
        }
        // a wrong tap in between takes nothing back
        for (const [k, i] of right.entries()) {
          await square(i).click();
          if (k < right.length - 1) expect(await heard()).toBe(plain(step.p));
          else await expect(name(page)).toHaveText('Right.');
          if (step.yours?.cut) await expect(page.locator('.board-cell:has(.n-cut)')).toHaveCount(k + 1);
        }
        expect(await heard()).toBe(plain(step.yours?.right ?? ''));
        await fits('the last line');
        // done is done: another tap changes nothing, Next goes on, and Back shows it as it was left
        await square([...reasons.values()][0] ?? 0).click();
        await expect(name(page)).toHaveText('Right.');
        await next(page).click();
        await expect(name(page)).toHaveText(steps.steps[at0 + 1]?.h ?? '');
        await page.getByRole('button', { name: 'Back', exact: true }).click();
        await expect(name(page)).toHaveText('Right.');
      }
    });

test('your move: Next and Back work before a tap, after a wrong one and halfway; the place is saved', async ({
  page,
}) => {
  await open(page, 'learn/skyscraper/watch', at('breaks-a-rule', 'skyscraper'));
  await next(page).click();
  await expect(name(page)).toHaveText('Your move');
  await next(page).click();
  await expect(name(page)).toHaveText('The erase zone');
  const back = page.getByRole('button', { name: 'Back', exact: true });
  await back.click();
  // a wrong tap: its reason is gone on coming back, and a right one stays
  await page.locator('.board-cell[data-i="1"]').click();
  await expect(page.locator('.teach-words p')).toContainText('part of the Skyscraper');
  await page.locator('.board-cell[data-i="18"]').click();
  await page.locator('.board-cell[data-i="0"]').click();
  await expect(page.locator('.teach-words p')).toContainText('only one roof');
  await next(page).click();
  await expect(name(page)).toHaveText('The erase zone');
  await back.click();
  await expect(page.locator('.teach-words p')).toContainText('Which other squares');
  await expect(page.locator('.board-cell:has(.n-cut)')).toHaveCount(1);
  await expect.poll(async () => (await readSave(page)).learn.lessons.skyscraper?.watchStep).toBe('your-move');
  await page.reload();
  await expect(name(page)).toHaveText('Your move');
  // the keys: Enter on a square taps it
  await page.locator('.board-cell[data-i="20"]').focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('.board-cell[data-i="20"] .n-cut')).toHaveCount(1);
  await expect(page.locator('#app-live')).toHaveText('Ruled out.');
});

test('someone halfway through the old X-Wing lands on the step that teaches the same idea', async ({ page }) => {
  for (const [saved, now] of [
    [{ watchStep: 'second-filling', watchFrame: 5 }, 'A 1 in each base column'],
    [{ watchStep: 'erase', watchFrame: 10 }, 'Erase four notes'],
    [{ watchFrame: 7 }, 'A 1 in each base column'],
  ] as const) {
    await open(page, 'learn/xwing', (s) => {
      s.learn.lessons.xwing = { seen: true, stage: 'learn', ...saved } as never;
    });
    await expect(name(page)).toHaveText(now);
  }
  // reading on saves the new step, and the end marks Watch done
  const steps = await page.locator('.ui-steps i').count();
  for (let k = 6; k < steps; k++) await next(page).click();
  await expect(next(page)).toHaveText('Find an X-Wing');
  await expect.poll(async () => (await readSave(page)).learn.lessons.xwing?.learned).toBe(true);
  expect((await readSave(page)).learn.lessons.xwing?.watchStep).toBe('in-short');
  await next(page).click();
  await expect(page).toHaveURL(/#\/learn\/xwing\/practice$/);
});

test('every lesson is in STEPS, so none goes unchecked here', () => {
  expect(Object.keys(STEPS).sort()).toEqual([...IDS].sort());
});

// one test per lesson: a loop over all of them in one test runs out of time as lessons are added
for (const [lesson, count] of Object.entries(STEPS))
  test(`${lesson}: never more than two pairs of eyes, on any step`, async ({ page }) => {
    await open(page, `learn/${lesson}/watch`);
    await expect(name(page)).toBeVisible();
    await expect(page.locator('.ui-steps i')).toHaveCount(count);
    for (let k = 1; k <= count; k++) {
      expect(await page.locator('.board-eyes').count(), `${lesson} step ${String(k)}`).toBeLessThanOrEqual(2);
      if (k < count) await next(page).click();
    }
  });

for (const lesson of ['strong', 'skyscraper', 'kite', 'er', 'wwing', 'xwing'] as const)
  test(`${lesson}: a strong link’s line runs behind every number and note, and over the squares and their fills`, async ({
    page,
  }) => {
    await open(page, `learn/${lesson}/watch`);
    await expect(name(page)).toBeVisible();
    // so what's drawn at a point can be asked for, top layer first
    await page.addStyleTag({ content: '.board *, .teach-line { pointer-events: auto !important; }' });
    const bad: string[] = [];
    let passed = 0;
    for (let k = 1; k <= STEPS[lesson]; k++) {
      await expect(page.locator('.ui-steps')).toHaveAttribute(
        'aria-label',
        `Step ${String(k)} of ${String(STEPS[lesson])}`,
      );
      const { wrong, over } = await page.evaluate(() => {
        const wrong = new Set<string>();
        let over = 0;
        for (const line of document.querySelectorAll<SVGPathElement>('.is-tie .teach-line')) {
          const m = line.getScreenCTM();
          if (!m) continue;
          // not its very ends, which touch the squares it joins
          for (let u = 0.04; u <= 0.96; u += 0.01) {
            const p = line.getPointAtLength(line.getTotalLength() * u).matrixTransform(m);
            const stack = document.elementsFromPoint(p.x, p.y);
            const at = stack.indexOf(line);
            if (at < 0) wrong.add('the line isn’t there');
            for (const [z, e] of stack.entries()) {
              if (e.matches('.board-digit, .board-notes i, .board-big-note i, .board-marks b') && e.textContent) {
                over++;
                if (z > at) wrong.add(`it covers a ${e.textContent}`);
              } else if (z < at && e.matches('.board-cell, .board-beam:not(.is-outline), .board-box'))
                wrong.add(`it’s under ${e.className}`);
            }
          }
        }
        return { wrong: [...wrong], over };
      });
      passed += over;
      bad.push(...wrong.map((w) => `step ${String(k)}: ${w}`));
      if (k < STEPS[lesson]) await page.keyboard.press('ArrowRight');
    }
    expect(bad).toEqual([]);
    // it does pass numbers, so the order was checked
    expect(passed).toBeGreaterThan(0);
  });
