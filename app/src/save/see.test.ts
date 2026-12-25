// "What do you see?" in the save: its turn and the boards had come through a reload, a backup code and a merge; a broken
// record costs nothing else; an older app keeps it as it is.
import { describe, expect, it } from 'vitest';
import { loadOldApp } from './__tests__/oldApp';
import { backupPayload, makeBackupCode, readBackupCode, restoredSave } from './backup';
import { mergeSaves } from './merge';
import { freshSave, parseSave, toLegacy } from './model';
import { SEE_KEY, hadBoard, readSee, setTurn } from './see';
import type { SaveV1 } from './types';

const D1 = new Date(2026, 11, 24, 9),
  D2 = new Date(2026, 11, 25, 9);
const withRecord = (record: unknown): SaveV1 => {
  const s = freshSave();
  return { ...s, learn: { ...s.learn, sessions: { [SEE_KEY]: record } } };
};
const played = (now = D1): SaveV1 =>
  [setTurn('see', now), hadBoard('had', 4), hadBoard('had', 50), hadBoard('long', 3)].reduce(
    (s, change) => change(s),
    freshSave(),
  );
const RECORD = { day: '2026-12-24', turn: 'see', had: [4, 50], long: [3] };
const reload = (s: SaveV1): SaveV1 => {
  const p = parseSave(JSON.stringify(s));
  if (p.kind !== 'ok') throw new Error('did not read back');
  return p.save;
};

describe('the record', () => {
  it('comes back after closing the app', () => {
    expect(readSee(reload(played()))).toEqual(RECORD);
    expect(reload(played()).schema).toBe(1);
  });
  it('an older save has none, and nothing changes in it', () => {
    const s = freshSave();
    expect(readSee(reload(s))).toEqual({ day: '', turn: 'mix', had: [], long: [] });
    expect(backupPayload(s).learnSessions).toEqual({});
  });
  it('today’s turn stays today’s', () => {
    const s = played();
    expect(setTurn('mix', D1)(s)).toBe(s);
    expect(readSee(setTurn('mix', D2)(s))).toEqual({ ...RECORD, day: '2026-12-25', turn: 'mix' });
  });
  it('a board that comes round again is the latest again, once', () => {
    const s = played();
    expect(readSee(hadBoard('had', 4)(s)).had).toEqual([50, 4]);
    expect(hadBoard('had', 50)(s)).toBe(s);
  });
});

describe('a record that can’t be read', () => {
  it.each([null, 'broken', [1], 7])('%j: as if there were none, and the next change makes a good one', (raw) => {
    const s = reload(withRecord(raw));
    expect(readSee(s).had).toEqual([]);
    expect(readSee(hadBoard('had', 2)(s)).had).toEqual([2]);
  });
  it('keeps the parts that can be', () => {
    const s = withRecord({ day: 'soon', turn: 9, had: [1, 'x', -4, 1, 2.5, 8, 1e9], long: {} });
    expect(readSee(s)).toEqual({ day: '', turn: 'mix', had: [1, 8], long: [] });
  });
});

describe('backup and restore', () => {
  it('goes with a code', async () => {
    const r = restoredSave(freshSave(), await readBackupCode(await makeBackupCode(played())));
    expect(readSee(r)).toEqual(RECORD);
  });
  it('a broken one is left out of a code, and everything else is restored', async () => {
    const s = withRecord('junk');
    s.stats.solved = [4, 0, 0, 0];
    const r = restoredSave(freshSave(), await readBackupCode(await makeBackupCode(s)));
    expect(r.learn.sessions[SEE_KEY]).toBeUndefined();
    expect(r.stats.solved[0]).toBe(4);
  });
});

describe('two saves of one player', () => {
  it('has every board either has had, and the later day’s turn', () => {
    const other = [setTurn('mix', D2), hadBoard('had', 50), hadBoard('had', 9)].reduce((s, f) => f(s), freshSave());
    expect(readSee(mergeSaves(played(), other, 'app', 0))).toEqual({
      day: '2026-12-25',
      turn: 'mix',
      had: [9, 4, 50],
      long: [3],
    });
  });
  it('one side never had one, or one that can’t be read: the other’s stays', () => {
    for (const none of [freshSave(), withRecord('junk')])
      for (const recent of ['app', 'live'] as const) {
        expect(readSee(mergeSaves(played(), none, recent, 0))).toEqual(RECORD);
        expect(readSee(mergeSaves(none, played(), recent, 0))).toEqual(RECORD);
      }
  });
});

describe('the old app (a rollback)', () => {
  it('saves over it, and the record is still there; it opens a new code too', async () => {
    const old = loadOldApp();
    const theirs = old.toStored(old.sanitize(JSON.parse(JSON.stringify(toLegacy(played()))))) as {
      sessions: Record<string, unknown>;
    };
    expect(theirs.sessions[SEE_KEY]).toEqual(RECORD);
    await expect(old.readBackupCode(await makeBackupCode(played(), { compress: false }))).resolves.toBeTruthy();
  });
});
