/* eslint-disable @typescript-eslint/no-non-null-assertion -- a board without a move or notes should fail the test */
import { describe, expect, it } from 'vitest';
import { S, buildDrillTask, values, type Technique } from './index';
import { checkTask } from './check';

// C22 (Review 4, fresh eyes #51): a first Check with a wrong note picked and a right one left out explained the wrong
// one only; the miss came up on the next Check.
describe('an erase question names every miss at once (C22)', () => {
  it.each([S.ELIM, S.POINTING, S.NAKED_SUBSET] as Technique[])('skill %i', (t) => {
    const task = buildDrillTask(t, 'cut', 'drill', 0);
    const mv = task.x.move!;
    const want = mv.cut.map((c) => c.join(':'));
    // a note that stays: in a square the move doesn't touch
    const m = task.x.m!;
    const i = m.findIndex((v, k) => v && !mv.key.includes(k) && !mv.cut.some(([j]) => j === k));
    const keep = `${String(i)}:${String(values(m[i]!)[0])}`;
    // every note to erase but one, and the one that stays
    const both = { ...task, cuts: new Set([...want.slice(1), keep]) };
    expect(checkTask(both)).toBe(false);
    expect(both.fb?.text).toMatch(/^Keep the \d/);
    expect(both.fb?.text).toMatch(/ And one more note needs to go\.$/);
    // only the wrong one: no "And …"
    const wrong = { ...task, cuts: new Set([...want, keep]) };
    checkTask(wrong);
    expect(wrong.fb?.text).not.toMatch(/ And /);
  });
});
