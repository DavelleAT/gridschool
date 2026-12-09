import { describe, expect, it } from 'vitest';
import { S, checkSpot, startSpot, type OpenSpot, type SpotRun } from '../../engine';
import type { SaveV1 } from '../../save';
import { freshSave } from '../../save/model';
import { keepOpenSkills, putSpotSettings, spotResumed, spotSettingsOf } from './spotSettings';

const open = (r: OpenSpot | null): SpotRun => {
  if (!r || 'enough' in r) throw new Error('no board');
  return r;
};

describe('Spot practice after a reload (audit A8)', () => {
  it('a board already shown is a resumed board; the next one is not', () => {
    let s: SaveV1 = freshSave();
    const first = startSpot(S.POINTING, spotSettingsOf(s), 0);
    expect(spotResumed(spotSettingsOf(s), S.POINTING)).toBe(false);
    s = putSpotSettings(first.state)(s);
    expect(spotResumed(spotSettingsOf(s), S.POINTING)).toBe(true);
  });

  it('a resumed board without its clock sets no best time; a fresh one does', () => {
    const s = freshSave();
    const { state, run } = startSpot(S.POINTING, spotSettingsOf(s), 1000);
    const r = open(run);
    const right = { ...r.task, sel: new Set<number>(r.task.x.move?.key ?? []) };
    const fresh = checkSpot(r, right, state, 5000);
    expect(fresh.state.skills[S.POINTING]?.fast).toBe(4);
    const resumed = { ...r };
    delete resumed.t0;
    const again = checkSpot(resumed, right, state, 5000);
    expect(again.state.skills[S.POINTING]?.fast).toBeUndefined();
  });
});

describe('Keep sharp after a reload (audit A9)', () => {
  const withAnswer = (st: 'right' | 'open'): SaveV1 => {
    const s = freshSave();
    const ans = {
      id: 'nakedsingle',
      n: 3,
      lv: 1 as const,
      find: true as const,
      yes: null,
      sel: [],
      st,
      hint: 0,
      tries: 1,
      counted: true,
      broke: false,
      up: 0 as const,
    };
    return { ...s, learn: { ...s.learn, keep: { ...s.learn.keep, id: 'nakedsingle', ans } } };
  };
  it('an answered board for a skill that just left the mix still opens', () => {
    expect(keepOpenSkills(withAnswer('right'), [S.POINTING])).toEqual([S.POINTING, S.NAKED_SINGLE]);
  });
  it('an unanswered board, or no saved board, deals from the mix alone', () => {
    expect(keepOpenSkills(withAnswer('open'), [S.POINTING])).toEqual([S.POINTING]);
    expect(keepOpenSkills(freshSave(), [S.POINTING])).toEqual([S.POINTING]);
  });
});
