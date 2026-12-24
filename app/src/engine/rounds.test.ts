import { describe, expect, it } from 'vitest';
import {
  S,
  boardKey,
  nextPractice,
  pool,
  resumePractice,
  roundBoards,
  savePractice,
  spotTaps,
  startPractice,
  submitQuestion,
  type LessonProgress,
  type PracticeState,
  type Technique,
} from './index';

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
  // Codex R5 #4: a fresh round at 248 asked 6, 5, 7, 2, 2, 2: its why questions had taken the box boards with other
  // numbers, and the two box Finds had only 2s left. Hundreds of fresh rounds, with and without "One more like this"
  // (whose questions count too): no number three times.
  it('Scanning: no number three times in a fresh round, "One more like this" included (Codex R5 #4)', () => {
    for (const ts of [248, ...Array.from({ length: 400 }, (_, k) => k * 13)])
      for (const retry of [false, true]) {
        let s = startPractice(S.SCAN, ts);
        const numbers: number[] = [];
        let k = 0;
        while (s.round.task) {
          const q = s.round.task;
          const d = q.x.move?.put?.[1];
          if (d !== undefined) numbers.push(d);
          s = nextPractice(s, retry && !q.retry && k++ % 2 === 0);
        }
        for (const d of numbers)
          expect(numbers.filter((x) => x === d).length, `${String(ts)}: ${numbers.join(', ')}`).toBeLessThanOrEqual(2);
      }
  });
});

// C19 (Codex R5 #3): after a wrong yes-or-no, "One more like this" dealt a new board in the same slot with the slot's
// answer, so the first board gave the second one's answer away. It's a yes or a no of its own now, still in that slot,
// on a board the round hasn't shown, and the slot still isn't right first time.
describe('a yes-or-no asked again after a miss has its own answer (C19)', () => {
  const yesNo = Object.values(S).filter(
    (v): v is Technique => typeof v === 'number' && !spotTaps(v) && pool(v, 'none').length > 0,
  );
  it('there are yes-or-no skills to test (Full notes and Elimination among them)', () => {
    expect(yesNo).toEqual(expect.arrayContaining([S.NOTES, S.ELIM]));
  });
  it.each(yesNo)('skill %i: both answers come up again after a miss, in the slot, on a new board', (t) => {
    const again: boolean[] = [];
    let differs = 0;
    for (let ts = 0; ts < 50; ts++) {
      let s: PracticeState = startPractice(t, ts);
      while (s.round.task && !(s.round.task.kind === 'spot' && !spotTaps(t))) s = nextPractice(s);
      const q = s.round.task;
      if (!q) continue;
      const yes = q.src.pk !== 'none';
      const missed = submitQuestion({ ...q, yes: yes ? 0 : 1 }).question;
      expect(missed.state).toBe('wrong');
      const before = roundBoards({ ...s.round, hist: [...s.round.hist, missed] });
      const next = nextPractice({ ...s, round: { ...s.round, task: missed } }, true);
      const r = next.round.task;
      if (!r) throw new Error('no question dealt');
      expect(r.kind).toBe('spot');
      expect(r.retry).toBe(true);
      expect(next.round.i).toBe(s.round.i);
      expect(before.has(boardKey(r.src.t, r.src.pk, r.src.idx))).toBe(false);
      // a saved round comes back on the same board
      expect(resumePractice(t, savePractice(next.round))?.round.task?.src).toEqual(r.src);
      const yes2 = r.src.pk !== 'none';
      again.push(yes2);
      if (yes2 !== yes) differs++;
      // right this time: the slot still isn't right first time
      const right = submitQuestion({ ...r, yes: yes2 ? 1 : 0 }).question;
      expect(right.state).toBe('right');
      let end = nextPractice({ ...next, round: { ...next.round, task: right } });
      while (end.round.task) end = nextPractice(end);
      expect(end.round.hist.filter((h) => h.qi === q.qi).every((h) => h.retry || h.state !== 'right')).toBe(true);
    }
    expect(again).toContain(true);
    expect(again).toContain(false);
    expect(differs).toBeGreaterThan(0);
    expect(differs).toBeLessThan(again.length);
  });
});

// Looking back at earlier answers is gone (the clean direction, 12/24): a round saved while doing it opens on its question.
describe('a round saved while looking back at an answer', () => {
  it('opens on the question still to answer, and saves the same answers', () => {
    const s = nextPractice(startPractice(S.HIDDEN_SINGLE, 1000));
    const saved = savePractice(s.round);
    const back = resumePractice(S.HIDDEN_SINGLE, { ...saved, view: 0 });
    expect(back?.round.task?.qi).toBe(1);
    expect(back && savePractice(back.round)).toEqual(saved);
  });
});
