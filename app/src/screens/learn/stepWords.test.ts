import { cleanup, render } from '@testing-library/react';
import { createElement } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import type { WatchStep } from '../../engine';
import { StepWords } from './StepWords';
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

describe('colored words', () => {
  afterEach(cleanup);
  it('keep the space before and after them, so none runs into the next ("intwo", T15)', () => {
    const step: WatchStep = {
      id: 'x',
      part: 'what',
      h: 'Corners',
      p: 'They fit in {beam|row 2} and {beam|row 8}, so these are <b>corners</b>. {open|Two} of them see it.',
    };
    const { container } = render(createElement(StepWords, { step }));
    const said = container.querySelector('p')?.textContent.replace(/\u00a0/g, ' ');
    expect(said).toBe('They fit in row 2 and row 8, so these are corners. Two of them see it.');
    expect([...container.querySelectorAll('.teach-word')].map((w) => w.textContent)).toEqual(['row 2', 'row 8', 'Two']);
  });
});
