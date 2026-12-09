import { describe, expect, it } from 'vitest';
import { S, startPractice, type DrillQuestion, type PracticeRound } from '../../engine';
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
  const clean = firstN >= 5 && !kinds.some((k) => k === 'hint' || k === 'shown');
  return { ...base, i: kinds.length, task: null, hist, plan: base.plan.slice(0, kinds.length), clean, wasMastered };
}

describe('the round end (step 7 round-end design)', () => {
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
    expect(r.say).toBe('That one counts!');
    expect(r.applyLeft).toBe(1);
  });

  it('not clean: 4 of 5 toward counting it, 1 to go; a hint is pink; each tile opens its own answer', () => {
    const r = roundEnd(finished(['first', 'later', 'first', 'hint', 'first', 'first']), {});
    expect(r.state).toBe('again');
    expect(r.tiles.map((x) => x.kind)).toEqual(['first', 'later', 'first', 'hint', 'first', 'first']);
    expect(r.first).toBe(4);
    expect(r.meter).toEqual({ on: 4, of: 5, left: 1 });
    expect(r.pose).toBe('thinking');
    // question 2 was answered twice (a wrong try, then right on the retry): its tile opens the first answer
    expect(r.tiles.map((x) => x.view)).toEqual([0, 1, 3, 4, 5, 6]);
  });

  it('a question never got right is "missed", and the answer shown counts as help', () => {
    const r = roundEnd(finished(['first', 'missed', 'shown', 'first', 'first', 'first']), {});
    expect(r.tiles.map((x) => x.kind)).toEqual(['first', 'missed', 'hint', 'first', 'first', 'first']);
  });

  it('only a hint kept it from counting: the meter, plus the engine’s hint line', () => {
    const r = roundEnd(finished(['first', 'first', 'first', 'first', 'hint', 'first']), {});
    expect(r.state).toBe('again');
    expect(r.meter).toEqual({ on: 5, of: 5, left: 0 });
    expect(r.hinted).toBe(true);
    expect(roundEnd(finished(['first', 'later', 'missed', 'first', 'first', 'first']), {}).hinted).toBe(false);
  });

  it('a skill already passed or mastered: a "stays sharp" round, no checklist or meter', () => {
    expect(
      roundEnd(finished(['first', 'first', 'first', 'first', 'first', 'first'], true), { mastered: true, passed: true })
        .state,
    ).toBe('sharp');
    expect(roundEnd(finished(['first', 'missed', 'missed', 'first', 'first', 'first']), { passed: true }).state).toBe(
      'sharp',
    );
  });
});
