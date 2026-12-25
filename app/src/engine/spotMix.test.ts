// The mix (F2): a missed skill comes back sooner, but every skill gets a turn before one repeats.
import { expect, it } from 'vitest';
import {
  S,
  freshKeep,
  hintSpot,
  nextSpot,
  saveSpot,
  startKeep,
  startSpot,
  type SpotRun,
  type SpotSettings,
  type Technique,
} from './index';

const MIX = [S.HIDDEN_SINGLE, S.NAKED_SUBSET, S.POINTING, S.BOXLINE, S.XWING, S.XYWING] as Technique[];
const fresh = (): SpotSettings => ({ skills: {}, how: { keep: 0, spot: 0 }, keep: freshKeep() });
const open = (r: { run: unknown }): SpotRun => r.run as SpotRun;

/** The skills of the next `count` boards; the mix is closed and opened again after each, when `reopen`. */
function deals(count: number, due: readonly Technique[], reopen = false, mix: readonly Technique[] = MIX) {
  const set = new Set(due);
  let r: { state: SpotSettings; run: unknown } = startKeep(fresh(), mix, set, 0);
  const out: Technique[] = [];
  for (let k = 0; k < count; k++) {
    const run = open(r);
    out.push(run.t);
    const next = nextSpot(run, r.state, k, mix, set);
    r = reopen ? startKeep(next.state, mix, set, k) : next;
  }
  return out;
}

for (const reopen of [false, true])
  it(`two missed skills don’t take the whole mix${reopen ? ', closed and opened again each time' : ''}`, () => {
    const due = [S.NAKED_SUBSET, S.HIDDEN_SINGLE] as Technique[];
    const all = deals(24, due, reopen);
    for (let k = 0; k < all.length; k += MIX.length) {
      const round = all.slice(k, k + MIX.length);
      expect(new Set(round), `round from board ${String(k)}`).toEqual(new Set(MIX));
      // sooner: among the first three of the round (one that closed the last round can't open this one)
      for (const t of due) expect(round.indexOf(t)).toBeLessThan(3);
    }
    for (const [k, t] of all.entries()) if (k) expect(t).not.toBe(all[k - 1]);
  });
it('with nothing missed, and with two skills, the turns are kept too', () => {
  const all = deals(18, []);
  for (let k = 0; k < all.length; k += MIX.length) expect(new Set(all.slice(k, k + MIX.length)).size).toBe(MIX.length);
  expect(new Set(deals(8, [S.XWING], false, [S.XWING, S.POINTING]).slice(0, 2)).size).toBe(2);
});
it('a skill that leaves the mix, or joins it, doesn’t hold the round up', () => {
  const mix = MIX.slice(0, 3);
  let r = startKeep(fresh(), mix, new Set(), 0);
  r = nextSpot(open(r), r.state, 0, mix);
  const gone = open(r).t;
  const more = [...mix.filter((t) => t !== gone), S.XWING as Technique];
  const seen: Technique[] = [];
  for (let k = 0; k < 6; k++) {
    r = nextSpot(open(r), r.state, k, more);
    seen.push(open(r).t);
  }
  expect(new Set(seen)).toEqual(new Set(more));
});

const TWO = [S.HIDDEN_SINGLE, S.POINTING] as Technique[];
const solved = (r: SpotRun): SpotRun => ({ ...r, task: { ...r.task, state: 'right' } });
const pending = (mix: readonly Technique[], due: ReadonlySet<Technique>) => {
  const a = startKeep(fresh(), mix, due, 0);
  return nextSpot(open(a), a.state, 1, mix, due);
};

it('a skill waiting for its turn keeps it when its own Spot is opened in between, a hint taken or not', () => {
  const due = new Set(TWO);
  for (const hint of [false, true]) {
    let r = pending(TWO, due);
    expect(open(r).t).toBe(S.POINTING);
    if (hint) r = hintSpot(open(r), r.state);
    const alone = startSpot(S.POINTING, r.state, 2).state;
    const back = startKeep(alone, TWO, due, 3);
    expect(open(back).t).toBe(S.POINTING);
    // a new board, asked afresh, and it stays over a reload
    expect(open(back).task).toMatchObject({ state: 'open', hint: 0 });
    expect(back.state.keep.ans).toBeUndefined();
    const again = startKeep(back.state, TWO, due, 4);
    expect(open(again).t).toBe(S.POINTING);
    expect(open(again).board).toEqual(open(back).board);
    expect(open(nextSpot(open(again), again.state, 5, TWO, due)).t).toBe(S.HIDDEN_SINGLE);
  }
});
it('one already answered has had its turn, its own Spot opened or not', () => {
  const mix = MIX.slice(0, 4);
  const first = startKeep(fresh(), mix, new Set(), 0);
  const t = open(first).t;
  let r = startKeep(startSpot(t, saveSpot(solved(open(first)), first.state), 1).state, mix, new Set(), 2);
  const seen = [t, open(r).t];
  for (let k = 0; k < 2; k++) seen.push(open((r = nextSpot(open(r), r.state, k, mix))).t);
  expect(new Set(seen).size).toBe(4);
});
it('the skill that ends a round, missed, doesn’t open the next one after a reload', () => {
  const r = pending(TWO, new Set());
  const missed = open(r).t;
  const due = new Set([missed]);
  const next = nextSpot(open(r), r.state, 2, TWO, due);
  expect(open(next).t).not.toBe(missed);
  const back = startKeep(next.state, TWO, due, 3);
  expect(open(back).t).toBe(open(next).t);
  expect(open(back).board).toEqual(open(next).board);
  // with another skill due too, that one takes the board's place
  const mix = MIX.slice(0, 3);
  let q = startKeep(fresh(), mix, new Set(), 0);
  for (let k = 0; k < 2; k++) q = nextSpot(open(q), q.state, k, mix);
  const last = open(q).t;
  q = nextSpot(open(q), q.state, 3, mix, new Set([last]));
  const other = mix.find((t) => t !== last && t !== open(q).t) as Technique;
  expect(open(startKeep(q.state, mix, new Set([last, other]), 4)).t).toBe(other);
});
