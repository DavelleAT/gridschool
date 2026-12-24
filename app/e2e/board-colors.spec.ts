import { devBase } from './ports';
// Board colors, computed (owner, 12/9: "check colors visibility, lines in grids visible, colors work"). On the kit's
// board, in light and dark, every square the app draws, on the plain board and on a beam, with everything that can be
// written in it (a given number, yours, full notes and their marked kinds, corner and center notes):
// - text reaches 4.5:1 against what it sits on (3:1 for the big numbers); a number a hint steps back from is still 3:1;
// - box lines are 3px and clearly stronger than the thin lines, 3:1 against the board by day;
// - thin lines are the drawing's soft ones (owner, 12/24). When the phone asks for more contrast they reach 3:1 too.
// Faded on purpose, and so left out: a note crossed out as gone (n-gone).
import { expect, test } from '@playwright/test';

test.skip(
  ({ browserName, viewport }) => browserName !== 'chromium' || (viewport?.width ?? 0) !== 402,
  'colors are the same in every engine and size: once',
);

/** A square's states in a puzzle, and whether they hold a number, notes or both. */
const STATES = {
  number: [
    'is-lit',
    'is-awake',
    'is-same',
    'is-wrong',
    'is-sel is-wrong',
    'is-sel is-lit',
    'is-sel is-awake',
    'm-quiet',
  ],
  notes: ['is-sel is-open', 'm-alone', 'm-circle', 'm-diamond'],
  both: ['', 'is-peer'],
} as const;
/** The lessons' marks. */
const MARKS = [
  'm-area',
  'm-ruledout',
  'm-key',
  'm-gap',
  'm-right',
  'm-answer',
  'm-row',
  'm-col',
  'm-row m-col',
  'm-box',
  'm-shade',
  'm-picked',
  'm-bad',
  'm-miss',
  'm-blue',
  'm-orange',
  'is-peer m-key',
  'm-shade m-key',
] as const;

const full = (cls: string) => `<span class="board-notes"><i class="${cls}">1</i><i>2</i><i>8</i></span>`;
const center = (cls: string) =>
  `<span class="board-marks"><span class="board-center"><b class="${cls}">1</b><b>8</b></span></span>`;
const NUMBERS: Record<string, { cls?: string; html: string }> = {
  given: { html: '<span class="board-digit">5</span>' },
  yours: { cls: 'is-user', html: '<span class="board-digit">5</span>' },
};
const NOTES: Record<string, { cls?: string; html: string }> = {
  notes: { html: full('') },
  'note seen': { html: full('n-seen') },
  'note cut': { html: full('n-cut') },
  center: { html: center('') },
  'center seen': { html: center('n-seen') },
  corner: {
    html: '<span class="board-marks"><span class="board-corner board-corner-top"><b>1</b></span></span>',
  },
};
/** Notes only a lesson marks. */
const LESSON_NOTES: Record<string, { cls?: string; html: string }> = Object.fromEntries(
  ['n-red', 'n-marked', 'n-bad', 'n-hi', 'n-missing', 'n-link'].map((n) => [n, { html: full(n) }]),
);

