import { describe, expect, it } from 'vitest';
import { MAIN, S, nextLesson, nextToMaster, type Technique } from './index';

// review 4 C13: Mastered's "Next skill" pointed at the next skill in order even when it was already mastered
describe('nextToMaster (C13)', () => {
  const of = (ts: Technique[]) => (k: Technique) => ts.includes(k);

  it('passes over skills already mastered', () => {
    expect(nextLesson(S.NAKED_SUBSET)).toBe(S.HIDDEN_SUBSET);
    expect(nextToMaster(S.NAKED_SUBSET, of([S.NAKED_SUBSET, S.HIDDEN_SUBSET]))).toBe(S.POINTING);
  });

  it('is the next in order when that one isn’t mastered', () => {
    expect(nextToMaster(S.SCAN, of([S.SCAN]))).toBe(S.NOTES);
  });

  it('past the end, the first main skill still to master', () => {
    const allBut = MAIN.filter((k) => k !== S.ELIM);
    expect(nextToMaster(S.TOGETHER, of(allBut))).toBe(S.ELIM);
    expect(nextToMaster(S.XWING, of(allBut))).toBe(S.ELIM);
  });

  it('itself when everything is mastered', () => {
    expect(nextToMaster(S.TOGETHER, of([...MAIN]))).toBe(S.TOGETHER);
  });

  it('from the side branch, on to the main path', () => {
    expect(nextToMaster(S.CORNER, of([S.SCAN, S.CORNER, S.CENTER]))).toBe(S.NOTES);
  });
});
