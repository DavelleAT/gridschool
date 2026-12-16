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

// C4 (Review 4, fresh eyes #5): question 6 of a Scanning round was question 2's board again. Its two Find questions
// keep to box boards; after a "Try another" or two the round had shown every box board, and the pick fell back to one.
describe('a round never shows a board twice, "Try another" included (C4)', () => {
  const skills = Object.values(S).filter((v): v is Technique => typeof v === 'number');
  it.each(skills)(
    'skill %i',
    (t) => {
      for (let seed = 0; seed < 40; seed++) {
        let lesson: LessonProgress = {};
        for (let r = 0; r < 3; r++) {
          let s = startPractice(t, seed * 7919 + r * 977, lesson);
          const boards: string[] = [];
          let k = 0;
          while (s.round.task) {
            const q = s.round.task;
            boards.push(q.x.p.b);
            // "Try another" on every other question that isn't one already: up to nine questions in a round
            s = nextPractice(s, !q.retry && (seed + k++) % 2 === 0);
          }
          expect(new Set(boards).size, `seed ${seed}, round ${r}`).toBe(boards.length);
          lesson = s.lesson;
        }
      }
    },
    20000,
  );
  it('Scanning varies its numbers: none more than twice in a round', () => {
    for (const seed of [1000, 4321, 12345, 55555, 90001])
      for (const r of play(S.SCAN, 4, seed))
        for (const d of r.numbers) expect(r.numbers.filter((x) => x === d).length).toBeLessThanOrEqual(2);
  });
});
