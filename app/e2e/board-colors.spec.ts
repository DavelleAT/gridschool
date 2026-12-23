import { devBase } from './ports';
// Board colors, computed (owner, 12/9: "check colors visibility, lines in grids visible, colors work"). On the kit's
// board, in lilac light and ink night, every cell fill the app uses (plain, peers, same digit, selected, wrong, right,
// and every lesson mark) is drawn with every kind of text on it (a given digit, your digit, a wrong digit, notes and
// their marked kinds, corner and center marks), and:
// - text must reach 4.5:1 against the fill it sits on (composited over the board);
// - the thin cell lines must reach 3:1 against the cell's fill and the board, and the thick box lines 3:1 too and
//   clearly stronger than the thin ones. Against the board itself, the line or the fill must reach 3:1, so every
//   square's edge shows.
// Faded on purpose, and so left out: a note crossed out as gone (n-gone).
import { expect, test } from '@playwright/test';

test.skip(
  ({ browserName, viewport }) => browserName !== 'chromium' || (viewport?.width ?? 0) !== 402,
  'colors are the same in every engine and size: once',
);

const FILLS = [
  '',
  'is-peer',
  'is-same',
  'is-wrong',
  'is-sel',
  'is-sel is-wrong',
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
  'is-sel m-key',
  'm-shade m-key',
] as const;

const TEXTS: Record<string, { cls?: string; html: string }> = {
  given: { html: '<span class="board-digit">5</span>' },
  yours: { cls: 'is-user', html: '<span class="board-digit">5</span>' },
  notes: { html: '<span class="board-notes"><i>1</i><i>2</i><i>8</i></span>' },
  'note red': { html: '<span class="board-notes"><i class="n-red">1</i></span>' },
  'note marked': { html: '<span class="board-notes"><i class="n-marked">1</i></span>' },
  'note bad': { html: '<span class="board-notes"><i class="n-bad">1</i></span>' },
  'note hi': { html: '<span class="board-notes"><i class="n-hi">1</i></span>' },
  'note missing': { html: '<span class="board-notes"><i class="n-missing">1</i></span>' },
  // D1: a strong link's note and a note to erase are solid badges; the digit is read against the badge
  'note link': { html: '<span class="board-notes"><i class="n-link">1</i></span>' },
  'center red': { html: '<span class="board-marks"><span class="board-center"><b class="n-red">1</b></span></span>' },
  center: { html: '<span class="board-marks"><span class="board-center"><b>1</b><b>8</b></span></span>' },
  corner: { html: '<span class="board-marks"><span class="board-corner board-corner-tl"><b>1</b></span></span>' },
  'center hi': { html: '<span class="board-marks"><span class="board-center"><b class="n-hi">1</b></span></span>' },
};

interface Row {
  theme: string;
  fill: string;
  what: string;
  ratio: number;
  need: number;
}

