import { describe, expect, it } from 'vitest';
import { units } from '../../engine';
import {
  ASKS,
  FIRST_GAPS,
  MAYBE,
  NOTES,
  NOTES_CELL,
  NOTES_NEXT,
  PUZZLE,
  SOLUTION,
  clash,
  couldBe,
  firstSudoku,
  oneGapArea,
  seenIn,
  sees,
} from './introLogic';

const steps = Object.entries(ASKS);

describe('How sudoku works: what each step asks', () => {
  it.each(steps)('step %s: one right number, and every other one is ruled out by a number the words name', (_, ask) => {
    const right = SOLUTION[ask.cell] ?? 0;
    expect(couldBe(ask.values, ask.cell)).toEqual([right]);
    expect(ask.right[0]).toBe(`It’s ${String(right)}.`);
    expect(clash(ask, right)).toBeNull();
    // typed on a laptop it can be any number, not only the ones on the buttons
    for (let n = 1; n <= 9; n++) {
      if (n === right) continue;
      const c = clash(ask, n);
      // a step about one row, column or box says that one; the others say the nearest
      const kinds = ['row', 'column', 'box'] as const;
      const where =
        ask.unit === undefined
          ? (seenIn(ask.values, ask.cell, n)?.where ?? '')
          : (kinds[Math.floor(ask.unit / 9)] ?? '');
      expect(c?.words).toEqual([
        `This ${String(n)} is in the same ${where}.`,
        `A ${where} can have only one ${String(n)}.`,
      ]);
      expect(ask.values[c?.cell ?? -1]).toBe(n);
      expect(units[c?.unit ?? -1]).toContain(ask.cell);
      expect(units[c?.unit ?? -1]).toContain(c?.cell);
      expect(sees(c?.cell ?? -1, ask.cell)).toBe(true);
    }
  });
  it.each(steps)('step %s: the right number is one of those to pick from, in order', (_, ask) => {
    expect(ask.picks).toContain(SOLUTION[ask.cell]);
    expect([...ask.picks].sort((a, b) => a - b)).toEqual(ask.picks);
    expect(new Set(ask.picks).size).toBe(ask.picks.length);
  });
  it('steps 3 to 5: a row, then a column, then a box (R11), eight of its numbers there and nothing else', () => {
    expect([3, 4, 5].map((k) => ASKS[k as 3 | 4 | 5].ask[1])).toEqual([
      expect.stringContaining('row'),
      expect.stringContaining('column'),
      expect.stringContaining('box'),
    ]);
    for (const k of [3, 4, 5] as const) expect(new Set(ASKS[k].values.filter(Boolean)).size).toBe(8);
    expect(new Set([3, 4, 5].map((k) => SOLUTION[ASKS[k as 3 | 4 | 5].cell])).size).toBe(3);
  });
  it('step 6 needs all three: its row, its column and its box each rule something out', () => {
    const by = ASKS[6].picks.flatMap((n) => seenIn(ASKS[6].values, ASKS[6].cell, n)?.where ?? []);
    expect(new Set(by)).toEqual(new Set(['row', 'column', 'box']));
  });
});

describe('notes', () => {
  it('step 7: the square could be two numbers, and step 6’s number is still there (T16)', () => {
    expect(couldBe(NOTES.values, NOTES_CELL)).toEqual(MAYBE);
    expect(MAYBE).toHaveLength(2);
    expect(NOTES.values[ASKS[6].cell]).toBe(SOLUTION[ASKS[6].cell]);
  });
  it('step 8: the square beside it can only be one of them, and takes that note away', () => {
    expect(ASKS[8].cell).toBe(NOTES_NEXT);
    expect(sees(NOTES_CELL, NOTES_NEXT)).toBe(true);
    expect(MAYBE).toContain(SOLUTION[NOTES_NEXT]);
  });
  it('step 9: the note that’s left is the answer', () => {
    expect(ASKS[9].cell).toBe(NOTES_CELL);
    expect(MAYBE.filter((n) => n !== SOLUTION[NOTES_NEXT])).toEqual([SOLUTION[NOTES_CELL]]);
  });
});

describe('the first sudoku', () => {
  it('has a few squares to go, none of them given, and a hint always finds an area with one gap', () => {
    const g = firstSudoku();
    expect(FIRST_GAPS.length).toBeGreaterThanOrEqual(4);
    expect(g.values.filter((v) => !v)).toHaveLength(FIRST_GAPS.length);
    expect(FIRST_GAPS.some((i) => PUZZLE[i])).toBe(false);
    const left = [...g.values];
    for (let k = 0; k < FIRST_GAPS.length; k++) {
      const a = oneGapArea(left);
      expect(a).not.toBeNull();
      if (a) left[a.cell] = SOLUTION[a.cell] ?? 0;
    }
    expect(left).toEqual(SOLUTION);
  });
});
