// Plain board helpers, no React: squares are 0..80, row-major. The engine (src/engine) owns the rules; these are
// only what the board's look and keyboard need.
import type { CSSProperties } from 'react';

export const CELLS = 81;
export const DIGITS = [1, 2, 3, 4, 5, 6, 7, 8, 9] as const;

export const rowOf = (i: number) => Math.floor(i / 9);
export const colOf = (i: number) => i % 9;
export const boxOf = (i: number) => Math.floor(rowOf(i) / 3) * 3 + Math.floor(colOf(i) / 3);
/** Same row, column or box (and not the square itself). */
export const sees = (a: number, b: number) =>
  a !== b && (rowOf(a) === rowOf(b) || colOf(a) === colOf(b) || boxOf(a) === boxOf(b));

/** "53..7...." (81 chars; '.' or '0' for empty) to 81 numbers. */
export function parseGrid(s: string): number[] {
  if (s.length !== CELLS) throw new Error(`a grid needs 81 squares, got ${s.length}`);
  return Array.from({ length: CELLS }, (_, i) => {
    const ch = s.charAt(i);
    return ch === '.' || ch === '0' ? 0 : Number(ch);
  });
}

/**
 * Arrow keys move one square (no wrapping at the edges, as in D-screens). Home/End go to the row's ends;
 * Ctrl/Cmd+Home/End to the board's first and last squares. PageUp/PageDown jump to the column's ends.
 * Returns the new square, or null if the key isn't a move (or would leave the board).
 */
export function moveIndex(i: number, key: string, mod = false): number | null {
  const r = rowOf(i),
    c = colOf(i);
  switch (key) {
    case 'ArrowLeft':
      return c > 0 ? i - 1 : null;
    case 'ArrowRight':
      return c < 8 ? i + 1 : null;
    case 'ArrowUp':
      return r > 0 ? i - 9 : null;
    case 'ArrowDown':
      return r < 8 ? i + 9 : null;
    case 'Home':
      return mod ? 0 : r * 9;
    case 'End':
      return mod ? 80 : r * 9 + 8;
    case 'PageUp':
      return c;
    case 'PageDown':
      return 72 + c;
    default:
      return null;
  }
}

/**
 * The numbers that are finished: nine copies on the board, none of them shown as wrong and no two seeing each other.
 * It looks only at what the board shows, so with Show mistakes off it gives nothing away.
 */
export function finishedNumbers(values: readonly number[], wrong?: ReadonlySet<number>): Set<number> {
  const out = new Set<number>();
  for (const d of DIGITS) {
    const at = values.flatMap((v, i) => (v === d ? [i] : []));
    if (at.length === 9 && !at.some((i) => wrong?.has(i)) && !at.some((i) => at.some((j) => sees(i, j)))) out.add(d);
  }
  return out;
}

/** Notes, corner notes or center notes for a square, sorted, unique, 1..9 only. */
export function cleanDigits(ds: readonly number[] | undefined): number[] {
  if (!ds?.length) return [];
  return [...new Set(ds)].filter((d) => d >= 1 && d <= 9).sort((a, b) => a - b);
}

/** Toggles a digit in a note list (returns a new array). */
export function toggleNote(ds: readonly number[] | undefined, d: number): number[] {
  const cur = cleanDigits(ds);
  return cur.includes(d) ? cur.filter((x) => x !== d) : cleanDigits([...cur, d]);
}

/**
 * Corner notes fill the top row, then the bottom row, spread to the edges, and never the middle: one or two on top,
 * three or four with two on top, more than that half and half.
 */
export function cornerRows(ds: readonly number[]): [top: number[], bottom: number[]] {
  const top = ds.length < 3 ? ds.length : ds.length < 5 ? 2 : Math.ceil(ds.length / 2);
  return [ds.slice(0, top), ds.slice(top)];
}
/** Center notes get smaller as they grow in number: one line up to four, then two lines. */
export const centerSize = (n: number): 3 | 4 | 6 | 9 => (n < 4 ? 3 : n < 5 ? 4 : n < 7 ? 6 : 9);

