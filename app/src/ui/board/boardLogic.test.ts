import { describe, expect, it } from 'vitest';
import {
  MAX_EYES,
  beamTo,
  beamsOf,
  centerSize,
  clashSegments,
  clashWords,
  clashesOf,
  clearSegments,
  cellLabel,
  cleanDigits,
  cornerRows,
  finishedNumbers,
  lookTo,
  moveIndex,
  openEyes,
  parseGrid,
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

describe('finishedNumbers: which keys are spent', () => {
  const solved = parseGrid('534678912672195348198342567859761423426853791713924856961537284287419635345286179');
  it('is a number with all nine on the board', () => {
    expect([...finishedNumbers(solved)]).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);
    const v = [...solved];
    v[0] = 0; // a 5
    expect(finishedNumbers(v).has(5)).toBe(false);
  });
  it('not while one of them is shown as wrong, and not while two see each other', () => {
    expect(finishedNumbers(solved, new Set([0])).has(5)).toBe(false);
    const v = [...solved];
    [v[0], v[1]] = [3, 5]; // the 5 moves along its row: still nine, now two in one column
    expect(finishedNumbers(v).has(5)).toBe(false);
  });
});

describe('eyes', () => {
  const seers = [5, 7, 40, 80].map((cell) => ({ cell, at: 0 }));
  it('never more than two pairs: the rest turn green', () => {
    const { eyes, green } = openEyes(seers);
    expect(MAX_EYES).toBe(2);
    expect([...eyes.keys()]).toEqual([5, 7]);
    expect([...green]).toEqual([40, 80]);
  });
  it('eyes already on the board count', () => {
    expect([...openEyes(seers, 1).eyes.keys()]).toEqual([5]);
    expect(openEyes(seers, 2).eyes.size).toBe(0);
  });
  it('look at the square they explain', () => {
    expect(lookTo(0, 8)).toEqual([1, 0]);
    expect(lookTo(40, 4)).toEqual([0, -1]);
    expect(lookTo(80, 0)).toEqual([-1, -1]);
  });
});

describe('a clash', () => {
  const at = (cells: Record<number, number>) => Array.from({ length: 81 }, (_, i) => cells[i] ?? 0);
  it('finds every number in the way, the nearest first, and names the lines they share', () => {
    const v = at({ 0: 4, 2: 4, 72: 4, 40: 4 });
    expect(clashesOf(v, 0)).toEqual({ by: [2, 72], lines: ['row', 'column'] });
    expect(clashWords(4, ['row', 'column'], 2)).toBe('4s in its row and column already see this square.');
    expect(clashWords(4, ['box'], 1)).toBe('The 4 in its box already sees this square.');
  });
  it('a wrong number that clashes with nothing never gives the answer away', () => {
    expect(clashesOf(at({ 0: 4 }), 0).by).toEqual([]);
    expect(clashWords(4, [], 0)).toBe('Not 4. The 4 in this box goes in another square.');
  });
});

describe('beams', () => {
  it('a number looks along its row, its column and its box', () => {
    expect(beamsOf(40).map((b) => b.unit)).toEqual([4, 13, 22]);
    expect(beamTo(5, 14)).toMatchObject({ unit: 14, from: 5 });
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
  it('corner notes fill the top, then the bottom, and never the middle', () => {
    expect(cornerRows([1])).toEqual([[1], []]);
    expect(cornerRows([1, 2, 3])).toEqual([[1, 2], [3]]);
    expect(cornerRows([1, 2, 3, 4])).toEqual([
      [1, 2],
      [3, 4],
    ]);
    expect(cornerRows([1, 2, 3, 4, 5])).toEqual([
      [1, 2, 3],
      [4, 5],
    ]);
    expect(cornerRows([1, 2, 3, 4, 5, 6, 7, 8, 9]).map((r) => r.length)).toEqual([5, 4]);
  });
  it('center notes get smaller as they grow in number', () => {
    expect([1, 3, 4, 5, 6, 7, 9].map(centerSize)).toEqual([3, 3, 4, 6, 6, 9, 9]);
  });
});

describe('cellLabel: what a screen reader says', () => {
  it('says the row and column in words, then the digit and whose it is', () => {
    expect(cellLabel(0, cell({ value: 5, given: true }))).toBe('Row 1, column 1, 5, given');
    expect(cellLabel(80, cell({ value: 3 }))).toBe('Row 9, column 9, 3, yours');
    expect(cellLabel(11, cell({ value: 6, wrong: true }))).toBe('Row 2, column 3, 6, yours, mistake');
  });
  it('says empty, and the notes', () => {
    expect(cellLabel(40, cell())).toBe('Row 5, column 5, empty');
    expect(cellLabel(40, cell({ notes: [2, 4, 6] }))).toBe('Row 5, column 5, empty, notes 2 4 6');
    expect(cellLabel(40, cell({ corner: [1], center: [3, 4] }))).toBe(
      'Row 5, column 5, empty, corner notes 1, center notes 3 4',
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
