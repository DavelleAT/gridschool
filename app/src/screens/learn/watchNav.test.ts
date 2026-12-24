import { describe, expect, it } from 'vitest';
import { S, walkthrough } from '../../engine';
import { capText, forPlayer, swipeStep } from './watchNav';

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
    // a lesson still in the old player: a step has no prefix to drop
    const frames = await walkthrough(S.SWORDFISH);
    const short = frames.find((f) => f.short);
    expect(short && capText(short)).toBe(
      'If a number’s {gold}places in three rows all fall in three columns, {red}erase it from the rest of those columns.',
    );
    for (const f of frames.filter((f) => !f.short)) expect(capText(f)).toBe(f.cap);
  });
});

// C24 (Review 4, fresh eyes #60): Naked pairs' Watch talked about center notes to a player who never took that
// optional lesson.
describe('steps about the optional mark lessons show only after them (C24)', () => {
  const f = (...ids: string[]) => ids.map((id) => ({ id }));
  const all = f('a', 'b', 'center-marks-connection', 'c', 'corner-marks-connection', 'd');
  it('left out until the lesson is watched, then shown', () => {
    expect(forPlayer(all, 0, { corner: false, center: false }).frames.map((x) => x.id)).toEqual(['a', 'b', 'c', 'd']);
    expect(forPlayer(all, 0, { corner: true, center: true }).frames).toHaveLength(6);
    expect(forPlayer(all, 0, { corner: false, center: true }).frames.map((x) => x.id)).toEqual([
      'a',
      'b',
      'center-marks-connection',
      'c',
      'd',
    ]);
  });
  it('resumes on the same step, or the one before a step left out', () => {
    expect(forPlayer(all, 3, { corner: false, center: false }).index).toBe(2); // c
    expect(forPlayer(all, 2, { corner: false, center: false }).index).toBe(1); // b
    expect(forPlayer(all, 5, { corner: false, center: false }).index).toBe(3); // d
  });
  it('Naked pairs: no center notes for a player without that lesson', async () => {
    const frames = (await walkthrough(S.NAKED_SUBSET)).filter(
      (x) => forPlayer([x], 0, { corner: false, center: false }).frames.length,
    );
    expect(frames.some((x) => /center note/i.test(x.cap))).toBe(false);
  });
});
