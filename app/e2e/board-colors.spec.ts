import { devBase } from './ports';
// Board colors, computed (owner, 12/9: "check colors visibility, lines in grids visible, colors work"). On the kit's
// board, in light and dark, every square the app draws, on the plain board and on a beam, with everything that can be
// written in it (a given number, yours, full notes and their marked kinds, corner and center notes):
// - text reaches 4.5:1 against what it sits on (3:1 for the big numbers); a number a hint steps back from is still 3:1;
// - box lines are 3px and clearly stronger than the thin lines, 3:1 against the board by day;
// - thin lines are the drawing's soft ones (owner, 12/24). When the phone asks for more contrast they reach 3:1 too.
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
  notes: ['is-sel is-open', 'm-alone', 'm-circle', 'm-diamond', 'm-no', 'm-fill'],
  both: ['', 'is-peer'],
} as const;
/** The lessons' marks. */
const MARKS = ['m-area', 'm-gap', 'm-right', 'm-row', 'm-col', 'm-row m-col', 'm-box'] as const;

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
/** Notes only a lesson marks, on the squares that hold them: missing, wrong, and struck when it should have stayed. */
const LESSON_NOTES: Record<string, { cls?: string; html: string }> = Object.fromEntries(
  ['n-missing', 'n-no', 'n-keep'].map((n) => [n, { html: full(n) }]),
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
        ...MARKS.flatMap((f) => Object.entries({ ...NUMBERS, ...NOTES }).map(([w, t]) => ({ f, w, ...t }))),
        ...['', 'is-sel is-open', 'm-area', 'm-fill'].flatMap((f) =>
          Object.entries(LESSON_NOTES).map(([w, t]) => ({ f, w, ...t })),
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
          // the rest of the page goes away: every change to the square would style all of it again
          for (const e of document.body.children) if (e !== wrap) (e as HTMLElement).style.display = 'none';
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
      // box lines are three times as wide; 3:1 on the board by
      // day and at night (the owner asked for clearer ones at night, 12/24)
      expect(lines.gap, 'a box line’s width').toBeCloseTo(3, 0);
      expect(lines.box, 'a box line on the board').toBeGreaterThanOrEqual(3);
      expect(lines.boxOnThin, 'a box line against a thin line').toBeGreaterThanOrEqual(1.5);
      expect(lines.thin).toEqual(more ? lines.darker : lines.line);
      if (more) expect(lines.thinOnBoard, 'a thin line on the board').toBeGreaterThanOrEqual(3);
      else expect(lines.thinOnBoard, 'a thin line still shows').toBeGreaterThanOrEqual(1.4);
    });

// re-check N8 and N10: the square the intro asks about is easy to find on the board in both themes: a pink ring that
// reaches 3:1 on it
for (const theme of ['light', 'dark'] as const)
  test(`${theme}: the asked-about square stands out on the board`, async ({ page }) => {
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
        const sh = getComputedStyle(c, '::after').boxShadow;
        c.remove();
        // "rgb(r, g, b) 0px 0px 0px 2px inset"
        return { rgb: nums(sh).slice(0, 3), width: /0px 0px 0px ([\d.]+)px inset/.exec(sh)?.[1] ?? '0' };
      };
      const bg = nums(getComputedStyle(board).backgroundColor);
      const gap = ring('m-open is-open');
      return {
        gap: ratio(gap.rgb, bg),
        gapW: gap.width,
        gapRGB: gap.rgb,
      };
    }, theme);
    expect(r).not.toBeNull();
    if (!r) return;
    expect(r.gapW, 'the selection’s 3px ring on the asked-about square').toBe('3');
    expect(r.gap, 'the ring on the board').toBeGreaterThanOrEqual(3);
    const pink = theme === 'light' ? [224, 17, 107] : [255, 125, 178];
    expect(r.gapRGB).toEqual(pink);
  });

