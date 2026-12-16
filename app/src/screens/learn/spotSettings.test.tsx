import { cleanup, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { S, checkSpot, startSpot, type OpenSpot, type SpotRun } from '../../engine';
import type { SaveV1 } from '../../save';
import { freshSave } from '../../save/model';
import { keepOpenSkills, putSpotChanges, putSpotSettings, spotResumed, spotSettingsOf } from './spotSettings';
import { SpotTimer } from './SpotTimer';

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

describe('A16: the stopped ring and the best are the same number', () => {
  it('3.8 seconds: the ring stops at 3 and the best is 3; under a second is 1 on both', () => {
    const s = freshSave();
    for (const [ms, secs] of [
      [3800, 3],
      [800, 1],
    ] as const) {
      const { state, run } = startSpot(S.POINTING, spotSettingsOf(s), 1000);
      const r = open(run);
      const right = { ...r.task, sel: new Set<number>(r.task.x.move?.key ?? []) };
      const done = checkSpot(r, right, state, 1000 + ms);
      expect(done.state.skills[S.POINTING]?.fast).toBe(secs);
      render(<SpotTimer run={done.run} />);
      expect(screen.getByRole('timer').textContent).toBe(`${String(secs)}s`); // with its unit (C35)
      cleanup();
    }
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

describe('a Spot stream opened a while ago writes only its own skill (review 4, A2)', () => {
  it('another skill’s newer Spot progress, the counters and Keep sharp stay as they are now', () => {
    // X-Wing's Spot practice was started on this phone
    const old: SaveV1 = putSpotSettings(startSpot(S.XWING, spotSettingsOf(freshSave()), 0).state)(freshSave());
    // this tab opens Pointing's stream from the save as it was
    const from = spotSettingsOf(old);
    const mine = startSpot(S.POINTING, from, 0);
    // meanwhile another tab moved X-Wing's Spot on and counted Keep sharp rounds
    const lesson = old.learn.lessons.xwing;
    const spot = lesson?.spot;
    if (!lesson || !spot) throw new Error('no spot');
    const xwing = { ...spot, streak: spot.streak + 3, n: spot.n + 4 };
    const now: SaveV1 = {
      ...old,
      learn: {
        ...old.learn,
        how: { ...old.learn.how, keep: old.learn.how.keep + 2 },
        lessons: { ...old.learn.lessons, xwing: { ...lesson, spot: xwing } },
      },
    };
    const after = putSpotChanges(from, mine.state)(now);
    expect(after.learn.lessons.xwing?.spot).toEqual(xwing);
    expect(after.learn.how.keep).toBe(now.learn.how.keep);
    expect(after.learn.lessons.pointing?.spot).toEqual(mine.state.skills[S.POINTING]);
    // the whole old copy, as before, put X-Wing back
    expect(putSpotSettings(mine.state)(now).learn.lessons.xwing?.spot).toEqual(spot);
  });
});
