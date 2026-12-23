import { describe, expect, it } from 'vitest';
import {
  clashSegments,
  clearSegments,
  cellLabel,
  cleanDigits,
  cornerSlots,
  moveIndex,
  parseGrid,
  remainingCounts,
  sees,
  toggleNote,
  type CellState,
} from './boardLogic';

const cell = (over: Partial<CellState> = {}): CellState => ({
  value: 0,
  given: false,
  wrong: false,
  notes: [],
  corner: [],
  center: [],
  marks: [],
  ...over,
});

describe('moveIndex: arrow keys on the board', () => {
  it('moves one square each way', () => {
    expect(moveIndex(40, 'ArrowLeft')).toBe(39);
    expect(moveIndex(40, 'ArrowRight')).toBe(41);
    expect(moveIndex(40, 'ArrowUp')).toBe(31);
    expect(moveIndex(40, 'ArrowDown')).toBe(49);
  });
  it('stops at the edges (no wrapping into the next row)', () => {
    expect(moveIndex(9, 'ArrowLeft')).toBeNull();
    expect(moveIndex(17, 'ArrowRight')).toBeNull();
    expect(moveIndex(4, 'ArrowUp')).toBeNull();
    expect(moveIndex(76, 'ArrowDown')).toBeNull();
    expect(moveIndex(0, 'ArrowLeft')).toBeNull();
    expect(moveIndex(80, 'ArrowRight')).toBeNull();
  });
  it('Home/End go to the row ends, with Ctrl to the board corners', () => {
    expect(moveIndex(40, 'Home')).toBe(36);
    expect(moveIndex(40, 'End')).toBe(44);
    expect(moveIndex(40, 'Home', true)).toBe(0);
    expect(moveIndex(40, 'End', true)).toBe(80);
  });
  it('PageUp/PageDown go to the column ends', () => {
    expect(moveIndex(40, 'PageUp')).toBe(4);
    expect(moveIndex(40, 'PageDown')).toBe(76);
  });
  it('ignores other keys', () => {
    expect(moveIndex(40, 'a')).toBeNull();
    expect(moveIndex(40, 'Tab')).toBeNull();
  });
});

describe('remainingCounts: "n left" under each key', () => {
  it('counts 9 minus the copies on the board', () => {
    const v = parseGrid('53..7....6..195....98....6.8...6...34..8.3..17...2...6.6....28....419..5....8..79');
    const c = remainingCounts(v);
    expect(c).toHaveLength(9);
    // the givens: five 8s, three 1s...
    expect(c[7]).toBe(9 - v.filter((x) => x === 8).length);
    expect(c.reduce((a, b) => a + b, 0)).toBe(81 - v.filter(Boolean).length);
  });
  it('leaves wrong digits out, and never goes below 0', () => {
    const v = Array<number>(81).fill(0);
    v[0] = 4;
    v[1] = 4;
    expect(remainingCounts(v)[3]).toBe(7);
    expect(remainingCounts(v, new Set([1]))[3]).toBe(8);
    expect(remainingCounts(Array<number>(81).fill(2))[1]).toBe(0);
  });
});

describe('notes', () => {
  it('cleanDigits sorts, dedupes and drops anything outside 1-9', () => {
    expect(cleanDigits([6, 2, 2, 0, 10, 4])).toEqual([2, 4, 6]);
    expect(cleanDigits(undefined)).toEqual([]);
  });
  it('toggleNote adds and removes one digit', () => {
    expect(toggleNote([2, 6], 4)).toEqual([2, 4, 6]);
    expect(toggleNote([2, 4, 6], 4)).toEqual([2, 6]);
    expect(toggleNote(undefined, 9)).toEqual([9]);
  });
  it('corner marks fill corners, then edges, then the middle (the live app order)', () => {
    expect(cornerSlots([1, 2, 3], false).map(([s]) => s)).toEqual(['tl', 'tr', 'bl']);
    expect(cornerSlots([1, 2, 3, 4, 5, 6, 7, 8, 9], false).map(([s]) => s)).toEqual([
      'tl',
      'tr',
      'bl',
      'br',
      'tm',
      'bm',
      'ml',
      'mr',
      'mm',
    ]);
  });
  it('with center marks too, past six corner marks share the top and bottom middles', () => {
    expect(cornerSlots([1, 2, 3, 4, 5, 6, 7, 8], true)).toEqual([
      ['tl', [1]],
      ['tr', [2]],
      ['bl', [3]],
      ['br', [4]],
      ['tm', [5, 6]],
      ['bm', [7, 8]],
    ]);
  });
});

describe('cellLabel: what a screen reader says', () => {
  it('says the row and column in words, then the digit and whose it is', () => {
    expect(cellLabel(0, cell({ value: 5, given: true }))).toBe('Row 1, column 1, 5, given');
    expect(cellLabel(80, cell({ value: 3 }))).toBe('Row 9, column 9, 3, yours');
    expect(cellLabel(11, cell({ value: 6, wrong: true }))).toBe('Row 2, column 3, 6, yours, mistake');
  });
  it('says empty, and the notes or marks', () => {
    expect(cellLabel(40, cell())).toBe('Row 5, column 5, empty');
    expect(cellLabel(40, cell({ notes: [2, 4, 6] }))).toBe('Row 5, column 5, empty, notes 2 4 6');
    expect(cellLabel(40, cell({ corner: [1], center: [3, 4] }))).toBe(
      'Row 5, column 5, empty, corner marks 1, center marks 3 4',
    );
  });
  it('adds the lesson marks', () => {
    expect(cellLabel(7, cell({ notes: [1], marks: ['area', 'answer'] }))).toBe(
      'Row 1, column 8, empty, notes 1, in the area, answer',
    );
  });
});

describe('helpers', () => {
  it('sees: same row, column or box, never itself', () => {
    expect(sees(0, 8)).toBe(true);
    expect(sees(0, 72)).toBe(true);
    expect(sees(0, 20)).toBe(true);
    expect(sees(0, 21)).toBe(false);
    expect(sees(5, 5)).toBe(false);
  });
  it('parseGrid takes . or 0 for empty and needs 81 squares', () => {
    expect(parseGrid('1.0'.padEnd(81, '.')).slice(0, 3)).toEqual([1, 0, 0]);
    expect(() => parseGrid('123')).toThrow();
  });
});

describe('clashSegments (Codex C14)', () => {
  it('breaks around a number between the wrong one and its cause, and runs whole when nothing is between', () => {
    const v = Array<number>(81).fill(0);
    // row 1: a 4 at column 1, a 3 at column 2, the wrong 4 at column 3
    v[0] = 4;
    v[1] = 3;
    v[2] = 4;
    const across = clashSegments(2, 0, v);
    expect(across).toHaveLength(2);
    // no piece covers the 3's middle (x 1.5)
    for (const [x1, , x2] of across) expect(Math.min(x1, x2) > 1.5 || Math.max(x1, x2) < 1.5).toBe(true);
    v[1] = 0;
    expect(clashSegments(2, 0, v)).toHaveLength(1);
  });
});

it('merges overlapping gaps on a reversed line and keeps the endpoint clearances', () => {
  expect(
    clearSegments(
      [5, 2],
      [0, 2],
      [
        [2, 2, 1, 1],
        [3, 2, 1, 1],
        [4, 4, 1, 1],
      ],
      { startGap: 0.25, endGap: 0.5, minEdge: 0.1, minMiddle: 0.5 },
    ),
  ).toEqual([
    [4.75, 2, 4, 2],
    [1, 2, 0.5, 2],
  ]);
});
