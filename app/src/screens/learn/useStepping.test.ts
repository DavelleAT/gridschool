import { describe, expect, it } from 'vitest';
import { swipeStep } from './useStepping';

describe('a swipe across a lesson', () => {
  it('left is next, right is back', () => {
    expect(swipeStep(-120, 10)).toBe(1);
    expect(swipeStep(90, -8)).toBe(-1);
  });
  it('a tap, a short drag or a scroll is not a swipe', () => {
    expect(swipeStep(0, 0)).toBe(0);
    expect(swipeStep(-20, 2)).toBe(0);
    expect(swipeStep(-80, 140)).toBe(0);
  });
});