for (const theme of ['light', 'dark'] as const)
  for (const more of [false, true])
    test(`board colors, ${theme}${more ? ', more contrast' : ''}: every text and line`, async ({ page }) => {
      await page.emulateMedia({ contrast: more ? 'more' : 'no-preference' });
      await page.goto(`${devBase}?ui&theme=${theme}&motion=off`);
      await page.waitForSelector('.board .board-cell');
      const cases = [
        ...[...STATES.number, ...STATES.both].flatMap((f) => Object.entries(NUMBERS).map(([w, t]) => ({ f, w, ...t }))),
        ...[...STATES.notes, ...STATES.both].flatMap((f) => Object.entries(NOTES).map(([w, t]) => ({ f, w, ...t }))),
        ...MARKS.flatMap((f) =>
          Object.entries({ ...NUMBERS, ...NOTES, ...LESSON_NOTES }).map(([w, t]) => ({ f, w, ...t })),
        ),
      ];
      const got = await page.evaluate(
        ({ cases, theme }) => {
          type C = [number, number, number, number];
          const ctx = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
          const parse = (c: string): C => {
            if (!ctx) throw new Error('no canvas');
            ctx.clearRect(0, 0, 1, 1);
            ctx.fillStyle = c;
            ctx.fillRect(0, 0, 1, 1);
            const [r = 0, g = 0, b = 0, a = 0] = ctx.getImageData(0, 0, 1, 1).data;
            return [r, g, b, a / 255];
          };
          const over = (top: C, base: C): C => {
            const mix = (k: 0 | 1 | 2) => top[k] * top[3] + base[k] * (1 - top[3]);
            return [mix(0), mix(1), mix(2), 1];
          };
          const lum = ([r, g, b]: C) => {
            const f = (v: number) => (v / 255 <= 0.03928 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4);
            return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
          };
          const ratio = (a: C, b: C) => (Math.max(lum(a), lum(b)) + 0.05) / (Math.min(lum(a), lum(b)) + 0.05);
          const src = [...document.querySelectorAll('.board')].find(
            (b) => b.querySelectorAll('.board-cell').length === 81,
          );
          if (!src) throw new Error('no board');
          const board = src.cloneNode(true) as HTMLElement;
          board.className = 'board';
          board.style.width = '402px';
          const wrap = document.createElement('div');
          // the colors each square ends at: nothing grows, fades or breathes in this copy
          const still = document.createElement('style');
          still.textContent =
            ':root .board-still *, :root .board-still *::before, :root .board-still *::after { transition: none !important; animation: none !important; }';
          wrap.className = 'board-still';
          wrap.dataset.theme = theme;
          wrap.append(still, board);
          document.body.append(wrap);
          const paint = (sel: string) => {
            const e = document.createElement('div');
            e.className = sel;
            board.append(e);
            const c = parse(getComputedStyle(e).backgroundColor);
            e.remove();
            return c;
          };
          const cellBg = paint('board-box'),
            beam = paint('board-beam'),
            rule = parse(getComputedStyle(board).backgroundColor);
          const cell = board.querySelectorAll<HTMLElement>('.board-cell')[10]; // row 2, column 2
          if (!cell) throw new Error('no square');
          const out: { at: string; ratio: number; need: number }[] = [];
          for (const { f, w, cls, html } of cases)
            for (const under of ['board', 'beam'] as const) {
              cell.className = ['board-cell', f, cls ?? ''].join(' ');
              cell.innerHTML = html;
              let bg = over(parse(getComputedStyle(cell).backgroundColor), under === 'beam' ? beam : cellBg);
              const fill = getComputedStyle(cell, '::after');
              if (fill.content !== 'none') bg = over(parse(fill.backgroundColor), bg);
              for (const el of cell.querySelectorAll<HTMLElement>('.board-digit, .board-notes i, .board-marks b')) {
                const cs = getComputedStyle(el);
                // Coloring draws the diamond on a separate layer behind the unclipped number
                const back = getComputedStyle(el, '::before');
                let on = over(parse(cs.backgroundColor), bg);
                if (back.content !== 'none') on = over(parse(back.backgroundColor), on);
                let o = 1;
                for (let e: Element | null = el; e && e !== cell; e = e.parentElement)
                  o *= Number(getComputedStyle(e).opacity);
                const ink = parse(cs.color);
                const big = parseFloat(cs.fontSize) >= 24;
                out.push({
                  at: `${f || 'plain'} | ${w}${el.className && !el.matches('.board-digit') ? '' : ' (plain)'} | on the ${under}`,
                  ratio: ratio(over([ink[0], ink[1], ink[2], ink[3] * o], on), on),
                  need: big ? 3 : 4.5,
                });
              }
            }
          cell.className = 'board-cell';
          cell.innerHTML = '';
          const cs = getComputedStyle(cell);
          const thin = parse(cs.borderRightColor);
          const token = (name: string) => {
            cell.style.color = `var(${name})`;
            return parse(getComputedStyle(cell).color);
          };
          const lines = {
            width: cs.borderRightWidth,
            gap: (board.getBoundingClientRect().width - 9 * cell.getBoundingClientRect().width) / 2,
            thin,
            line: token('--line'),
            darker: token('--ink-2'),
            thinOnBoard: ratio(thin, cellBg),
            box: ratio(rule, cellBg),
            boxOnThin: ratio(rule, thin),
          };
          wrap.remove();
          return { out, lines };
        },
        { cases, theme },
      );
      expect(got.out.length).toBeGreaterThan(400);
      expect(
        got.out
          .filter((r) => r.ratio < r.need - 0.005)
          .map((r) => `${r.at} | ${r.ratio.toFixed(2)} < ${String(r.need)}`),
      ).toEqual([]);
      const { lines } = got;
      expect(lines.width).toBe('1px');
      // box lines are three times as wide; the night board's are its dark ground showing through (the drawing's), and
      // 3:1 as soon as the phone asks
      expect(lines.gap, 'a box line’s width').toBeCloseTo(3, 0);
      expect(lines.box, 'a box line on the board').toBeGreaterThanOrEqual(theme === 'light' || more ? 3 : 1.4);
      expect(lines.boxOnThin, 'a box line against a thin line').toBeGreaterThanOrEqual(1.5);
      expect(lines.thin).toEqual(more ? lines.darker : lines.line);
      if (more) expect(lines.thinOnBoard, 'a thin line on the board').toBeGreaterThanOrEqual(3);
      else expect(lines.thinOnBoard, 'a thin line still shows').toBeGreaterThanOrEqual(1.4);
    });

