import { describe, expect, it } from 'vitest';
import { S, nextPractice, roundSummary, startPractice, type DrillQuestion, type PracticeRound } from '../../engine';
import { roundEnd } from './roundEndModel';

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
  it('each tile carries the digit its question is about: the placed digit, the one erased, or 0 for several', () => {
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
    expect(roundEnd(round, { passed: true }).tiles.map((x) => x.digit)).toEqual([7, 4, 0]);
  });
  it('a clean round that masters the skill: six mint tiles, cheering, the mastered card', () => {
    const r = roundEnd(finished(['first', 'first', 'first', 'first', 'first', 'first']), {
      passed: true,
      mastered: true,
      cheer: true,
    });
    expect(r.state).toBe('mastered');
    expect(r.tiles.map((x) => x.kind)).toEqual(['first', 'first', 'first', 'first', 'first', 'first']);
    expect(r.say).toBe('Six for six!');
    expect(r.pose).toBe('cheering');
    expect(r.first).toBe(6);
    expect(r.total).toBe(6);
  });

  it('a clean round, not mastered yet: a later try is tang, and Use it is still to do', () => {
    const r = roundEnd(finished(['first', 'first', 'later', 'first', 'first', 'first']), { passed: true });
    expect(r.state).toBe('clean');
    expect(r.tiles[2]?.kind).toBe('later');
    // the card says it counts; Pip says it passed (T12: not "counts" twice)
    expect(r.say).toBe('Passed!');
    expect(r.applyLeft).toBe(1);
  });

  it('a hint no longer voids the round (E6): five right first time and one hinted counts', () => {
    const r = roundEnd(finished(['first', 'first', 'hint', 'first', 'first', 'first']), { passed: true });
    expect(r.state).toBe('clean');
    expect(r.tiles[2]?.kind).toBe('hint');
    expect(r.say).toBe('Passed!');
    expect(r.hinted).toBe(false);
  });

  it('a round short only by its hints says hinted questions don’t count as right first time', () => {
    const r = roundEnd(finished(['first', 'hint', 'hint', 'first', 'first', 'first']), {});
    expect(r.state).toBe('again');
    expect(r.hinted).toBe(true);
  });

  it('not clean: 1 more right first time to pass; a hint is pink; each tile opens its own answer', () => {
    const r = roundEnd(finished(['first', 'later', 'first', 'hint', 'first', 'first']), {});
    expect(r.state).toBe('again');
    expect(r.tiles.map((x) => x.kind)).toEqual(['first', 'later', 'first', 'hint', 'first', 'first']);
    expect(r.first).toBe(4);
    expect(r.left).toBe(1);
    expect(r.pose).toBe('thinking');
    // question 2 was answered twice (a wrong try, then right on the retry): its tile opens the first answer
    expect(r.tiles.map((x) => x.view)).toEqual([0, 1, 3, 4, 5, 6]);
  });

  it('a question never got right is "missed", and the answer shown counts as help', () => {
    const r = roundEnd(finished(['first', 'missed', 'shown', 'first', 'first', 'first']), {});
    expect(r.tiles.map((x) => x.kind)).toEqual(['first', 'missed', 'hint', 'first', 'first', 'first']);
  });

  it('only a hint kept it from counting: what’s left, plus the engine’s hint line', () => {
    const r = roundEnd(finished(['first', 'first', 'first', 'hint', 'hint', 'first']), {});
    expect(r.state).toBe('again');
    expect(r.left).toBe(1);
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

describe('one score line and one counts line (T12)', () => {
  const summary = (kinds: Kind[], L = {}) => roundSummary(finished(kinds), L);
  it('says how many were right first time and the pass mark once', () => {
    expect(summary(['first', 'later', 'first', 'hint', 'later', 'first']).tally).toBe(
      '3 right first time. Pass is 5 of 6',
    );
  });
  it('"Clean round!" only for six of six; five of six passes', () => {
    expect(summary(['first', 'first', 'first', 'first', 'first', 'first']).title).toBe('Clean round!');
    expect(summary(['first', 'first', 'later', 'first', 'first', 'first']).title).toBe('Round passed!');
    expect(summary(['first', 'later', 'later', 'first', 'first', 'first']).title).toBe('Round done');
  });
  it('a round short of the pass doesn’t restate the rule; a hint-only miss says why', () => {
    expect(summary(['first', 'later', 'later', 'first', 'first', 'first']).message).toBe('');
    expect(summary(['first', 'hint', 'hint', 'first', 'first', 'first']).message).toBe(
      'Questions with a hint don’t count as right first time.',
    );
  });
});

// C27 (Review 4, fresh eyes #7): a question swapped with "One more like this" (then "Try another") and the new one
// answered right first time showed "with a hint". The tile is the first question in that slot: pink only if that
// one had a hint or its answer shown; the extra question never counts and never makes a tile pink.
describe('a question swapped for one more like it is scored by the first one (C27)', () => {
  const swapped = (first: { hint: number; state: 'open' | 'shown' }) => {
    let s = startPractice(S.HIDDEN_SINGLE, 1000);
    const q = s.round.task;
    if (!q) throw new Error('no question dealt');
    s = { ...s, round: { ...s.round, task: { ...q, ...first, tries: 1 } } };
    s = nextPractice(s, true);
    const extra = s.round.task;
    if (!extra) throw new Error('no extra question');
    expect(extra.retry).toBe(true);
    s = { ...s, round: { ...s.round, task: { ...extra, state: 'right', tries: 0, hint: 0 } } };
    return roundEnd(
      { ...s.round, hist: [...s.round.hist, ...(s.round.task ? [s.round.task] : [])], plan: s.round.plan.slice(0, 1) },
      {},
    ).tiles[0]?.kind;
  };
  it('missed without help, the extra one right first time: "on a later try"', () => {
    expect(swapped({ hint: 0, state: 'open' })).toBe('later');
  });
  it('missed after a hint: "with a hint"', () => {
    expect(swapped({ hint: 1, state: 'open' })).toBe('hint');
  });
  it('its answer shown (Do it): "with a hint"', () => {
    expect(swapped({ hint: 0, state: 'shown' })).toBe('hint');
  });
});
