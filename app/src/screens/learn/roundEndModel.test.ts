import { describe, expect, it } from 'vitest';
import {
  CHECKPOINTS,
  S,
  nextPractice,
  startCheckpoint,
  startPractice,
  type DrillQuestion,
  type PracticeRound,
} from '../../engine';
import { checkedSkills, roundCount, roundEnd, roundSteps } from './roundEndModel';

type Kind = 'first' | 'later' | 'hint' | 'missed' | 'shown';

/** A finished round of six for Hidden singles, each question answered as `kinds` says. */
function finished(kinds: Kind[], wasMastered = false): PracticeRound {
  const base = startPractice(S.HIDDEN_SINGLE, 1000).round;
  const task = base.task;
  if (!task) throw new Error('no question dealt');
  const hist: DrillQuestion[] = [];
  kinds.forEach((k, qi) => {
    const q = { ...task, qi };
    if (k === 'first') hist.push({ ...q, state: 'right', tries: 0, hint: 0 });
    if (k === 'hint') hist.push({ ...q, state: 'right', tries: 0, hint: 1 });
    if (k === 'shown') hist.push({ ...q, state: 'shown', tries: 0, hint: 0 });
    if (k === 'later') {
      hist.push({ ...q, state: 'wrong', tries: 1, hint: 0 });
      hist.push({ ...q, state: 'right', tries: 0, hint: 0, retry: true });
    }
    if (k === 'missed') hist.push({ ...q, state: 'wrong', tries: 1, hint: 0 });
  });
  const firstN = kinds.filter((k) => k === 'first').length;
  const clean = firstN >= 5; // a hint no longer voids the round (E6)
  return { ...base, i: kinds.length, task: null, hist, plan: base.plan.slice(0, kinds.length), clean, wasMastered };
}

describe('the round end (step 7 round-end design)', () => {
  it('each tile carries the number its question is about (placed, or erased); with several on one, all say which question', () => {
    const r0 = finished(['first', 'first', 'first']);
    const q0 = r0.hist[0];
    const m = q0?.x.move;
    if (!q0 || !m) throw new Error('no move');
    const at = (move: NonNullable<DrillQuestion['x']['move']>) => ({ ...q0, x: { ...q0.x, move } });
    const round = {
      ...r0,
      hist: [
        at({ ...m, put: [10, 7], cut: [] }),
        {
          ...at({
            ...m,
            put: null,
            cut: [
              [3, 4],
              [5, 4],
            ],
          }),
          qi: 1,
        },
        {
          ...at({
            ...m,
            put: null,
            cut: [
              [3, 4],
              [5, 8],
            ],
          }),
          qi: 2,
        },
      ],
    };
    expect(roundEnd(round, { passed: true }).tiles.map((x) => x.n)).toEqual([1, 2, 3]);
    // all of them about one number each: those numbers
    expect(roundEnd({ ...round, plan: round.plan.slice(0, 2) }, { passed: true }).tiles.map((x) => x.n)).toEqual([
      7, 4,
    ]);
  });
  it('a clean round that masters the skill: six tiles right first time', () => {
    const r = roundEnd(finished(['first', 'first', 'first', 'first', 'first', 'first']), {
      passed: true,
      mastered: true,
      cheer: true,
    });
    expect(r.state).toBe('mastered');
    expect(r.tiles.map((x) => x.right)).toEqual([true, true, true, true, true, true]);
    expect(r.first).toBe(6);
    expect(r.total).toBe(6);
  });

  it('a clean round, not mastered yet: a later try shows, and Use it is still to do', () => {
    const r = roundEnd(finished(['first', 'first', 'later', 'first', 'first', 'first']), { passed: true });
    expect(r.state).toBe('clean');
    expect(r.tiles[2]?.right).toBe(false);
    expect(r.applyLeft).toBe(1);
  });

  it('a hint no longer voids the round (E6): five right first time and one hinted counts', () => {
    const r = roundEnd(finished(['first', 'first', 'hint', 'first', 'first', 'first']), { passed: true });
    expect(r.state).toBe('clean');
    expect(r.tiles[2]?.right).toBe(false);
    expect(r.hinted).toBe(false);
  });

  it('a round short only by its hints says so', () => {
    const r = roundEnd(finished(['first', 'hint', 'hint', 'first', 'first', 'first']), {});
    expect(r.state).toBe('again');
    expect(r.hinted).toBe(true);
  });

  it('not clean: four right first time, the pass is five', () => {
    const r = roundEnd(finished(['first', 'later', 'first', 'hint', 'first', 'first']), {});
    expect(r.state).toBe('again');
    expect(r.tiles.map((x) => x.right)).toEqual([true, false, true, false, true, true]);
    expect(r.first).toBe(4);
  });

  it('a question never got right, and one whose answer was shown, aren’t right first time', () => {
    const r = roundEnd(finished(['first', 'missed', 'shown', 'first', 'first', 'first']), {});
    expect(r.tiles.map((x) => x.right)).toEqual([true, false, false, true, true, true]);
  });

  it('only a hint kept it from counting: says so; a miss too, and it’s not the hint', () => {
    const r = roundEnd(finished(['first', 'first', 'first', 'hint', 'hint', 'first']), {});
    expect(r.state).toBe('again');
    expect(r.hinted).toBe(true);
    expect(roundEnd(finished(['first', 'later', 'missed', 'first', 'first', 'first']), {}).hinted).toBe(false);
  });

  it('a skill already passed or mastered: a "stays sharp" round, no checklist', () => {
    expect(
      roundEnd(finished(['first', 'first', 'first', 'first', 'first', 'first'], true), { mastered: true, passed: true })
        .state,
    ).toBe('sharp');
    expect(roundEnd(finished(['first', 'missed', 'missed', 'first', 'first', 'first']), { passed: true }).state).toBe(
      'sharp',
    );
  });
});

