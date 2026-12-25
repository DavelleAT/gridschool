// "Spot a mix of skills" is a round of six (C): which six, how each counts, and what a reload, Spot in between or an
// older copy of the app does to it.
import { describe, expect, it } from 'vitest';
import {
  IDS,
  S,
  checkSpot,
  freshKeep,
  hintSpot,
  mixOver,
  mixResult,
  nextMix,
  nextSpot,
  planMix,
  saveSpot,
  startKeep,
  startSpot,
  type MixRound,
  type SpotRun,
  type SpotSettings,
  type Technique,
} from './index';

const TEN = [
  S.HIDDEN_SINGLE,
  S.NAKED_SUBSET,
  S.HIDDEN_SUBSET,
  S.POINTING,
  S.BOXLINE,
  S.XWING,
  S.SKYSCRAPER,
  S.KITE,
  S.ER,
  S.XYWING,
] as Technique[];
const NONE = new Set<Technique>();
const DAY = '2026-12-25';
const fresh = (): SpotSettings => ({ skills: {}, how: { keep: 0, spot: 0 }, keep: freshKeep() });
interface Now {
  state: SpotSettings;
  run: SpotRun | null;
}
const start = (state: SpotSettings, skills: readonly Technique[], due = NONE, again = false, day = DAY): Now =>
  startKeep(state, skills, due, 0, day, again);
const open = (r: Now): SpotRun => {
  if (!r.run) throw new Error('no question');
  return r.run;
};
const round = (r: Now): MixRound => {
  if (!r.state.round) throw new Error('no round');
  return r.state.round;
};
const right = (r: Now): Now => {
  const run = open(r);
  const { move } = run.task.x;
  const put = [S.NAKED_SINGLE, S.HIDDEN_SINGLE].includes(run.t as never) ? move?.put?.[0] : undefined;
  return checkSpot(run, { ...run.task, sel: new Set(put === undefined ? move?.key : [put]) }, r.state, 0);
};
const shown = (r: Now): Now => checkSpot(open(r), open(r).task, r.state, 0, true);
const next = (r: Now, skills: readonly Technique[]): Now => nextMix(open(r), r.state, 0, skills);
/** Plays to the ending; `miss` says which questions are missed. */
const play = (r: Now, skills: readonly Technique[], miss: (k: number, t: Technique) => boolean = () => false): Now => {
  for (let k = round(r).at; k < 6; k++) r = next(miss(k, open(r).t) ? shown(r) : right(r), skills);
  return r;
};
const apart = (plan: readonly Technique[]) => {
  for (const [k, t] of plan.entries()) if (k) expect(t).not.toBe(plan[k - 1]);
};

describe('which six', () => {
  it('six different skills, due ones first; everyone has a turn before one comes again', () => {
    const due = new Set<Technique>([S.KITE, S.XYWING]);
    let r = start(fresh(), TEN, due);
    const first = round(r).plan;
    expect(new Set(first).size).toBe(6);
    expect(new Set(first.slice(0, 2))).toEqual(due);
    r = start(play(r, TEN).state, TEN, NONE, true);
    const second = round(r).plan;
    expect(new Set(second).size).toBe(6);
    // the four that hadn't been asked come before any of the six that had
    expect(new Set(second.slice(0, 4))).toEqual(new Set(TEN.filter((t) => !first.includes(t))));
    expect(second[0]).not.toBe(first[5]);
  });
  it('Six more starts with what was missed, and doesn’t open on the one just asked', () => {
    const r = play(start(fresh(), TEN), TEN, (k) => k === 1 || k === 4 || k === 5);
    const { plan } = round(r);
    const more = round(start(r.state, TEN, NONE, true)).plan;
    expect(new Set(more.slice(0, 3))).toEqual(new Set([plan[1], plan[4], plan[5]]));
    expect(more[0]).not.toBe(plan[5]);
    expect(new Set(more).size).toBe(6);
  });
  it.each([2, 3, 4, 5])('someone with %i skills sees some twice, spread out, round after round', (n) => {
    const mine = TEN.slice(0, n);
    let r = start(fresh(), mine);
    for (let k = 0; k < 8; k++) {
      const { plan } = round(r);
      expect(plan).toHaveLength(6);
      apart(plan);
      expect(new Set(plan).size).toBe(n);
      // as far apart as they can be
      for (const [i, t] of plan.entries()) if (i >= n) expect(plan.lastIndexOf(t, i - 1)).toBe(i - n);
      const was = plan[5];
      r = start(play(r, mine).state, mine, NONE, true);
      expect(round(r).plan[0]).not.toBe(was);
    }
  });
  it('fewer than two skills is nothing to mix', () => {
    expect(start(fresh(), [S.XWING])).toMatchObject({ run: null });
    expect(start(fresh(), [S.XWING]).state.round).toBeUndefined();
    expect(planMix([], NONE, 0, undefined)).toEqual([]);
  });
});