export type CellMark =
  | 'area'
  | 'key'
  | 'answer'
  | 'ruledout'
  | 'right'
  | 'gap'
  // lesson extras (step 5, lessons): your pick, a wrong pick, one you missed, a shaded square, Coloring's two colors
  | 'picked'
  | 'bad'
  | 'miss'
  | 'shade'
  | 'blue'
  | 'orange'
  // the intro, "How sudoku works": a square's row, column and box
  | 'row'
  | 'col'
  | 'box'
  // a puzzle's hint: a number that proves it, the one square left, everything the hint isn't about, and Coloring's
  // two sets, which differ by shape as well as color
  | 'proof'
  | 'alone'
  | 'quiet'
  | 'circle'
  | 'diamond'
  // a lesson step: a pink square that could be the number, a small x where it can't be, a number we only pretend is
  // there, an ink outline, a set's mark that isn't true in this case, notes that fly off, and a square that's
  // background
  | 'open'
  | 'out'
  | 'trial'
  | 'ring'
  | 'off'
  | 'poof'
  | 'far'
  // a square you picked that isn't part of the answer: flipped
  | 'no'
  // one of several squares to fill, while you fill another
  | 'fill'
  // its number is drawn over the board (push to see)
  | 'under';

/** A single note's mark in a lesson: to erase (red), yours to erase, wrong, the one to look at, missing, gone,
 * one end of a strong link; in a puzzle, one of the number you tapped (seen) and one a hint takes out (cut). In
 * Practice, one that's wrong: flipped (no), and struck too when it should have stayed (keep). */
export type NoteMark =
  'red' | 'marked' | 'bad' | 'hi' | 'missing' | 'gone' | 'new' | 'link' | 'seen' | 'cut' | 'no' | 'keep';

export interface CellState {
  value: number;
  given: boolean;
  wrong: boolean;
  notes: number[];
  corner: number[];
  center: number[];
  marks: readonly CellMark[];
  /** a lesson's proposed digit in an empty square */
  ghost?: number;
  /** notes a lesson marks to erase */
  erase?: number[];
  /** notes at one end of a strong link */
  linked?: number[];
  /** a lesson step's own words for the square, in place of the marks' */
  say?: string;
}

const MARK_WORDS: Partial<Record<CellMark, string>> = {
  key: 'key number',
  answer: 'answer',
  ruledout: 'ruled out',
  right: 'right',
  // the intro's "marked square" (D16)
  gap: 'marked',
  area: 'in the area',
  row: 'same row',
  col: 'same column',
  box: 'same box',
  picked: 'your pick',
  bad: 'not this one',
  miss: 'look here',
  blue: 'blue',
  orange: 'orange',
  proof: 'key number',
  alone: 'answer',
  circle: 'green circle',
  diamond: 'pink diamond',
};

/**
 * The square's spoken name: where it is in words, then what's in it.
 * "Row 3, column 7, 5, given" / "Row 1, column 2, 4, yours, mistake" / "Row 9, column 9, empty, notes 2 4 6".
 */
export function cellLabel(i: number, c: CellState): string {
  const parts = [`Row ${rowOf(i) + 1}, column ${colOf(i) + 1}`];
  if (c.value) {
    parts.push(String(c.value));
    // nothing on a lesson's board is yours
    if (c.given || c.say === undefined) parts.push(c.given ? 'given' : 'yours');
    if (c.wrong && c.say === undefined) parts.push('mistake');
  } else {
    parts.push('empty');
    if (c.ghost) parts.push(`proposed ${c.ghost}`);
    if (c.notes.length) parts.push(`notes ${c.notes.join(' ')}`);
    if (c.corner.length) parts.push(`corner notes ${c.corner.join(' ')}`);
    if (c.center.length) parts.push(`center notes ${c.center.join(' ')}`);
    if (c.erase?.length && c.say === undefined) parts.push(`to erase ${c.erase.join(' ')}`);
    if (c.linked?.length) parts.push(`strong link ${c.linked.join(' ')}`);
  }
  if (c.say !== undefined) return [...parts, ...(c.say ? [c.say] : [])].join(', ');
  for (const m of c.marks) {
    const w = MARK_WORDS[m];
    if (w) parts.push(w);
  }
  return parts.join(', ');
}

export type UnitName = 'row' | 'column' | 'box';

/** The row, column and box of square i. */
function unitsOf(i: number): [UnitName, number[]][] {
  const r = Math.floor(i / 9),
    c = i % 9,
    br = r - (r % 3),
    bc = c - (c % 3);
  const nine = Array.from({ length: 9 }, (_, k) => k);
  return [
    ['row', nine.map((k) => r * 9 + k)],
    ['column', nine.map((k) => k * 9 + c)],
    ['box', nine.map((k) => (br + Math.floor(k / 3)) * 9 + bc + (k % 3))],
  ];
}

/**
 * The row, column and box of square i that are now finished. With a solution (mistakes shown): every square right.
 * Without (mistakes hidden): 1 to 9 once each, which shows on the board anyway and gives nothing away.
 */
