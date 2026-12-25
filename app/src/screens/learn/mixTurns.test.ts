// The mix's turns are kept in the save (F2): over a reload, in a record an older version keeps as it is.
import { expect, it } from 'vitest';
import { S, startKeep, nextSpot, type SpotRun, type Technique } from '../../engine';
import { freshSave, parseSave } from '../../save/model';
import { putSpotChanges, putSpotSettings, spotSettingsOf } from './spotSettings';

const MIX = [S.HIDDEN_SINGLE, S.NAKED_SUBSET, S.POINTING, S.XWING] as Technique[];

it('a reload goes on with the round, and a broken record starts a new one', () => {
  let s = freshSave();
  const seen: Technique[] = [];
  for (let k = 0; k < 4; k++) {
    const from = spotSettingsOf(s);
    const r = startKeep(from, MIX, new Set(MIX.slice(0, 2)), k);
    seen.push((r.run as SpotRun).t);
    s = putSpotChanges(from, nextSpot(r.run as SpotRun, r.state, k, MIX, new Set(MIX.slice(0, 2))).state)(s);
    const read = parseSave(JSON.stringify(s));
    if (read.kind !== 'ok') throw new Error('not read');
    s = read.save;
  }
  expect(new Set(seen).size).toBe(4);
  for (const mix of [null, 7, { had: 'x' }, { had: [3, 'nope', null] }]) {
    const bad = { ...s, learn: { ...s.learn, sessions: { ...s.learn.sessions, mix } } };
    expect(spotSettingsOf(bad as typeof s).had ?? []).toEqual([]);
  }
});
it('a stream opened a while ago doesn’t write its older turns over newer ones', () => {
  const s = freshSave();
  const old = spotSettingsOf(s);
  const now = putSpotSettings({ ...old, had: [S.XWING] })(s);
  // it changed only a count
  const after = putSpotChanges(old, { ...old, how: { ...old.how, spot: 1 } })(now);
  expect(spotSettingsOf(after).had).toEqual([S.XWING]);
});
