// The one flag behind the Sound switch on Solved: what keeps it, and what an older save or app makes of it.
import { describe, expect, it } from 'vitest';
import { memoryTabs, settle } from './__tests__/tabs';
import { markPractice, markSoundMet, startOver } from './actions';
import { backupPayload, makeBackupCode, readBackupCode, restoredSave } from './backup';
import { sanitizeLegacyOrThrow } from './legacy';
import { mergeSaves } from './merge';
import { freshSave, parseSave, toLegacy } from './model';
import { SaveStore } from './store';
import type { SaveV1 } from './types';

const read = (raw: unknown): SaveV1 => {
  const r = parseSave(JSON.stringify(raw));
  if (r.kind !== 'ok') throw new Error(r.kind);
  return r.save;
};
const met = markSoundMet(freshSave(1));
const soundOn = (s: SaveV1): SaveV1 => ({ ...s, settings: { ...s.settings, sound: true } });
const code = (payload: unknown) => 'GS0.' + Buffer.from(JSON.stringify(payload)).toString('base64url');

describe('the Sound switch was met', () => {
  it('is kept in the save; an older save, or a broken flag, reads as not met', () => {
    expect(read(met).app.soundMet).toBe(true);
    expect(read(freshSave(1)).app.soundMet).toBeUndefined();
    expect(read({ ...met, app: { ...met.app, soundMet: 'yes' } }).app.soundMet).toBeUndefined();
    expect(read({ ...met, app: { ...met.app, soundMet: 'yes' } })).toEqual(read(freshSave(1)));
  });
  it('isn’t in what the old app reads, and a code with it is the same progress to an older copy', () => {
    expect(toLegacy(met)).toEqual(toLegacy(freshSave(1)));
    const { soundMet, ...older } = backupPayload(met);
    expect(soundMet).toBe(true);
    expect(sanitizeLegacyOrThrow(backupPayload(met))).toEqual(sanitizeLegacyOrThrow(older));
    expect(backupPayload(freshSave(1))).not.toHaveProperty('soundMet');
  });
  it('comes back with a code, on a new phone too', async () => {
    const d = await readBackupCode(await makeBackupCode(met));
    expect(restoredSave(freshSave(1), d).app.soundMet).toBe(true);
  });
  it('an older code restores, and this phone keeps what it knew: met, or Sound on', async () => {
    const older = backupPayload(freshSave(1));
    expect(older).not.toHaveProperty('soundMet');
    const d = await readBackupCode(code(older));
    expect(restoredSave(freshSave(1), d).app.soundMet).toBeUndefined();
    expect(restoredSave(met, d).app.soundMet).toBe(true);
    expect(restoredSave(soundOn(freshSave(1)), d).app.soundMet).toBe(true);
  });
  it('outlives Start over', () => {
    expect(startOver(met).app.soundMet).toBe(true);
    expect(startOver(freshSave(1)).app.soundMet).toBeUndefined();
  });
  it('is kept when two saves are merged', () => {
    const plain = freshSave(1);
    expect(mergeSaves(met, plain, 'live', 2).app.soundMet).toBe(true);
    expect(mergeSaves(plain, plain, 'live', 2).app.soundMet).toBeUndefined();
  });
  it('met in one tab is met in the other, and stays when that one saves', async () => {
    const tabs = memoryTabs();
    const a = new SaveStore({ adapter: tabs.tab() });
    await settle();
    const b = new SaveStore({ adapter: tabs.tab() });
    await settle(300);
    b.update(markSoundMet);
    b.flush();
    await settle();
    expect(a.get().app.soundMet).toBe(true);
    a.takeOver();
    await settle(300);
    a.update(markPractice('keep'));
    a.flush();
    expect(new SaveStore({ adapter: tabs.tab() }).get().app.soundMet).toBe(true);
  });
});