// re-check N8 and N10: the square a step asks about and a hint's target are easy to find on the board in both themes: a
// pink ring that reaches 3:1 on it
for (const theme of ['light', 'dark'] as const)
  test(`${theme}: the asked-about square and a hint’s target stand out on the board`, async ({ page }) => {
    await page.goto(`${devBase}?ui&theme=${theme}&motion=off`);
    await page.locator('.board').first().waitFor();
    const r = await page.evaluate((theme) => {
      const board = document.querySelector(`.gal-pane[data-theme="${theme}"] .board`);
      if (!board) return null;
      const nums = (s: string) => (s.match(/[\d.]+/g) ?? []).map(Number);
      const lum = (c: number[]) => {
        const f = (v: number) => {
          const s = v / 255;
          return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
        };
        return 0.2126 * f(c[0] ?? 0) + 0.7152 * f(c[1] ?? 0) + 0.0722 * f(c[2] ?? 0);
      };
      const ratio = (a: number[], b: number[]) => {
        const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
        return ((x ?? 0) + 0.05) / ((y ?? 0) + 0.05);
      };
      const ring = (cls: string) => {
        const c = document.createElement('div');
        c.className = 'board-cell ' + cls;
        board.append(c);
        const sh = getComputedStyle(c).boxShadow;
        c.remove();
        // "rgb(r, g, b) 0px 0px 0px 2px inset"
        return { rgb: nums(sh).slice(0, 3), width: /0px 0px 0px ([\d.]+)px inset/.exec(sh)?.[1] ?? '0' };
      };
      const bg = nums(getComputedStyle(board).backgroundColor);
      const gap = ring('m-gap');
      const key = ring('m-key');
      return {
        gap: ratio(gap.rgb, bg),
        gapW: gap.width,
        gapRGB: gap.rgb,
        key: ratio(key.rgb, bg),
        keyW: key.width,
        keyRGB: key.rgb,
      };
    }, theme);
    expect(r).not.toBeNull();
    if (!r) return;
    expect(r.gapW, 'the selection’s 2.5px ring on the asked-about square').toBe('2.5');
    expect(r.keyW, 'a 2px ring on the target').toBe('2');
    expect(r.gap, 'the ring on the board').toBeGreaterThanOrEqual(3);
    expect(r.key, 'the ring on the board').toBeGreaterThanOrEqual(3);
    const pink = theme === 'light' ? [224, 17, 107] : [255, 125, 178];
    expect(r.gapRGB).toEqual(pink);
    expect(r.keyRGB).toEqual(pink);
  });

