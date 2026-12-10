import { describe, expect, it } from 'vitest';
import {
  NOTES_CELL,
  NOTES_NEXT,
  SEES_CELL,
  SOLUTION,
  couldBe,
  firstSudoku,
  midGame,
  notesGame,
  missingFrom,
  oneGapArea,
  rowLeaves,
  RULE_BOX,
  RULE_COL,
  RULE_ROW,
  FIRST_GAPS,
  clashArea,
  seenIn,
} from './introLogic';

describe('the intro boards', () => {
  it('screen 3: the row misses a 5, the box a 2 (as D-screens draws them)', () => {
    expect(missingFrom(RULE_ROW)).toBe(5);
    expect(missingFrom(RULE_BOX)).toBe(2);
    for (const nine of [RULE_ROW, RULE_BOX]) expect(new Set(nine.filter(Boolean)).size).toBe(8);
  });
  it('screens 2-5 (D7): every digit already on the board is a given, so only what the player places is violet', () => {
    const g = midGame();
    expect(g.given).toEqual(g.values.map((v) => v > 0));
  });
  it('screen 4: the outlined square can only be one digit, and its row alone leaves more', () => {
    const g = midGame();
    expect(couldBe(g.values, SEES_CELL)).toEqual([SOLUTION[SEES_CELL]]);
    expect(rowLeaves(g.values, SEES_CELL).length).toBeGreaterThan(1);
    const right = SOLUTION[SEES_CELL] ?? 0;
    for (let d = 1; d <= 9; d++) if (d !== right) expect(seenIn(g.values, SEES_CELL, d)).not.toBeNull();
  });
  it('screen 5: the square could be two digits, and its neighbor takes one of them', () => {
    const g = midGame();
    expect(couldBe(g.values, NOTES_CELL)).toHaveLength(2);
    expect(couldBe(g.values, NOTES_NEXT)).toEqual([SOLUTION[NOTES_NEXT]]);
    const after = [...g.values];
    after[NOTES_NEXT] = SOLUTION[NOTES_NEXT] ?? 0;
    expect(couldBe(after, NOTES_CELL)).toEqual([SOLUTION[NOTES_CELL]]);
  });
  it('screen 6: six gaps, and a hint always finds an area with one gap', () => {
    const g = firstSudoku();
    expect(g.values.filter((v) => !v)).toHaveLength(6);
    expect(oneGapArea(g.values)).not.toBeNull();
  });
});

describe('screen 5 starts where screen 4 left off (T16)', () => {
  it('the 7 placed on screen 4 is still there, and the notes lesson is unchanged', () => {
    const g = notesGame();
    expect(g.values[SEES_CELL]).toBe(SOLUTION[SEES_CELL]);
    expect(g.given[SEES_CELL]).toBe(false);
    expect(couldBe(g.values, NOTES_CELL)).toEqual(couldBe(midGame().values, NOTES_CELL));
    expect(couldBe(g.values, NOTES_NEXT)).toEqual(couldBe(midGame().values, NOTES_NEXT));
  });
});

describe('R11 + R2: the intro says why, and its hint goes further', () => {
  it('screen 3 has a row, a column and a box, each missing a different number', () => {
    expect([RULE_ROW, RULE_COL, RULE_BOX].map(missingFrom)).toEqual([5, 8, 2]);
    expect(new Set(RULE_COL.filter(Boolean)).size).toBe(8);
  });
  it('screen 5: the square to the right can’t be the other note, because its column has one', () => {
    const g = notesGame();
    const maybe = couldBe(g.values, NOTES_CELL);
    const next = SOLUTION[NOTES_NEXT] ?? 0;
    const other = maybe.find((d) => d !== next) ?? 0;
    expect(NOTES_NEXT % 9).toBeGreaterThan(NOTES_CELL % 9);
    expect(seenIn(g.values, NOTES_NEXT, other)?.where).toBe('column');
  });
  it('screen 6: a wrong digit’s clash is found in its row, column or box', () => {
    const g = firstSudoku();
    const i = FIRST_GAPS[0];
    // a digit the row already has
    const d = g.values.find((v, k) => v && Math.floor(k / 9) === Math.floor(i / 9)) ?? 1;
    const vals = g.values.map((v, k) => (k === i ? d : v));
    expect(clashArea(vals, i)).toEqual({ unit: Math.floor(i / 9), where: 'row' });
  });
});
