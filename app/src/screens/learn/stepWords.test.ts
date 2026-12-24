import { describe, expect, it } from 'vitest';
import { lastTwo } from './stepView';

describe('a lesson’s explanation never ends in a word on its own line', () => {
  it.each([
    ['so the 3 goes in the one that’s left.', 'so the 3 goes in the one that’s~left.'],
    ['line up in two {beam|columns}.', 'line up in two~{beam|columns}.'],
    ['These are <b>corner notes</b>.', 'These are <b>corner~notes</b>.'],
    ['We say it is <b>hidden</b>.', 'We say it is~<b>hidden</b>.'],
    ['in {beam|row 2}. Tap it.', 'in {beam|row 2}. Tap~it.'],
    ['Two are both in {beam|row 8}.', 'Two are both in {beam|row~8}.'], // already kept in one piece
    ['you have an X-Wing.', 'you have an~X-^Wing.'],
    ['An XY-Wing uses three squares.', 'An XY-^Wing uses three~squares.'], // nor a line in "XY-"
    ['One', 'One'],
  ])('%s', (p, out) => {
    expect(lastTwo(p)).toBe(out.replace('~', '\u00a0').replace('^', '\u2060'));
  });
});