// C8: Full notes' feedback says "(marked)" about a number in the shaded row, column or box; the shade painted over
// it, so nothing looked marked. A key square keeps its own fill in a shaded area, in both themes.
test('a key square in a shaded area keeps its own fill (C8)', async ({ page }) => {
  await page.goto(devBase + '?ui&motion=off');
  await page.locator('.board').first().waitFor();
  for (const theme of ['light', 'dark'] as const) {
    const r = await page.evaluate((theme) => {
      const board = document.querySelector(`.gal-pane[data-theme="${theme}"] .board`);
      if (!board) return null;
      const fill = (cls: string) => {
        const c = document.createElement('span');
        c.className = 'board-cell ' + cls;
        board.append(c);
        const bg = getComputedStyle(c).backgroundColor;
        c.remove();
        return bg;
      };
      return { key: fill('m-key'), both: fill('m-shade m-key'), shade: fill('m-shade') };
    }, theme);
    expect(r, theme).not.toBeNull();
    expect(r?.both, `${theme}: a key square in the shade`).toBe(r?.key);
    expect(r?.both, `${theme}: not the shade`).not.toBe(r?.shade);
  }
});

// D4: a marked square is soft pink, an area being looked along is light green, and a ruled-out square is hatched, so it
// reads as crossed off without color.
for (const theme of ['light', 'dark'] as const)
  test(`${theme}: key squares, areas and ruled-out squares (D4)`, async ({ page }) => {
    await page.goto(`${devBase}?ui&theme=${theme}&motion=off`);
    await page.locator('.board').first().waitFor();
    const r = await page.evaluate((theme) => {
      const board = document.querySelector(`.gal-pane[data-theme="${theme}"] .board`);
      if (!board) return null;
      const look = (cls: string) => {
        const c = document.createElement('div');
        c.className = 'board-cell ' + cls;
        board.append(c);
        const cs = getComputedStyle(c);
        const out = { bg: cs.backgroundColor, img: cs.backgroundImage };
        c.remove();
        return out;
      };
      return {
        board: getComputedStyle(board).backgroundColor,
        key: look('m-key'),
        keyInArea: look('m-area m-key'),
        keyInShade: look('m-shade m-key'),
        area: look('m-area'),
        shade: look('m-shade'),
        ruled: look('m-ruledout'),
      };
    }, theme);
    expect(r).not.toBeNull();
    if (!r) return;
    const [pink, green] =
      theme === 'light' ? ['rgb(255, 221, 235)', 'rgb(185, 240, 215)'] : ['rgb(124, 31, 80)', 'rgb(10, 107, 80)'];
    for (const k of [r.key, r.keyInArea, r.keyInShade]) expect(k.bg).toBe(pink);
    expect(r.area.bg).toBe(green);
    expect(r.shade.bg).toBe(green);
    expect(r.ruled.img).toContain('repeating-linear-gradient');
  });