export function doneUnits(values: readonly number[], i: number, solution?: readonly number[]) {
  return unitsOf(i)
    .filter(([, cells]) =>
      solution
        ? cells.every((j) => values[j] === solution[j])
        : cells.every((j) => values[j]) && new Set(cells.map((j) => values[j])).size === 9,
    )
    .map(([name, cells]) => ({ name, cells }));
}

const LINES = ['row', 'column', 'box'] as const;
/** How far apart two squares are. */
export const apart = (a: number, b: number) => Math.hypot(rowOf(a) - rowOf(b), colOf(a) - colOf(b));
/** What two squares share: their row first, then column, then box. */
export const lineOf = (a: number, b: number): UnitName =>
  rowOf(a) === rowOf(b) ? 'row' : colOf(a) === colOf(b) ? 'column' : 'box';
/** The row, column or box they share, as a number: 0-8 rows, 9-17 columns, 18-26 boxes (the engine's units). */
export const unitOf = (a: number, line: UnitName): number =>
  line === 'row' ? rowOf(a) : line === 'column' ? 9 + colOf(a) : 18 + boxOf(a);
const inUnit = (u: number, i: number) => (u < 9 ? rowOf(i) === u : u < 18 ? colOf(i) === u - 9 : boxOf(i) === u - 18);

/** The square the digit in i clashes with: its row first, then column, then box; the nearest one there. */
export function clashOf(values: readonly number[], i: number): { to: number; where: UnitName } | null {
  for (const [where, cells] of unitsOf(i)) {
    const to = cells.filter((j) => j !== i && values[j] === values[i]).sort((a, b) => apart(a, i) - apart(b, i))[0];
    if (to !== undefined) return { to, where };
  }
  return null;
}

/** Every number the one in i clashes with, the nearest first, and the lines they share, in the order they're named. */
export function clashesOf(
  values: readonly number[],
  i: number,
  counts: (j: number) => boolean = () => true,
): { by: number[]; lines: UnitName[] } {
  const by = values
    .flatMap((v, j) => (v && v === values[i] && sees(i, j) && counts(j) ? [j] : []))
    .sort((a, b) => apart(a, i) - apart(b, i));
  const shared = new Set(by.map((j) => lineOf(j, i)));
  return { by, lines: LINES.filter((l) => shared.has(l)) };
}

/** What a clash says, under the board: it names the number that's in the way, never the answer. */
export function clashWords(d: number, lines: readonly UnitName[], count: number): string {
  if (!count) return `Not ${String(d)}. The ${String(d)} in this box goes in another square.`;
  const where = lines.join(' and ');
  return count > 1
    ? `${String(d)}s in its ${where} already see this square.`
    : `The ${String(d)} in its ${where} already sees this square.`;
}

// ---------------------------------------------------------------- eyes and beams

/** Never more than two pairs of eyes on a screen. This is the only place that says so. */
export const MAX_EYES = 2;

/** A number that shows you something: where it is, and the square it looks at. */
export interface Seer<At = number> {
  cell: number;
  at: At;
}
/** Or it looks along its row, its column and its box, then rests (a lesson). */
export type Look = number | 'around';
/** Of the numbers that explain a square, the nearest first: the ones that open their eyes, and the rest, which only
 *  turn green. Closed eyes elsewhere on the board count too. */
export function openEyes<At = number>(
  seers: readonly Seer<At>[],
  closed = 0,
): { eyes: ReadonlyMap<number, At>; green: ReadonlySet<number> } {
  const eyes = new Map<number, At>();
  const green = new Set<number>();
  for (const { cell, at } of seers) {
    if (eyes.has(cell)) continue;
    if (eyes.size < MAX_EYES - closed) eyes.set(cell, at);
    else green.add(cell);
  }
  return { eyes, green };
}
/** Which way the eyes in a look to see b: -1 to 1 across and down. */
export function lookTo(a: number, b: number): [x: number, y: number] {
  const dx = colOf(b) - colOf(a),
    dy = rowOf(b) - rowOf(a),
    far = Math.max(Math.abs(dx), Math.abs(dy)) || 1;
  return [dx / far, dy / far];
}