for (const theme of ['light', 'dark'] as const) {
  test(`board colors, ${theme}: text 4.5:1 on every fill, grid lines 3:1`, async ({ page }) => {
    await page.goto(`${devBase}?ui&theme=${theme}&motion=off`);
    await page.waitForSelector('.board .board-cell');
    const rows = await page.evaluate(
      ({ fills, texts, theme }) => {
        const parse = (c: string): [number, number, number, number] => {
          const m = /^(?:rgba?\(([^)]+)\)|color\(srgb ([^)]+)\))$/.exec(c.trim());
          if (!m) return [0, 0, 0, 0];
          if (m[1]) {
            const p = m[1]
              .split(/[\s,/]+/)
              .filter(Boolean)
              .map(Number);
            return [p[0] ?? 0, p[1] ?? 0, p[2] ?? 0, p[3] ?? 1];
          }
          const p = (m[2] ?? '')
            .split(/[\s/]+/)
            .filter(Boolean)
            .map(Number);
          return [(p[0] ?? 0) * 255, (p[1] ?? 0) * 255, (p[2] ?? 0) * 255, p[3] ?? 1];
        };
        const over = (top: number[], base: number[]): number[] => {
          const a = top[3] ?? 1;
          return [0, 1, 2].map((k) => (top[k] ?? 0) * a + (base[k] ?? 0) * (1 - a));
        };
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
        const opacityTo = (el: Element, stop: Element) => {
          let o = 1;
          for (let e: Element | null = el; e && e !== stop.parentElement; e = e.parentElement)
            o *= Number(getComputedStyle(e).opacity);
          return o;
        };
        const src = [...document.querySelectorAll('.board')].find(
          (b) => b.querySelectorAll('.board-cell').length === 81,
        );
        if (!src) return [];
        const board = src.cloneNode(true) as HTMLElement;
        board.className = 'board';
        board.style.width = '402px';
        const wrap = document.createElement('div');
        // the colors each fill ends at: gentle motion's 150-180ms color fades don't run in this copy
        const still = document.createElement('style');
        still.textContent = '.board-still * { transition: none !important; }';
        wrap.className = 'board-still';
        wrap.append(still);
        wrap.dataset.theme = theme;
        wrap.style.background = 'var(--bg)';
        wrap.append(board);
        document.body.append(wrap);
        const boardBg = parse(getComputedStyle(board).backgroundColor);
        const cells = [...board.querySelectorAll<HTMLElement>('.board-cell')];
        const cell = cells[10]; // row 2, column 2: thin lines on both sides
        const boxCell = cells[20]; // row 3, column 3: a box line on its right and bottom
        if (!cell || !boxCell) return [];
        const out: { fill: string; what: string; ratio: number; need: number }[] = [];
        const base = cell.className.replace(/\b(is|m)-[a-z-]+/g, '').trim();
        const boxBase = boxCell.className.replace(/\b(is|m)-[a-z-]+/g, '').trim();
        for (const fill of fills) {
          for (const [what, t] of Object.entries(texts)) {
            cell.className = [base, fill, t.cls ?? ''].join(' ').trim();
            cell.innerHTML = t.html;
            const bg = over(parse(getComputedStyle(cell).backgroundColor), boardBg);
            for (const el of cell.querySelectorAll<HTMLElement>('.board-digit, .board-notes i, .board-marks b')) {
              const cs = getComputedStyle(el);
              const own = parse(cs.backgroundColor);
              // Coloring draws the diamond on a separate layer behind the unclipped number.
              const backing = getComputedStyle(el, '::before');
              const surface = own[3] ? over(own, bg) : bg;
              const under = backing.content === 'none' ? surface : over(parse(backing.backgroundColor), surface);
              const [r, g, b, a] = parse(cs.color);
              const seen = over([r, g, b, a * opacityTo(el, cell)], under);
              out.push({ fill, what, ratio: ratio(seen, under), need: 4.5 });
            }
          }
          // a lesson step's faded squares (plain and peer squares on a dimmed board)
          if (fill === '' || fill === 'is-peer') {
            board.classList.add('board-dim');
            for (const [what, t] of Object.entries(texts)) {
              cell.className = [base, fill, t.cls ?? ''].join(' ').trim();
              cell.innerHTML = t.html;
              const bg = over(parse(getComputedStyle(cell).backgroundColor), boardBg);
              for (const el of cell.querySelectorAll<HTMLElement>(
                '.board-digit, .board-notes i:not([class]), .board-marks b:not([class])',
              )) {
                const [r, g, b, a] = parse(getComputedStyle(el).color);
                const seen = over([r, g, b, a * opacityTo(el, cell)], bg);
                out.push({ fill, what: `${what}, faded by a lesson step`, ratio: ratio(seen, bg), need: 4.5 });
              }
            }
            board.classList.remove('board-dim');
          }
          // the grid lines: a thin line against this fill and the board; a box line against this fill
          cell.className = [base, fill].join(' ').trim();
          cell.innerHTML = '';
          const cs = getComputedStyle(cell);
          const fillBg = over(parse(cs.backgroundColor), boardBg);
          const thin = over(parse(cs.borderRightColor), fillBg);
          // the square's edge shows when the line stands out from the board, or the fill itself does (a bright
          // square on the night board: its ink lines vanish into the board, but its own edge is 10:1)
          const edge = Math.max(ratio(thin, boardBg), ratio(fillBg, boardBg));
          out.push({ fill, what: 'thin line on the fill', ratio: ratio(thin, fillBg), need: 3 });
          out.push({ fill, what: 'thin line or fill on the board', ratio: edge, need: 3 });
          boxCell.className = [boxBase, fill].join(' ').trim();
          const bs = getComputedStyle(boxCell);
          const boxFill = over(parse(bs.backgroundColor), boardBg);
          const box = over(parse(bs.borderRightColor), boxFill);
          out.push({ fill, what: 'box line on the fill', ratio: ratio(box, boxFill), need: 3 });
          out.push({
            fill,
            what: 'box line or fill on the board',
            ratio: Math.max(ratio(box, boardBg), ratio(boxFill, boardBg)),
            need: 3,
          });
          boxCell.className = boxBase;
        }
        // box lines clearly stronger than thin lines (on the plain board)
        cell.className = base;
        const thinPlain = over(parse(getComputedStyle(cell).borderRightColor), boardBg);
        const boxPlain = over(parse(getComputedStyle(boxCell).borderRightColor), boardBg);
        out.push({ fill: '', what: 'box line against a thin line', ratio: ratio(boxPlain, thinPlain), need: 1.6 });
        wrap.remove();
        return out;
      },
      { fills: [...FILLS], texts: TEXTS, theme },
    );
    expect(rows.length).toBeGreaterThan(200);
    const low: Row[] = rows.filter((r) => r.ratio + 1e-6 < r.need).map((r) => ({ theme, ...r }));
    expect(low.map((r) => `${r.fill || 'plain'} | ${r.what} | ${r.ratio.toFixed(2)} < ${String(r.need)}`)).toEqual([]);
  });
}