// C27 (Review 4, fresh eyes #7): "Try another" after a miss asks one more like it in the same slot. The tile goes by the
// first one: the extra one is never right first time.
describe('a slot with another question in it goes by its first one (C27)', () => {
  it('missed, then the extra one right first time: not right first time, on the tile or the markers', () => {
    let s = startPractice(S.HIDDEN_SINGLE, 1000);
    const q = s.round.task;
    if (!q) throw new Error('no question dealt');
    s = nextPractice({ ...s, round: { ...s.round, task: { ...q, state: 'right', tries: 1 } } }, true);
    const more = s.round.task;
    expect(more?.retry).toBe(true);
    expect(roundCount(s.round)).toBe('Question 1 of 6, another one like it');
    expect(roundSteps(s.round)[0]).toBe('now');
    s = nextPractice({
      ...s,
      round: { ...s.round, task: { ...more, state: 'right', tries: 0, hint: 0 } as DrillQuestion },
    });
    expect(roundSteps(s.round).slice(0, 3)).toEqual(['missed', 'now', 'later']);
    expect(roundEnd(s.round, {}).tiles[0]?.right).toBe(false);
  });
});

describe('a level check’s skills', () => {
  it('in the order asked, each with how its questions went; Name the skill counts for the skill it asked for', () => {
    const play = (id: string, miss: number) => {
      const c = CHECKPOINTS.find((x) => x.id === id);
      if (!c) throw new Error('no check');
      let s = startCheckpoint(c, 1000);
      for (let i = 0; s.round.task; i++) {
        const q = s.round.task;
        s = nextPractice({
          ...s,
          round: { ...s.round, task: { ...q, state: i === miss ? 'shown' : 'right', tries: 0, hint: 0 } },
        });
      }
      return checkedSkills(s.round);
    };
    expect(play('basics', 1)).toEqual([
      { t: S.SCAN, right: [true] },
      { t: S.NAKED_SINGLE, right: [false, true] },
      { t: S.HIDDEN_SINGLE, right: [true] },
    ]);
    expect(play('intermediate', 9).map((x) => x.t)).not.toContain(S.TOGETHER);
  });
});
