// The intro's boards and checks. Every answer comes from the engine (its candidates, units and solver), never a
// hard-coded "right digit", so a board change can't leave a screen asking for the wrong number.
import { box, candidates, col, peers, row, solutions, units, values } from '../../engine';

/** D-screens' one puzzle (a classic, with a unique solution) and Play's mid-game squares. */
export const PUZ = '53..7....6..195....98....6.8...6...34..8.3..17...2...6.6....28....419..5....8..79';
const FILLED = [2, 3, 5, 6, 10, 11, 18, 22, 23, 28, 29, 32, 37, 38, 40, 46, 48, 56, 57, 62, 64, 65, 75];

export const givens: readonly number[] = PUZ.split('').map((c) => (c === '.' ? 0 : Number(c)));
const sols = solutions(givens, 2);
if (sols.length !== 1) throw new Error('intro puzzle must have one solution');
/** The solved grid, from the engine's solver. */
export const SOLUTION: readonly number[] = sols[0] ?? [];

export interface IntroGrid {
  values: number[];
  given: boolean[];
}
/** The puzzle part-way through. Every digit already there is ink, as a given: violet is only for what the player
 * places here (D7). */
export function midGame(): IntroGrid {
  const values = givens.map((v, i) => v || (FILLED.includes(i) ? (SOLUTION[i] ?? 0) : 0));
  return { values, given: values.map((v) => v > 0) };
}
/** Screen 5's board: screen 4's, with the digit the player placed there still in (fix T16). */
export function notesGame(): IntroGrid {
  const g = midGame();
  return { ...g, values: g.values.map((v, i) => (i === SEES_CELL ? (SOLUTION[i] ?? 0) : v)) };
}
/** A finished grid, every square a given (screen 1). */
export const solvedGrid = (): IntroGrid => ({ values: [...SOLUTION], given: SOLUTION.map(() => true) });
/** Screen 6: the solved grid with six gaps to fill. */
export const FIRST_GAPS = [9, 21, 33, 40, 58, 74] as const;
export function firstSudoku(): IntroGrid {
  return {
    values: SOLUTION.map((v, i) => ((FIRST_GAPS as readonly number[]).includes(i) ? 0 : v)),
    given: SOLUTION.map((_, i) => !(FIRST_GAPS as readonly number[]).includes(i)),
  };
}

export type Where = 'row' | 'column' | 'box';
/** Where a digit already sits that a square sees, or null if it doesn't see one. */
export function seenIn(vals: readonly number[], i: number, d: number): { cell: number; where: Where } | null {
  const j = peers[i]?.find((k) => vals[k] === d);
  if (j === undefined) return null;
  return { cell: j, where: row(j) === row(i) ? 'row' : col(j) === col(i) ? 'column' : 'box' };
}
/** The digits a square could be (the engine's candidates). */
export const couldBe = (vals: readonly number[], i: number): number[] => values(candidates(vals)[i] ?? 0);

/** Screen 4's outlined square (row 3, column 9): its row leaves 3, 5 or 7; its column rules out 3 and 5. */
export const SEES_CELL = 26;
/** Screen 5: a square that could be 1 or 2 (row 1, column 8), and the square next door that can only be 2. */
export const NOTES_CELL = 7;
export const NOTES_NEXT = 8;
/** The digits a square's row still needs. */
export const rowLeaves = (vals: readonly number[], i: number): number[] =>
  [1, 2, 3, 4, 5, 6, 7, 8, 9].filter((d) => !(units[row(i)] ?? []).some((j) => vals[j] === d));

/** A row's or a box's nine digits, one missing: which digit is missing (screen 3). */
export const missingFrom = (nine: readonly number[]): number =>
  [1, 2, 3, 4, 5, 6, 7, 8, 9].find((d) => !nine.includes(d)) ?? 0;

/** Screen 3's row, column and box (D-screens' own; the column for R11), each with one square empty (0). The answer
 * is worked out. */
export const RULE_ROW: readonly number[] = [3, 1, 0, 7, 9, 4, 8, 2, 6];
export const RULE_COL: readonly number[] = [4, 9, 2, 6, 0, 1, 3, 7, 5];
export const RULE_BOX: readonly number[] = [8, 6, 1, 3, 0, 9, 7, 5, 4];

/** The row, column and box a square sits in (screen 2). */
export const unitsOf = (i: number) => ({
  row: units[row(i)] ?? [],
  col: units[9 + col(i)] ?? [],
  box: units[18 + box(i)] ?? [],
});

/** Screen 6's hint: an area with one gap left, and the gap. */
export function oneGapArea(vals: readonly number[]): { unit: number; cell: number; kind: Where } | null {
  for (let u = 0; u < 27; u++) {
    const gaps = (units[u] ?? []).filter((i) => !vals[i]);
    if (gaps.length === 1 && gaps[0] !== undefined)
      return { unit: u, cell: gaps[0], kind: u < 9 ? 'row' : u < 18 ? 'column' : 'box' };
  }
  return null;
}
export const cellsOf = (u: number): readonly number[] => units[u] ?? [];
/** Screen 6's hint when a wrong digit is on the board (R2): the area where it clashes with a digit already there. */
export function clashArea(vals: readonly number[], i: number): { unit: number; where: Where } | null {
  const s = seenIn(
    vals.map((v, k) => (k === i ? 0 : v)),
    i,
    vals[i] ?? 0,
  );
  if (!s) return null;
  return { unit: s.where === 'row' ? row(i) : s.where === 'column' ? 9 + col(i) : 18 + box(i), where: s.where };
}
export const sees = (i: number, j: number): boolean => peers[i]?.includes(j) ?? false;
/** A square's place in words, for a screen reader: "row 3, column 9" (D16). */
export const placeOf = (i: number): string => `row ${String(row(i) + 1)}, column ${String(col(i) + 1)}`;