/** A row, column or box being looked along: it grows out from the number that sees it (or from its middle). */
export interface Beam {
  /** 0-8 rows, 9-17 columns, 18-26 boxes */
  unit: number;
  from?: number;
  /** seconds */
  delay?: number;
  /** a 3px ink outline instead of green: the lines a pattern is built on, and "(outlined)" */
  outline?: boolean;
}
/** The beam from number j to square i, along what they share. */
export const beamTo = (j: number, i: number, delay = 0): Beam => ({ unit: unitOf(j, lineOf(j, i)), from: j, delay });
/** What a number sees: its row, then its column, then its box. */
export const beamsOf = (i: number): Beam[] => [
  { unit: rowOf(i), from: i },
  { unit: 9 + colOf(i), from: i, delay: 0.06 },
  { unit: 18 + boxOf(i), from: i, delay: 0.12 },
];
/** Is square i in unit u? */
export const unitHas = inUnit;

/** Where digit d's note sits in square i, in board units (0-9): the notes grid is the square less 1px a side. */
export const notePt = (i: number, d: number): [number, number] => [
  colOf(i) + 0.025 + (0.95 * (((d - 1) % 3) + 0.5)) / 3,
  rowOf(i) + 0.025 + (0.95 * (Math.floor((d - 1) / 3) + 0.5)) / 3,
];
/** A link badge's radius, in board units (half a note slot), and a hair of air. */
export const BADGE_R = 0.95 / 6 + 0.02;

export type Obstacle = [number, number, number, number]; // center x/y, half width/height
export function clearSegments(
  [x1, y1]: readonly [number, number],
  [x2, y2]: readonly [number, number],
  boxes: readonly Obstacle[],
  { startGap, endGap, minEdge, minMiddle }: { startGap: number; endGap: number; minEdge: number; minMiddle: number },
) {
  const len = Math.hypot(x2 - x1, y2 - y1);
  if (len <= startGap + endGap) return [];
  const ux = (x2 - x1) / len,
    uy = (y2 - y1) / len;
  const span = (p0: number, v: number, lo: number, hi: number): [number, number] | null => {
    if (Math.abs(v) < 1e-9) return p0 > lo && p0 < hi ? [-Infinity, Infinity] : null;
    const u0 = (lo - p0) / v,
      u1 = (hi - p0) / v;
    return [Math.min(u0, u1), Math.max(u0, u1)];
  };
  const START = startGap,
    END = len - endGap;
  const cuts: [number, number][] = [];
  for (const [cx, cy, w, h] of boxes) {
    const sx = span(x1, ux, cx - w, cx + w),
      sy = span(y1, uy, cy - h, cy + h);
    if (!sx || !sy) continue;
    const c0 = Math.max(sx[0], sy[0], START),
      c1 = Math.min(sx[1], sy[1], END);
    if (c0 < c1) cuts.push([c0, c1]);
  }
  cuts.sort((p, q) => p[0] - q[0]);
  const out: [number, number, number, number][] = [];
  const at = (u: number) => [x1 + ux * u, y1 + uy * u] as const;
  let t = START;
  cuts.push([END, END]);
  cuts.forEach(([c0, c1], k) => {
    const edge = t === START || k === cuts.length - 1;
    if (c0 - t >= (edge ? minEdge : minMiddle)) out.push([...at(t), ...at(c0)]);
    t = Math.max(t, c1);
  });
  return out;
}

/** From the wrong number to its cause ring. Intro boards may have only one or three columns. */
export function clashSegments(
  from: number,
  to: number,
  values: readonly number[],
  cols = 9,
  notes: readonly (readonly number[] | undefined)[] = [],
) {
  const at = (i: number): [number, number] => [(i % cols) + 0.5, Math.floor(i / cols) + 0.5];
  const a = at(from),
    b = at(to);
  if (Math.hypot(a[0] - b[0], a[1] - b[1]) <= 1) return [];
  const boxes: Obstacle[] = [];
  values.forEach((v, i) => {
    if (i === from || i === to) return;
    if (v) boxes.push([...at(i), 0.32, 0.34]);
    else for (const d of notes[i] ?? []) boxes.push([...notePt(i, d), 0.21, 0.23]);
  });
  return clearSegments(a, b, boxes, { startGap: 0.32, endGap: 0.42, minEdge: 0.05, minMiddle: 0.05 });
}

export const box3 = (n: number) => Math.floor(n / 3);
/** Where a square sits: its row and column, and how many box lines come before it. */
export const cellPlace = (i: number) =>
  ({ '--x': colOf(i), '--gx': box3(colOf(i)), '--y': rowOf(i), '--gy': box3(rowOf(i)) }) as CSSProperties;
/** The classes a square's own place gives it: no thin line where a box line follows, or at the board's edge. */
export const cellEdge = (i: number) =>
  (colOf(i) % 3 === 2 ? ' board-br' : '') + (rowOf(i) % 3 === 2 ? ' board-bb' : '');
