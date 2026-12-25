// feedback(): one sound per real moment, with the numbers it's about; right ones in a row move on, and wrong starts over.
import { beforeEach, describe, expect, it, vi } from 'vitest';

const played: [string, { n?: number; row?: number[]; step?: number }][] = [];
vi.mock('./sound', () => ({
  playSound: (name: string, of = {}) => played.push([name, of]),
}));
vi.mock('./haptics', () => ({ buzz: vi.fn() }));

import { feedback, resetRun } from './feedback';
import { buzz } from './haptics';

describe('feedback funnel', () => {
  beforeEach(() => {
    played.length = 0;
    resetRun();
    vi.mocked(buzz).mockClear();
  });
  it('one sound per call, with the number it’s about', () => {
    for (const m of ['tap', 'place', 'right', 'wrong', 'unit', 'solved', 'best', 'mastered'] as const)
      feedback(m, { n: 7 });
    expect(played.map((p) => p[0])).toEqual(['tap', 'place', 'right', 'wrong', 'unit', 'solved', 'best', 'mastered']);
    expect(played.every((p) => p[1].n === 7)).toBe(true);
  });
  it('a finished row brings its nine numbers', () => {
    const row = [4, 3, 9, 5, 2, 7, 8, 1, 6];
    feedback('unit', { n: 9, row });
    expect(played[0]?.[1].row).toEqual(row);
  });
  it('right moves on with each right one in a row; wrong starts it over', () => {
    feedback('right');
    feedback('right');
    feedback('unit');
    feedback('right');
    feedback('wrong');
    feedback('right');
    expect(played.filter((p) => p[0] === 'right').map((p) => p[1].step)).toEqual([0, 1, 3, 0]);
  });
  it('rubbing a number out has no note of its own: a tap, and the same haptic', () => {
    feedback('place');
    expect(played.map((p) => p[0])).toEqual(['tap']);
    expect(buzz).toHaveBeenCalledWith('tap');
  });
  it('a tap makes a sound but no haptic', () => {
    feedback('tap');
    expect(buzz).not.toHaveBeenCalled();
    feedback('place', { n: 1 });
    expect(buzz).toHaveBeenCalledTimes(1);
  });
});