// re-check N8 and N10: in ink night, the square a step asks about and a hint target or Do it (sun-soft) are easy to
// find on the navy board: an inner ring that reaches 3:1 on the board (a brighter sun-soft fill would fail the notes'
// 4.5:1 above). C8: the asked-about square is the selection's sun and ring now (a lilac one read as nothing)
test('ink night: the asked-about square and the sun-soft target stand out on the board', async ({ page }) => {
  await page.goto(devBase + '?ui&theme=dark&motion=off');
  await page.locator('.board').first().waitFor();
  const r = await page.evaluate(() => {
    const board = document.querySelector('.gal-pane[data-theme="dark"] .board');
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
  });
  expect(r).not.toBeNull();
  if (!r) return;
  expect(r.gapW, 'the selection’s 2.5px ring on the asked-about square').toBe('2.5');
  expect(r.keyW, 'a 2px ring on the target').toBe('2');
  expect(r.gap, 'the ring on the board').toBeGreaterThanOrEqual(3);
  expect(r.key, 'the sun ring on the board').toBeGreaterThanOrEqual(3);
  const [kr = 0, kg = 0, kb = 0] = r.keyRGB;
  expect(kr > kb + 60 && kg > kb + 40, `the target's ring is sun (${r.keyRGB.join(',')})`).toBe(true);
  const [gr = 0, gg = 0, gb = 0] = r.gapRGB;
  expect(gr > gb + 60 && gg > gb + 40, `the asked-about ring is sun (${r.gapRGB.join(',')})`).toBe(true);
});

// C8: Full notes' feedback says "(marked)" about a number in the shaded row, column or box; the shade painted over
// its sun, so nothing looked marked. A key square keeps its sun in a shaded area, in both themes.
test('a key square in a shaded area keeps its sun fill (C8)', async ({ page }) => {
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

// D4 (the floods the owner turned down on 3 Dec came back): in ink night a key square is the sun ring on the board
// with no mustard fill, even inside an area; areas and shade are a light violet tint, not a solid grape; ruled-out
// squares are hatched so they read as crossed off. Light keeps its fills.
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
    if (theme === 'dark') {
      for (const k of [r.key, r.keyInArea, r.keyInShade])
        expect(k.bg, 'no mustard: the key is the board').toBe(r.board);
      expect(r.area.bg).toBe('rgb(46, 47, 86)');
      expect(r.shade.bg).toBe('rgb(46, 47, 86)');
      expect(r.ruled.img).toContain('rgb(54, 63, 102)');
    } else {
      expect(r.key.bg).toBe('rgb(255, 240, 184)'); // sun-soft, as before
      expect(r.area.bg).toBe('rgb(236, 228, 255)');
      expect(r.ruled.bg).toBe('rgb(233, 237, 245)');
    }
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

// D2: Simple Coloring's two groups never rest on color alone. A blue square's linked note is a round badge, an orange
// square's a diamond, orange; its number passes 4.5:1 on it in both themes (the two fills are 1.02:1 in greyscale)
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
