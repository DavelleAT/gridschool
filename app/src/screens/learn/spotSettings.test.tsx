import { cleanup, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { S, checkSpot, freshSpot, startSpot, type OpenSpot, type SpotProgress, type SpotRun } from '../../engine';
import type { SaveV1, SpotProgress as SavedSpot } from '../../save';
import { makeBackupCode, readBackupCode } from '../../save/backup';
import { freshLesson } from '../../save/legacy';
import { freshSave, fromLegacy, parseSave, toLegacy } from '../../save/model';
import { keepOpenSkills, putSpotChanges, putSpotSettings, spotResumed, spotSettingsOf } from './spotSettings';
import { SpotClock } from './SpotClock';
import { secsSay } from './spotTime';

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

describe('a best time for each speed (owner, 12/24)', () => {
  /** X-Wing at `level`, its next board answered right in `secs`. */
  const solve = (spot: Partial<SpotProgress>, secs: number) => {
    const s = freshSave();
    s.learn.lessons.xwing = { ...freshLesson(), spot: { ...freshSpot(), ...spot } as SavedSpot };
    const { state, run } = startSpot(S.XWING, spotSettingsOf(s), 1000);
    const r = open(run);
    const right = { ...r.task, sel: new Set<number>(r.task.x.move?.key ?? []) };
    const done = checkSpot(r, right, state, 1000 + secs * 1000);
    return { best: done.run.best, spot: done.state.skills[S.XWING], save: putSpotSettings(done.state)(s) };
  };
  it('the first time at a speed is kept, and says nothing about a best it beat', () => {
    const one = solve({ level: 2, best: 2, fast: 9 }, 25);
    expect(one.spot).toMatchObject({ fast: 9, fast2: 25 });
    expect(one.spot?.fast3).toBeUndefined();
    expect(one.best).toBeFalsy();
  });
  it('only a faster time at the same speed is a new best', () => {
    expect(solve({ level: 2, best: 2, fast: 9, fast2: 25 }, 20)).toMatchObject({
      best: true,
      spot: { fast: 9, fast2: 20 },
    });
    const slower = solve({ level: 3, best: 3, fast: 9, fast2: 20, fast3: 30 }, 31);
    expect(slower.spot).toMatchObject({ fast: 9, fast2: 20, fast3: 30 });
    expect(slower.best).toBeFalsy();
  });
  it('a best from before is speed 1’s', () => {
    expect(solve({ fast: 12 }, 8)).toMatchObject({ best: true, spot: { fast: 8 } });
  });
  it('they’re all still there after a save, a backup code and the live app’s own save', async () => {
    const { save } = solve({ level: 2, best: 2, fast: 9, fast2: 25, fast3: 40 }, 20);
    const kept = { fast: 9, fast2: 20, fast3: 40 };
    const read = parseSave(JSON.stringify(save));
    expect(read.kind === 'ok' && read.save.learn.lessons.xwing?.spot).toMatchObject(kept);
    expect(fromLegacy(toLegacy(save), { now: 0 }).learn.lessons.xwing?.spot).toMatchObject(kept);
    const code = await readBackupCode(await makeBackupCode(save));
    expect(fromLegacy(code.progress, { now: 0 }).learn.lessons.xwing?.spot).toMatchObject(kept);
  });
});

describe('A16: the stopped clock and the best are the same number', () => {
  it('3.8 seconds: the clock stops at 3 and the best is 3; under a second is 1 on both', () => {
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
      render(<SpotClock run={done.run} />);
      expect(screen.getByRole('timer').textContent).toBe(secsSay(secs));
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
