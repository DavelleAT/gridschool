// Spot prepares a skill's boards once and every later deal shares them, so playing on them must leave them as they were.
import { expect, it } from 'vitest';
import {
  S,
  SPOT_SKILLS,
  catalog,
  checkSpot,
  freshKeep,
  hintSpot,
  nextSpot,
  skipSpot,
  startSpot,
  type SpotSettings,
} from './index';
import { spotLevel } from './spot-stream';

it.each([S.POINTING, S.HIDDEN_SUBSET, S.COLORING])('playing Spot changes none of its boards (skill %i)', (t) => {
  const settings: SpotSettings = { skills: {}, how: { keep: 0, spot: 0 }, keep: freshKeep() };
  let { run, state } = startSpot(t, settings, 0);
  const dealt = new Map<object, string>();
  for (let k = 0; k < 40; k++) {
    if ('enough' in run) throw new Error('Spot ended');
    const { from, level } = run.board;
    if (!from) throw new Error('no source board');
    const fresh = spotLevel(catalog, t, level).pos.map((p) => JSON.stringify(p));
    expect(fresh).toContain(JSON.stringify(from));
    dealt.set(from, JSON.stringify(from));
    if (k % 4 === 3) ({ run, state } = skipSpot(run, state, k));
    else {
      const hinted = k % 4 === 1 ? hintSpot(run, state) : { run, state };
      const sel = new Set(k % 4 === 2 ? [0, 1, 2] : hinted.run.task.x.move?.key);
      const done = checkSpot(hinted.run, { ...hinted.run.task, sel }, hinted.state, k);
      ({ run, state } = nextSpot(done.run, done.state, k));
    }
  }
  // the same boards came round again, not new copies
  expect(dealt.size).toBeLessThan(40);
  for (const [from, was] of dealt) expect(JSON.stringify(from)).toBe(was);
});

it.each(SPOT_SKILLS)('every board Spot can deal has its pattern (skill %i)', (t) => {
  for (const level of [1, 2, 3] as const)
    expect(
      spotLevel(catalog, t, level)
        .pos.filter((p) => !p.move)
        .map((p) => p.key),
    ).toEqual([]);
});
