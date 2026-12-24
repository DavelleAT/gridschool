import { describe, expect, it } from 'vitest';
import { restoredLine, swapRows } from './restoreModel';

const sum = (learned: number, started: number, solved = 0, streak = 0, open = 0) => ({
  learned,
  started,
  solved,
  streak,
  open,
  empty: !(learned || started || solved || streak || open),
});

describe('Restore says whether anything came over (C20)', () => {
  it('skills, puzzles, a streak, or only an unfinished puzzle or lesson (R1-C9)', () => {
    for (const got of [sum(0, 20), sum(5, 8, 3, 2), sum(0, 0, 4), sum(0, 0, 0, 3), sum(0, 0, 0, 0, 1)])
      expect(restoredLine(got)).toBe('Progress restored.');
    // anything else the shared check counts as progress (a practice day, say) isn't "no progress" either
    expect(restoredLine({ ...sum(0, 0), empty: false })).toBe('Progress restored.');
  });
  it('nothing at all', () => {
    expect(restoredLine(sum(0, 0))).toBe('Restored. That code had no progress in it yet.');
  });
});

describe('the ask shows what changes before anything does (A9)', () => {
  it('skills learned always; the rest only when they change', () => {
    expect(swapRows(sum(5, 7, 12, 4), sum(0, 22, 12, 0))).toEqual([
      ['Skills mastered', 5, 0],
      ['Skills started', 7, 22],
      ['Day streak', 4, 0],
    ]);
    expect(swapRows(sum(2, 2), sum(2, 2))).toEqual([['Skills mastered', 2, 2]]);
  });
  it('R1-C9: a puzzle or lesson in progress that the code would replace shows', () => {
    expect(swapRows(sum(0, 0, 0, 0, 1), sum(0, 0))).toEqual([
      ['Skills mastered', 0, 0],
      ['In progress', 1, 0],
    ]);
  });
});
