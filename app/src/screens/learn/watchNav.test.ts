import { describe, expect, it } from 'vitest';
import { S, walkthrough } from '../../engine';
import { capText, swipeStep } from './watchNav';

describe('Watch swipe', () => {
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

// C39 (Review 4, fresh eyes #27): the "In short" chip, then "In short: …" in the caption under it.
describe('the In short step says it once (C39)', () => {
  it('drops the caption’s prefix on the In short step only', async () => {
    const frames = await walkthrough(S.SCAN);
    const short = frames.find((f) => f.short);
    expect(short && capText(short)).toBe(
      'When every empty square but one in a row, column or box sees a 3, the 3 goes in that one.',
    );
    for (const f of frames.filter((f) => !f.short)) expect(capText(f)).toBe(f.cap);
  });
});