describe('how each counts', () => {
  it('right first time is got; a hint, a miss or the answer shown is one to work on', () => {
    let r = next(right(start(fresh(), TEN)), TEN);
    r = hintSpot(open(r), r.state);
    r = next(right(r), TEN);
    r = checkSpot(open(r), { ...open(r).task, sel: new Set([0, 1, 2, 3]) }, r.state, 0);
    expect(open(r).task.state).toBe('open');
    r = next(right(r), TEN);
    r = next(shown(r), TEN);
    r = next(right(r), TEN);
    expect(round(r).got).toEqual([true, false, false, false, true]);
    r = next(right(r), TEN);
    expect(r.run).toBeNull();
    expect(mixOver(round(r))).toBe(true);
    const { plan } = round(r);
    expect(mixResult(round(r))).toEqual({ got: [plan[0], plan[4], plan[5]], miss: [plan[1], plan[2], plan[3]] });
  });
  it('a skill asked twice has one row, under the line if either was missed', () => {
    const mine = TEN.slice(0, 3);
    const r = play(start(fresh(), mine), mine, (k) => k === 4);
    const { plan } = round(r);
    expect(mixResult(round(r))).toEqual({ got: [plan[0], plan[2]], miss: [plan[1]] });
  });
});

describe('coming back', () => {
  /** Opened again from what's kept. */
  const again = (r: Now, skills = TEN, due = NONE) => start(structuredClone(r.state), skills, due);
  it('a reload at any point goes on from there, and counts nothing twice', () => {
    let r = start(fresh(), TEN);
    const { plan } = round(r);
    for (let k = 0; k < 6; k++) {
      const asked = open(r);
      r = again(r);
      expect(open(r).board).toEqual(asked.board);
      r = k % 2 ? shown(r) : right(r);
      const done = again(r);
      expect(open(done).task.state).toBe(k % 2 ? 'shown' : 'right');
      expect(round(done).got).toHaveLength(k + 1);
      // answering it again counts nowhere
      expect(checkSpot(open(done), open(done).task, done.state, 0, true).attempt).toBeUndefined();
      r = next(done, TEN);
    }
    expect(round(r)).toMatchObject({ plan, at: 6, got: [true, false, true, false, true, false] });
    expect(again(r)).toMatchObject({ run: null, state: { round: { at: 6 } } });
  });
  it('a skill coming due, or one leaving the mix, doesn’t change what’s still to come', () => {
    let r = next(right(start(fresh(), TEN)), TEN);
    const { plan } = round(r);
    r = again(r, TEN.slice(5), new Set(TEN.slice(5)));
    expect(round(r).plan).toEqual(plan);
    expect(open(r).t).toBe(plan[1]);
  });
  // the review of the mix's order, findings 2 and 3
  it('Spot for the skill being asked, in between: it’s still asked, on a new board', () => {
    const mine = [S.HIDDEN_SINGLE, S.POINTING] as Technique[];
    const due = new Set(mine);
    let r = next(shown(start(fresh(), mine, due)), mine);
    const t = open(r).t;
    const solo = startSpot(t, r.state, 0);
    r = again({ state: solo.state, run: null }, mine, due);
    expect(open(r).t).toBe(t);
    expect(open(r).board.n).toBe((solo.run as SpotRun).board.n + 1);
    expect(open(r).board.b).not.toEqual((solo.run as SpotRun).board.b);
    expect(round(r).at).toBe(1);
  });
  it('and with a hint taken first: a new board, asked afresh, the same one over a reload, and still one to work on', () => {
    let r = next(right(start(fresh(), TEN)), TEN);
    const t = open(r).t;
    r = hintSpot(open(r), r.state);
    const back = again({ state: startSpot(t, r.state, 0).state, run: null });
    expect(open(back).t).toBe(t);
    expect(open(back).task).toMatchObject({ state: 'open', hint: 0 });
    expect(open(again(back)).board).toEqual(open(back).board);
    expect(round(right(back)).got).toEqual([true, false]);
  });
  it('a reload after a miss doesn’t bring the last skill straight back', () => {
    const mine = [S.HIDDEN_SINGLE, S.POINTING] as Technique[];
    let r = next(right(start(fresh(), mine)), mine);
    const missed = open(r).t;
    r = next(shown(r), mine);
    const now = open(r).t;
    expect(now).not.toBe(missed);
    expect(open(again(r, mine, new Set([missed]))).t).toBe(now);
  });
  it('missed, then Spot in between, then right: it’s still one to work on', () => {
    let r = start(fresh(), TEN);
    r = checkSpot(open(r), { ...open(r).task, sel: new Set([0]) }, r.state, 0);
    const solo = startSpot(open(r).t, r.state, 0);
    r = right(again({ state: solo.state, run: null }));
    expect(round(r).got).toEqual([false]);
  });
  it('answered, then Spot moved on: the next question, with the answer counted once', () => {
    let r = right(start(fresh(), TEN));
    const solo = startSpot(open(r).t, r.state, 0);
    r = again({ state: solo.state, run: null });
    expect(round(r)).toMatchObject({ at: 1, got: [true] });
    expect(open(r).t).toBe(round(r).plan[1]);
  });
  it('an older copy of the app moved the mix on: the round asks its own question', () => {
    const r = next(right(start(fresh(), TEN)), TEN);
    const { plan } = round(r);
    const other = plan[3] as Technique;
    r.state.keep = { ...r.state.keep, id: IDS[other] ?? '', sn: 0, n: 9 };
    expect(open(again(r)).t).toBe(plan[1]);
    // or answered the very board the round was on
    const run = open(r);
    const done = right(r);
    const old = saveSpot(run, { ...done.state, round: round(r) });
    if (done.state.keep.ans) old.keep.ans = done.state.keep.ans;
    old.keep.id = IDS[run.t] ?? '';
    old.keep.sn = run.board.n;
    expect(round(again({ state: old, run: null })).got).toEqual([true, true]);
  });
  it('another day, or a closed ending, is a new round, on a board nobody has tried', () => {
    let r = start(fresh(), TEN);
    const first = open(r);
    r = checkSpot(first, { ...first.task, sel: new Set([0]) }, r.state, 0);
    const day2 = start(structuredClone(r.state), TEN, new Set([first.t]), false, '2026-12-26');
    expect(round(day2)).toMatchObject({ at: 0, got: [], day: '2026-12-26' });
    // yesterday's miss comes first, and can be got
    expect(open(day2).t).toBe(first.t);
    expect(open(day2).board.n).toBe(first.board.n + 1);
    expect(round(right(day2)).got).toEqual([true]);
    const over = play(start(fresh(), TEN), TEN);
    over.state.round = { ...round(over), left: true };
    expect(round(again(over))).toMatchObject({ at: 0, got: [] });
  });
  it('Spot by itself is as it was', () => {
    const { state, run } = startSpot(S.XWING, fresh(), 0);
    const r = right({ state, run: run as SpotRun });
    expect(r.state.round).toBeUndefined();
    expect((nextSpot(open(r), r.state, 0).run as SpotRun).board.n).toBe(1);
  });
});