// Coloring's circle and diamond are smaller than their square, so its notes reach past them onto the board. Measured on
// the pixels, not the styles: around the edge of every number there's something it stands out from, 3:1.
for (const theme of ['light', 'dark'] as const)
  test(`${theme}: Coloring’s notes can be read where they stick out of their circle or diamond`, async ({ page }) => {
    await page.goto(`${devBase}?ui&theme=${theme}&motion=off`);
    await page.waitForSelector('.board .board-cell');
    await page.evaluate(() => document.fonts.ready);
    await page.evaluate((theme) => {
      const src = [...document.querySelectorAll('.board')].find((b) => b.querySelectorAll('.board-cell').length === 81);
      if (!src) throw new Error('no board');
      const board = src.cloneNode(true) as HTMLElement;
      board.className = 'board';
      board.style.width = '402px';
      const still = document.createElement('style');
      still.textContent =
        ':root .board-still *, :root .board-still *::before, :root .board-still *::after { transition: none !important; animation: none !important; }';
      const wrap = document.createElement('div');
      wrap.className = 'board-still';
      wrap.dataset.theme = theme;
      wrap.append(still, board);
      document.body.replaceChildren(wrap);
      for (const c of board.querySelectorAll('.board-cell')) {
        c.className = 'board-cell';
        c.innerHTML = '';
      }
    }, theme);
    const square = page.locator('.board-still .board-cell').nth(10);
    const shot = async (cls: string, html: string) => {
      await square.evaluate(
        (e: HTMLElement, [cls, html]) => {
          e.className = `board-cell ${cls}`;
          e.innerHTML = html;
        },
        [cls, html] as const,
      );
      return (await square.screenshot()).toString('base64');
    };
    const FULL = `<span class="board-notes">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map((d) => `<i>${String(d)}</i>`).join('')}</span>`;
    const CORNERS =
      '<span class="board-marks"><span class="board-corner board-corner-top"><b>1</b><b>2</b><b>3</b></span>' +
      '<span class="board-corner board-corner-bottom"><b>7</b><b>8</b><b>9</b></span></span>';
    const lost: string[] = [];
    for (const [name, html] of [
      ['notes', FULL],
      ['corner notes', CORNERS],
    ] as const) {
      const plain = await shot('', html);
      for (const cls of ['m-circle', 'm-diamond']) {
        const seen = await page.evaluate(
          async ([plain, marked]) => {
            const read = async (png: string) => {
              const img = new Image();
              img.src = `data:image/png;base64,${png}`;
              await img.decode();
              const ctx = Object.assign(document.createElement('canvas'), {
                width: img.width,
                height: img.height,
              }).getContext('2d');
              if (!ctx) throw new Error('no canvas');
              ctx.drawImage(img, 0, 0);
              const { data } = ctx.getImageData(0, 0, img.width, img.height);
              const f = (v = 0) => (v / 255 <= 0.03928 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4);
              return {
                w: img.width,
                h: img.height,
                lum: Array.from(
                  { length: img.width * img.height },
                  (_, i) => 0.2126 * f(data[i * 4]) + 0.7152 * f(data[i * 4 + 1]) + 0.0722 * f(data[i * 4 + 2]),
                ),
              };
            };
            const [a, b] = [await read(plain), await read(marked)];
            const ratio = (x: number, y: number) => (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
            // the middle of the plain square is the board itself, between two notes
            const paper = a.lum[Math.floor(a.h * 0.34) * a.w + Math.floor(a.w * 0.34)] ?? 0;
            const inked = (x: number, y: number) => ratio(a.lum[y * a.w + x] ?? paper, paper) > 4;
            let edge = 0,
              clear = 0;
            // away from the square's own lines
            for (let y = 5; y < a.h - 8; y++)
              for (let x = 5; x < a.w - 8; x++) {
                if (!inked(x, y) || (inked(x - 1, y) && inked(x + 1, y) && inked(x, y - 1) && inked(x, y + 1)))
                  continue;
                edge++;
                const near: number[] = [];
                for (let v = -3; v <= 3; v++)
                  for (let u = -3; u <= 3; u++) near.push(b.lum[(y + v) * b.w + x + u] ?? 0);
                if (ratio(Math.max(...near), Math.min(...near)) >= 3) clear++;
              }
            return { edge, share: clear / edge };
          },
          [plain, await shot(cls, html)] as const,
        );
        expect(seen.edge, `${name} were drawn`).toBeGreaterThan(300);
        if (seen.share < 0.98) lost.push(`${name} on ${cls}: ${String(Math.round(seen.share * 100))}% can be read`);
      }
    }
    expect(lost).toEqual([]);
  });
