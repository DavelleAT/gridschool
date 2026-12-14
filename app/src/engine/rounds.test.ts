import { describe, expect, it } from 'vitest';
import { S, nextPractice, startPractice, type LessonProgress, type Technique } from './index';

/** Rounds played one after another: the boards and the numbers each one asked. */
function play(t: Technique, rounds: number, seed: number) {
  let lesson: LessonProgress = {};
  return Array.from({ length: rounds }, (_, n) => {
    let s = startPractice(t, seed + n * 977, lesson);
    const boards: string[] = [];
    const numbers: number[] = [];
    while (s.round.task) {
      const q = s.round.task;
      boards.push(q.src.pk + ':' + String(q.src.idx));
      const d = q.x.move?.put?.[1];
      if (d !== undefined) numbers.push(d);
      s = nextPractice(s);
    }
    lesson = s.lesson;
    return { boards, numbers };
  });
}

describe('a singles round varies its boards and numbers (owner: 4, 9, 5, 9, 5, 9)', () => {
  it.each([S.NAKED_SINGLE, S.HIDDEN_SINGLE])('skill %i: no board twice, no number more than twice', (t) => {
    for (const seed of [1000, 4321, 12345, 55555, 90001])
      for (const r of play(t, 4, seed)) {
        expect(new Set(r.boards).size).toBe(r.boards.length);
        for (const d of r.numbers) expect(r.numbers.filter((x) => x === d).length).toBeLessThanOrEqual(2);
      }
  });
});
