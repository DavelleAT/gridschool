// Plain board helpers, no React: squares are 0..80, row-major. The engine (src/engine) owns the rules; these are
// only what the board's look and keyboard need.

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
 * How many of each digit are still to place: 9 minus the copies on the board that aren't wrong.
 * Index 0 is digit 1. Never below 0.
 */
export function remainingCounts(values: readonly number[], wrong?: ReadonlySet<number>): number[] {
  const out = [9, 9, 9, 9, 9, 9, 9, 9, 9];
  values.forEach((v, i) => {
    if (v >= 1 && v <= 9 && !wrong?.has(i)) out[v - 1] = Math.max(0, (out[v - 1] ?? 0) - 1);
  });
  return out;
}

/** Notes, corner marks or center marks for a square, sorted, unique, 1..9 only. */
export function cleanDigits(ds: readonly number[] | undefined): number[] {
  if (!ds?.length) return [];
  return [...new Set(ds)].filter((d) => d >= 1 && d <= 9).sort((a, b) => a - b);
}

/** Toggles a digit in a note list (returns a new array). */
export function toggleNote(ds: readonly number[] | undefined, d: number): number[] {
  const cur = cleanDigits(ds);
  return cur.includes(d) ? cur.filter((x) => x !== d) : cleanDigits([...cur, d]);
}

// Corner marks fill the corners, then the edge middles, then the middle (the live app's js/board.js order).
// With center marks in the square too, past four the rest share the top and bottom middles.
export const CORNER_SLOTS = ['tl', 'tr', 'bl', 'br', 'tm', 'bm', 'ml', 'mr', 'mm'] as const;
export type CornerSlot = (typeof CORNER_SLOTS)[number];

export function cornerSlots(ds: readonly number[], withCenter: boolean): [CornerSlot, number[]][] {
  if (!withCenter || ds.length <= 6) return ds.map((d, k) => [CORNER_SLOTS[k] ?? 'mm', [d]]);
  const rest = ds.slice(4),
    top = Math.ceil(rest.length / 2);
  return [
    ...ds.slice(0, 4).map((d, k): [CornerSlot, number[]] => [CORNER_SLOTS[k] ?? 'mm', [d]]),
    ['tm', rest.slice(0, top)],
    ['bm', rest.slice(top)],
  ];
}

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
  | 'box';

/** A single note's mark in a lesson: to erase (red), yours to erase, wrong, the one to look at, missing, gone,
 * one end of a strong link. */
export type NoteMark = 'red' | 'marked' | 'bad' | 'hi' | 'missing' | 'gone' | 'new' | 'link';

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
}

const MARK_WORDS: Partial<Record<CellMark, string>> = {
  key: 'key number',
  answer: 'answer',
  ruledout: 'ruled out',
  right: 'right',
  area: 'in the area',
  row: 'same row',
  col: 'same column',
  box: 'same box',
  picked: 'your pick',
  bad: 'not this one',
  miss: 'look here',
  blue: 'blue',
  orange: 'orange',
};

/**
 * The square's spoken name: where it is in words, then what's in it.
 * "Row 3, column 7, 5, given" / "Row 1, column 2, 4, yours, mistake" / "Row 9, column 9, empty, notes 2 4 6".
 */
export function cellLabel(i: number, c: CellState): string {
  const parts = [`Row ${rowOf(i) + 1}, column ${colOf(i) + 1}`];
  if (c.value) {
    parts.push(String(c.value));
    parts.push(c.given ? 'given' : 'yours');
    if (c.wrong) parts.push('mistake');
  } else {
    parts.push('empty');
    if (c.ghost) parts.push(`proposed ${c.ghost}`);
    if (c.notes.length) parts.push(`notes ${c.notes.join(' ')}`);
    if (c.corner.length) parts.push(`corner marks ${c.corner.join(' ')}`);
    if (c.center.length) parts.push(`center marks ${c.center.join(' ')}`);
    if (c.erase?.length) parts.push(`to erase ${c.erase.join(' ')}`);
    if (c.linked?.length) parts.push(`strong link ${c.linked.join(' ')}`);
  }
  for (const m of c.marks) {
    const w = MARK_WORDS[m];
    if (w) parts.push(w);
  }
  return parts.join(', ');
}
