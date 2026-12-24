// How sudoku works: its boards and what each step asks. Every answer comes from the engine (its candidates, units and
// solver), never a hard-coded "right number", so a board change can't leave a step asking for the wrong one.
import { box, candidates, clashSay, col, peers, row, solutions, units, values, type Words } from '../../engine';
import { parseGrid } from '../../ui/board/boardLogic';

/** The first easy puzzle. */
export const PUZZLE: readonly number[] = parseGrid(
  '430527006000000035610380400907034080004802001200006009026070108703000654000905073',
);
const sols = solutions([...PUZZLE], 2);
if (sols.length !== 1) throw new Error('intro puzzle must have one solution');
/** The solved grid, from the engine's solver. */
export const SOLUTION: readonly number[] = sols[0] ?? [];
export const GIVEN: readonly boolean[] = PUZZLE.map((v) => v > 0);
const NO_GIVEN: readonly boolean[] = PUZZLE.map(() => true);
const answerAt = (i: number) => SOLUTION[i] ?? 0;
/** The puzzle with some squares filled in. */
const withPlaced = (...at: number[]) => PUZZLE.map((v, i) => (at.includes(i) ? answerAt(i) : v));

export type Where = 'row' | 'column' | 'box';
const kindOf = (unit: number): Where => (unit < 9 ? 'row' : unit < 18 ? 'column' : 'box');

/** Where a number already sits that a square sees (the nearest), or null if it doesn't see one. */
export function seenIn(vals: readonly number[], i: number, d: number): { cell: number; where: Where } | null {
  const far = (j: number) => Math.hypot(row(i) - row(j), col(i) - col(j));
  const j = peers[i]?.filter((k) => vals[k] === d).sort((a, b) => far(a) - far(b))[0];
  if (j === undefined) return null;
  return { cell: j, where: row(j) === row(i) ? 'row' : col(j) === col(i) ? 'column' : 'box' };
}
/** The numbers a square could be (the engine's candidates). */
export const couldBe = (vals: readonly number[], i: number): number[] => values(candidates([...vals])[i] ?? 0);
export const sees = (i: number, j: number): boolean => peers[i]?.includes(j) ?? false;

// ---------------------------------------------------------------- the steps

/** 1 to 9 are read and answered here; 10 is the first sudoku, on a puzzle's own screen (FirstSudoku). */
export const INTRO_STEPS = 10;
/** The steps that start a new part: what a sudoku is, one number missing, notes, the first sudoku. */
export const INTRO_PARTS: readonly number[] = [2, 6, 9];
export type IntroStep = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9;

/** A step that asks for one number, picked from a few. */
export interface Ask {
  values: readonly number[];
  given: readonly boolean[];
  cell: number;
  /** Lit while it asks: the one row, column or box it's about. */
  unit?: number;
  picks: readonly number[];
  ask: Words;
  right: Words;
}

/** One row, column or box and nothing else on the board, with one square to fill. */
function oneGap(unit: number, cell: number, picks: readonly number[], line: string, after: string): Ask {
  const kind = kindOf(unit);
  return {
    values: SOLUTION.map((v, i) => (units[unit]?.includes(i) && i !== cell ? v : 0)),
    given: NO_GIVEN,
    cell,
    unit,
    picks,
    ask: ['Which number is missing?', line],
    right: [`It’s ${String(answerAt(cell))}.`, after.replace('{kind}', kind)],
  };
}

/** The square whose notes are written (row 2, column 6), and the one under it, which can only be one of the two. */
export const NOTES_CELL = 14;
export const NOTES_NEXT = 23;
const SEES_CELL = 9;
/** What the square with notes could be. */
export const MAYBE: readonly number[] = couldBe(withPlaced(SEES_CELL), NOTES_CELL);

