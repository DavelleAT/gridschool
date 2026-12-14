// feedback(): one sound per real moment, Right climbs with a run and resets on wrong.
import { beforeEach, describe, expect, it, vi } from 'vitest';

const played: [string, number][] = [];
vi.mock('./sound', () => ({
  playSound: (n: string, step = 0) => played.push([n, step]),
}));
vi.mock('./haptics', () => ({ buzz: vi.fn() }));
vi.mock('./pip/pipBus', () => ({ pip: { react: vi.fn() } }));

import { feedback, resetRun } from './feedback';
import { buzz } from './haptics';

describe('feedback funnel', () => {
  beforeEach(() => {
    played.length = 0;
    resetRun();
    vi.mocked(buzz).mockClear();
  });
  it('one sound per call, with the sound set of the moment', () => {
    for (const m of ['tap', 'place', 'unit', 'solved', 'best', 'mastered'] as const) feedback(m);
    expect(played.map((p) => p[0])).toEqual(['tap', 'place', 'unit', 'solved', 'best', 'mastered']);
  });
  it('right climbs a step per right in a row; wrong starts it over', () => {
    feedback('right');
    feedback('right');
    feedback('unit');
    feedback('right');
    feedback('wrong');
    feedback('right');
    expect(played.filter((p) => p[0] === 'right').map((p) => p[1])).toEqual([0, 1, 3, 0]);
  });
  it('a tap makes a sound but no haptic', () => {
    feedback('tap');
    expect(buzz).not.toHaveBeenCalled();
    feedback('place');
    expect(buzz).toHaveBeenCalledTimes(1);
  });
});