// D9: a missed square's dashed ring sat 6px in and ran over its notes: it's at the edge now, the notes pulled in
// clear of it
test('a missed square: its dashed ring never runs over a note (D9)', async ({ page }) => {
  await page.goto(`${devBase}?ui&theme=light&motion=off`);
  await page.locator('.board').first().waitFor();
  const r = await page.evaluate(() => {
    const board = [...document.querySelectorAll('.board')].find((b) => b.querySelectorAll('.board-cell').length === 81);
    const cell = board?.querySelectorAll<HTMLElement>('.board-cell')[10];
    if (!cell) return null;
    cell.className += ' m-miss';
    cell.innerHTML =
      '<span class="board-notes">' + [1, 2, 3, 4, 5, 6, 7, 8, 9].map((d) => `<i>${String(d)}</i>`).join('') + '</span>';
    const cs = getComputedStyle(cell);
    const ring = parseFloat(cs.outlineWidth) + Math.max(0, -parseFloat(cs.outlineOffset) - parseFloat(cs.outlineWidth));
    const box = cell.getBoundingClientRect();
    // the ring covers [edge + inset - width, edge + inset] from each side (offset is negative)
    const inner = -parseFloat(cs.outlineOffset);
    // each note's slot (a ninth of the notes' grid); the number is centred in it
    const notes = [...cell.querySelectorAll('.board-notes i')].map((i) => i.getBoundingClientRect());
    const clear = notes.every(
      (n) =>
        n.left >= box.left + inner - 0.5 &&
        n.right <= box.right - inner + 0.5 &&
        n.top >= box.top + inner - 0.5 &&
        n.bottom <= box.bottom - inner + 0.5,
    );
    const gap = Math.min(
      ...notes.flatMap((n) => [n.left - box.left, box.right - n.right, n.top - box.top, box.bottom - n.bottom]),
    );
    return { style: cs.outlineStyle, ring, inner, clear, gap, w: box.width };
  });
  expect(r).not.toBeNull();
  if (!r) return;
  expect(r.style).toBe('dashed');
  expect(r.inner, 'the dashes sit at the edge').toBeLessThanOrEqual(3);
  expect(r.clear, `every note inside the ring (closest ${String(r.gap)}px, square ${String(r.w)})`).toBe(true);
});

// D2: Simple Coloring's two groups never rest on color alone. One group's linked note is a round badge, the other's a
// diamond; its number passes 4.5:1 on it in both themes (the two fills are 1.02:1 in greyscale)
for (const theme of ['light', 'dark'] as const)
  test(`${theme}: Coloring's groups are circles and diamonds (D2)`, async ({ page }) => {
    await page.goto(`${devBase}?ui&theme=${theme}&motion=off`);
    await page.locator('.board').first().waitFor();
    const r = await page.evaluate((theme) => {
      const board = document.querySelector(`.gal-pane[data-theme="${theme}"] .board`);
      if (!board) return null;
      const badge = (mark: string, note: string) => {
        const c = document.createElement('div');
        c.className = 'board-cell ' + mark;
        c.innerHTML = `<span class="board-notes"><i class="${note}">8</i></span>`;
        board.append(c);
        const i = c.querySelector('i');
        if (!i) throw new Error('no note');
        const cs = getComputedStyle(i);
        const backing = mark === 'm-orange' ? getComputedStyle(i, '::before') : cs;
        const out = {
          glyph: cs.clipPath,
          clip: backing.clipPath,
          radius: cs.borderRadius,
          bg: backing.backgroundColor,
          ink: cs.color,
        };
        c.remove();
        return out;
      };
      return {
        blue: badge('m-blue', 'n-link'),
        orange: badge('m-orange', 'n-link'),
        blueHi: badge('m-blue', 'n-hi'),
        orangeHi: badge('m-orange', 'n-hi'),
      };
    }, theme);
    expect(r).not.toBeNull();
    if (!r) return;
    for (const b of [r.blue, r.blueHi]) {
      expect(b.clip, 'blue is round').toBe('none');
      expect(b.radius).toBe('50%');
    }
    for (const b of [r.orange, r.orangeHi]) {
      expect(b.glyph).toBe('none');
      expect(b.clip, 'orange is a diamond').toContain('polygon');
    }
    expect(r.orange.bg, 'orange on the badge').not.toBe(r.blue.bg);
    const lum = (c: string) => {
      const [R = 0, G = 0, B = 0] = (c.match(/\d+(\.\d+)?/g) ?? []).map(Number).map((v) => {
        const x = v / 255;
        return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * R + 0.7152 * G + 0.0722 * B;
    };
    const [a, b] = [lum(r.orange.bg), lum(r.orange.ink)];
    expect((Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05), 'its number 4.5:1').toBeGreaterThanOrEqual(4.5);
  });