export const ASKS: Readonly<Record<3 | 4 | 5 | 6 | 8 | 9, Ask>> = {
  3: oneGap(
    4,
    38,
    [2, 4, 6, 9],
    'This row has every number from 1\u00a0to\u00a09 but one.',
    'Now the {kind} has 1\u00a0to\u00a09, once each.',
  ),
  4: oneGap(
    15,
    51,
    [1, 3, 5, 9],
    'A column works the same way: 1\u00a0to\u00a09, once each.',
    'Now the {kind} has 1\u00a0to\u00a09, once each.',
  ),
  5: oneGap(
    22,
    49,
    [2, 5, 7, 8],
    'So does a box: 1\u00a0to\u00a09, once each.',
    'Rows, columns and boxes all work the same way.',
  ),
  6: {
    values: PUZZLE,
    given: GIVEN,
    cell: SEES_CELL,
    picks: [1, 5, 8, 9],
    ask: ['What goes in the pink square?', 'It has to fit its row, its column and its box.'],
    right: [
      `It’s ${String(answerAt(SEES_CELL))}.`,
      'Every other number is already in its row, column or box. We say the square sees them.',
    ],
  },
  8: {
    values: withPlaced(SEES_CELL),
    given: GIVEN,
    cell: NOTES_NEXT,
    picks: MAYBE,
    ask: ['What goes in the pink square?', 'Look along its row, its column and its box.'],
    right: [
      `It’s ${String(answerAt(NOTES_NEXT))}.`,
      `The square with your notes sees it, so the note ${String(answerAt(NOTES_NEXT))} goes.`,
    ],
  },
  9: {
    values: withPlaced(SEES_CELL, NOTES_NEXT),
    given: GIVEN,
    cell: NOTES_CELL,
    picks: MAYBE,
    ask: ['Now only one note is left.', 'So what goes in this square?'],
    right: [`It’s ${String(answerAt(NOTES_CELL))}.`, 'Notes help you keep track.'],
  },
};
export const isAsk = (step: number): step is keyof typeof ASKS => step in ASKS;

const orList = (ds: readonly number[]) => ds.join('\u00a0or\u00a0');
/** Step 7, writing notes, and what steps 7 and 8 say about the Notes key. */
export const NOTES = {
  values: withPlaced(SEES_CELL),
  cell: NOTES_CELL,
  off: ['Write a note when you’re not sure.', `This square could be ${orList(MAYBE)}. Turn on Notes.`] as Words,
  on: ['Write a note when you’re not sure.', `This square could be ${orList(MAYBE)}. Write both.`] as Words,
  done: ['Write a note when you’re not sure.', 'A note is a number the square could be.'] as Words,
  /** a number pressed with Notes the wrong way round */
  early: ['Turn on Notes first.', 'With Notes off, a number fills the square.'] as Words,
  late: ['Turn off Notes first.', 'With Notes on, a number goes in small.'] as Words,
  /** step 8 opens with Notes still on */
  still: ['This square can only be one number.', 'Turn off Notes, so you can place it.'] as Words,
} as const;

/** What a wrong number gets: the number it clashes with, the line it's seen along, and the rule. A step about one row,
 *  column or box says that one, even when another is nearer. */
export function clash(ask: Ask, n: number): { cell: number; unit: number; words: Words } | null {
  const own = ask.unit === undefined ? undefined : units[ask.unit]?.find((k) => ask.values[k] === n);
  if (ask.unit !== undefined && own !== undefined)
    return { cell: own, unit: ask.unit, words: clashSay(n, kindOf(ask.unit)) };
  const s = seenIn(ask.values, ask.cell, n);
  if (!s) return null;
  const unit = { row: row(ask.cell), column: 9 + col(ask.cell), box: 18 + box(ask.cell) }[s.where];
  return { cell: s.cell, unit, words: clashSay(n, s.where) };
}

// ---------------------------------------------------------------- the first sudoku

export interface IntroGrid {
  values: number[];
  given: boolean[];
}
/** The whole puzzle solved but for a few squares. */
export const FIRST_GAPS: readonly number[] = [2, 13, 24, 37, 43, 58, 69, 80].filter((i) => !GIVEN[i]);
export function firstSudoku(): IntroGrid {
  return {
    values: SOLUTION.map((v, i) => (FIRST_GAPS.includes(i) ? 0 : v)),
    given: SOLUTION.map((_, i) => !FIRST_GAPS.includes(i)),
  };
}
/** Its hint: a row, column or box with one gap left, and the gap. */
export function oneGapArea(vals: readonly number[]): { unit: number; cell: number; kind: Where } | null {
  for (let u = 0; u < 27; u++) {
    const gaps = (units[u] ?? []).filter((i) => !vals[i]);
    if (gaps.length === 1 && gaps[0] !== undefined) return { unit: u, cell: gaps[0], kind: kindOf(u) };
  }
  return null;
}
