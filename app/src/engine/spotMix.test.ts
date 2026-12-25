// The mix (F2): a missed skill comes back sooner, but every skill gets a turn before one repeats.
import { expect, it } from 'vitest';
import { S, freshKeep, nextSpot, startKeep, type SpotRun, type SpotSettings, type Technique } from './index';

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
