// @vitest-environment node
// Backup codes both ways against the live app's own makeBackupCode / readBackupCode, and the restore guard.
import { describe, expect, it } from 'vitest';
import { canon, loadOldApp, viaJSON } from './__tests__/oldApp';
import { updateLesson } from './actions';
import { SHAPES } from './__tests__/shapes';
import {
  BackupCodeError,
  RESTORE_MESSAGES,
  backupPayload,
  makeBackupCode,
  readBackupCode,
  restoreErrorMessage,
  restoredSave,
} from './backup';
import { NEXT_KEYS } from './ids';
import { sanitizeLegacy } from './legacy';
import { fromLegacy, playGameKey, readPlayGame, toLegacy } from './model';
import { memoryAdapter } from './storage';
import { SaveStore } from './store';
import type { LegacyStored, SaveV1 } from './types';

const old = loadOldApp();
const oldGS0 = loadOldApp({ compress: false });

/** the live app's code for a save it has loaded */
async function oldCode(raw: unknown, compress = true): Promise<string> {
  const app = compress ? old : oldGS0;
  app.setProgress(app.sanitize(viaJSON(raw)));
  return app.makeBackupCode();
}
/** the parts of a save a code carries (the live app's list): no unfinished sessions, folded sections or page */
const CARRIED = ['v', 'theme', 'prefs', 'play', 'lessons', 'days', 'last', 'welcomed', 'keep', 'how', 'streak'];
const carried = (p: unknown): string =>
  canon(Object.fromEntries(CARRIED.map((k) => [k, (viaJSON(p) as Record<string, unknown>)[k]])));
const stripped = (p: LegacyStored): string => carried(p);
/** a save as the live app keeps it, minus what codes don't carry */
const codeView = (raw: unknown): string => carried(old.toStored(old.sanitize(viaJSON(raw))));
/** what the live app restores from a code, in its stored shape */
async function oldRestore(code: string): Promise<string> {
  return carried(old.toStored(await old.readBackupCode(code)));
}

const REAL = SHAPES.filter((s) => s.save && typeof s.save === 'object');

describe('a code from the live app restores here', () => {
  for (const shape of REAL)
    it(shape.name + ' (GS1 and GS0)', async () => {
      for (const compress of [true, false]) {
        const code = await oldCode(shape.save, compress);
        expect(code.startsWith(compress ? 'GS1.' : 'GS0.')).toBe(true);
        const d = await readBackupCode(code);
        expect(stripped(d.progress)).toBe(codeView(shape.save));
        expect(d.numbersLeft).toBeNull();
        expect(d.stats).toBeNull();
      }
    });

  it('old list codes (lessons by position, no version) still restore, as in the live app', async () => {
    const raw = { lessons: [{ mastered: true }, { mastered: true }], theme: 'dark' };
    const code = 'GS0.' + Buffer.from(JSON.stringify(raw)).toString('base64url');
    const d = await readBackupCode(code);
    expect(stripped(d.progress)).toBe(await oldRestore(code));
    expect(['scan', 'notes'].every((id) => d.progress.lessons[id]?.mastered)).toBe(true);
  });

  it('spaces and line breaks in a pasted code are ignored', async () => {
    const code = await oldCode(SHAPES.find((s) => s.name === 'v7-full')?.save);
    const messy = ' ' + code.slice(0, 20) + '\n' + code.slice(20, 50) + '  \t' + code.slice(50) + '\n';
    expect(canon((await readBackupCode(messy)).progress)).toBe(canon((await readBackupCode(code)).progress));
  });
});

describe('a code from here restores in the live app', () => {
  for (const shape of REAL)
    it(shape.name, async () => {
      const save = fromLegacy(sanitizeLegacy(viaJSON(shape.save)), { numbersLeft: false });
      for (const compress of [true, false]) {
        const code = await makeBackupCode(save, { compress });
        expect(code.startsWith(compress ? 'GS1.' : 'GS0.')).toBe(true);
        expect(await oldRestore(code)).toBe(stripped(toLegacy(save)));
      }
    });

  it('round trip: here -> live app -> here keeps everything a code carries', async () => {
    const save = fromLegacy(sanitizeLegacy(viaJSON(SHAPES.find((s) => s.name === 'v7-full')?.save)), {
      numbersLeft: false,
      stats: { solved: [3, 1, 0, 2], best: [200, 300, null, 900] },
    });
    // here -> live app (restored there) -> a new code from the live app -> here
    const there = await old.readBackupCode(await makeBackupCode(save));
    old.setProgress(there);
    const back = await readBackupCode(await old.makeBackupCode());
    expect(stripped(back.progress)).toBe(stripped(toLegacy(save)));
    // the live app doesn't know the new app's extras, so they don't survive its code
    expect(back.numbersLeft).toBeNull();
    expect(back.stats).toBeNull();
    // a code straight from here keeps them
    const direct = await readBackupCode(await makeBackupCode(save));
    expect(direct.numbersLeft).toBe(false);
    expect(direct.stats).toEqual({ solved: [3, 1, 0, 2], best: [200, 300, null, 900] });
  });

  it('carries the live app list of fields, plus the three extras', () => {
    const p = backupPayload(fromLegacy(sanitizeLegacy(null)));
    expect(Object.keys(p).sort()).toEqual(
      [
        'v',
        'theme',
        'prefs',
        'play',
        'lessons',
        'days',
        'last',
        'welcomed',
        'keep',
        'how',
        'streak',
        'stats',
        'games',
      ].sort(),
    );
    expect(p.v).toBe(7);
    expect((p.prefs as Record<string, unknown>).numbersLeft).toBe(true);
  });
});

describe('the restore guard (the live app refuses the same codes, with the same messages)', () => {
  const enc = (raw: unknown, prefix = 'GS0.') => prefix + Buffer.from(JSON.stringify(raw)).toString('base64url');
  const cases: [string, string, 'newer' | 'bad' | 'ok'][] = [
    ['a code from a newer Gridschool', enc({ v: 8, lessons: { scan: {} } }), 'newer'],
    ['a much newer one', enc({ v: 99, lessons: {} }), 'newer'],
    ['version 0', enc({ v: 0, lessons: {} }), 'bad'],
    ['a version that is text', enc({ v: '7', lessons: {} }), 'bad'],
    ['a version with a fraction', enc({ v: 6.5, lessons: {} }), 'bad'],
    ['lessons by id, none this version knows', enc({ v: 7, lessons: { someday: { mastered: true } } }), 'bad'],
    ['lessons by id without a version', enc({ lessons: { scan: {} } }), 'bad'],
    ['no lessons', enc({ v: 7, theme: 'dark' }), 'bad'],
    ['lessons that are text', enc({ v: 7, lessons: 'all' }), 'bad'],
    ['JSON that is not a save', enc([1, 2, 3]), 'bad'],
    ['JSON null', enc(null), 'bad'],
    ['not a code at all', 'hello', 'bad'],
    ['the wrong prefix', 'GS2.abc', 'bad'],
    ['a cut-off code', enc({ v: 7, lessons: {} }).slice(0, 12), 'bad'],
    ['base64 that is not JSON', 'GS0.' + Buffer.from('not json').toString('base64url'), 'bad'],
    ['GS1 that is not compressed', enc({ v: 7, lessons: {} }, 'GS1.'), 'bad'],
    ['impossible base64 length', 'GS0.a', 'bad'],
    ['an empty current save', enc({ v: 7, lessons: {} }), 'ok'],
    ['an old save with lessons by id', enc({ v: 4, lessons: { xwing: { mastered: true } } }), 'ok'],
  ];
  for (const [what, code, want] of cases)
    it(what, async () => {
      const mine = await readBackupCode(code).then(
        () => 'ok',
        (e: unknown) => (restoreErrorMessage(e) === RESTORE_MESSAGES.newer ? 'newer' : 'bad'),
      );
      const theirs = await old.readBackupCode(code).then(
        () => 'ok',
        (e: unknown) => ((e as Error | undefined)?.message === 'newer' ? 'newer' : 'bad'),
      );
      expect(mine).toBe(want);
      expect(theirs).toBe(want);
    });

  it('messages, word for word', () => {
    expect(restoreErrorMessage(new BackupCodeError('newer'))).toBe(
      'This code is from a newer Gridschool. Close and reopen the app to update it, then try again.',
    );
    expect(restoreErrorMessage(new BackupCodeError('shape'))).toBe(
      'That code didn’t work. Copy the whole thing, starting with GS.',
    );
    expect(restoreErrorMessage(new SyntaxError('x'))).toBe(RESTORE_MESSAGES.bad);
    expect(RESTORE_MESSAGES.empty).toBe('Paste a backup code first.');
    expect(RESTORE_MESSAGES.cantSave).toBe('Couldn’t save on this device. Your progress wasn’t changed.');
    expect(RESTORE_MESSAGES.restored(3)).toBe('Restored ✓ 3 / 20 mastered.');
  });
});

describe('restoring through the store', () => {
  const started = (): { store: SaveStore; adapter: ReturnType<typeof memoryAdapter> } => {
    const adapter = memoryAdapter();
    const store = new SaveStore({ adapter, writeDelay: 0 });
    store.setSettings({ numbersLeft: false });
    store.update(updateLesson('scan', (L) => ({ ...L, seen: true })));
    store.flush();
    return { store, adapter };
  };

  it('a code replaces progress and settings, keeps this device numbersLeft when the code has none', async () => {
    const { store } = started();
    const code = await oldCode(SHAPES.find((s) => s.name === 'v7-full')?.save);
    const check = await store.checkRestore(code, 'play');
    if (!check.ok) throw new Error(check.message);
    expect(check.askFirst).toBe(true);
    expect(check.masteredHere).toBe(0);
    expect(check.masteredInCode).toBe(1);
    const r = store.applyRestore(check);
    expect(r).toEqual({ ok: true, message: 'Restored ✓ 1 / 20 mastered.' });
    const s = store.get();
    expect(s.settings.theme).toBe('dark');
    expect(s.settings.noteStyle).toBe('marks');
    expect(s.settings.numbersLeft).toBe(false);
    expect(s.app).toEqual({ welcomed: true, where: 'play' });
    expect(s.play.games).toEqual({});
    expect(s.learn.lessons.kite?.stage).toBe('spot');
  });

  it('a device with nothing to lose restores without asking', async () => {
    const store = new SaveStore({ adapter: memoryAdapter() });
    const check = await store.checkRestore(await oldCode({ v: 7, lessons: { scan: { mastered: true } } }));
    expect(check.ok && check.askFirst).toBe(false);
  });

  it.each([
    [
      'a checkpoint score',
      (x: SaveV1): SaveV1 => ({ ...x, learn: { ...x.learn, sessions: { 'checkpoint:basics': { best: 5, of: 6 } } } }),
    ],
    ['Keep sharp progress', (x: SaveV1): SaveV1 => ({ ...x, learn: { ...x.learn, keep: { ...x.learn.keep, n: 3 } } })],
  ])('a device whose only progress is %s asks first (T6)', async (_name, change) => {
    const store = new SaveStore({ adapter: memoryAdapter() });
    await new Promise((r) => setTimeout(r, 0));
    store.update(change);
    const check = await store.checkRestore(await oldCode({ v: 7, lessons: { scan: { mastered: true } } }));
    expect(check.ok && check.askFirst).toBe(true);
  });

  it('an empty paste, junk and newer codes say so and change nothing', async () => {
    const { store, adapter } = started();
    const before = adapter.data.get(NEXT_KEYS.save);
    const snapshot = store.get();
    expect(await store.checkRestore('   ')).toEqual({ ok: false, message: 'Paste a backup code first.' });
    expect(await store.checkRestore('GS1.garbage')).toEqual({ ok: false, message: RESTORE_MESSAGES.bad });
    const newer = 'GS0.' + Buffer.from(JSON.stringify({ v: 8, lessons: {} })).toString('base64url');
    expect(await store.checkRestore(newer)).toEqual({ ok: false, message: RESTORE_MESSAGES.newer });
    expect(store.get()).toBe(snapshot);
    expect(adapter.data.get(NEXT_KEYS.save)).toBe(before);
  });

  it('when the device cannot save, the restore says so and the save is unchanged', async () => {
    const { store, adapter } = started();
    const before = adapter.data.get(NEXT_KEYS.save);
    const snapshot: SaveV1 = store.get();
    const check = await store.checkRestore(await oldCode({ v: 7, lessons: { scan: { mastered: true } } }));
    if (!check.ok) throw new Error(check.message);
    adapter.fail = true;
    expect(store.applyRestore(check)).toEqual({ ok: false, message: RESTORE_MESSAGES.cantSave });
    expect(store.get()).toBe(snapshot);
    expect(adapter.data.get(NEXT_KEYS.save)).toBe(before);
  });
});

describe('the restore message counts the main path (Bob, step 8)', () => {
  it('Corner and Center marks are extra: they are not counted toward "all"', async () => {
    const { masteredCount, LESSON_COUNT } = await import('./model');
    expect(LESSON_COUNT).toBe(20);
    expect(
      masteredCount({ scan: { mastered: true }, corner: { mastered: true }, center: { mastered: true } } as never),
    ).toBe(1);
  });
});

describe('unfinished Play puzzles ride along in a code (T3, P1)', () => {
  const board = (b0: number) => ({
    b: Array.from({ length: 81 }, (_, i) => (i === 0 ? b0 : 0)),
    notes: Array.from({ length: 81 }, () => 0),
    mistakes: 1,
    log: [],
    hints: [],
    reasons: {},
    last: null,
  });
  const withGames = (): SaveV1 => {
    const s = fromLegacy(sanitizeLegacy(null));
    return {
      ...s,
      play: {
        ...s.play,
        n: [3, 2, 1, 0],
        cur: [2, 1, 0, -1],
        games: {
          [playGameKey(0, 2)]: { data: board(5), undo: [board(0)], redo: [], elapsed: 61, mode: 'coach', paused: true },
          [playGameKey(1, 1)]: { data: board(7), undo: [], redo: [], elapsed: 9, mode: 'free', paused: false },
          [playGameKey(2, 0)]: { data: { ...board(1), finished: 1 }, undo: [], redo: [], elapsed: 400 },
        },
      },
    };
  };

  it('every unfinished puzzle comes back on restore, without its undo steps; a finished one stays behind', async () => {
    const code = await makeBackupCode(withGames());
    const fresh = fromLegacy(sanitizeLegacy(null));
    const back = restoredSave(fresh, await readBackupCode(code));
    expect(Object.keys(back.play.games).sort()).toEqual([playGameKey(0, 2), playGameKey(1, 1)]);
    const easy = readPlayGame(back, 0),
      medium = readPlayGame(back, 1);
    expect(easy?.data.b[0]).toBe(5);
    expect(easy?.elapsed).toBe(61);
    expect(easy?.data.mistakes).toBe(1);
    expect(easy?.undo).toEqual([]);
    expect(medium?.data.b[0]).toBe(7);
    expect(medium?.mode).toBe('free');
    expect(readPlayGame(back, 2)).toBeNull();
  });

  it('a code without games (the live app, or before T3) restores with none, as before', async () => {
    const d = await readBackupCode(await oldCode({ v: 7, lessons: { scan: { mastered: true } } }));
    expect(d.games).toEqual({});
    expect(restoredSave(fromLegacy(sanitizeLegacy(null)), d).play.games).toEqual({});
  });

  it('junk under games is dropped, not restored', async () => {
    const enc = (raw: unknown) => 'GS0.' + Buffer.from(JSON.stringify(raw)).toString('base64url');
    const d = await readBackupCode(
      enc({ v: 7, lessons: {}, games: { 'play:0:0': 5, 'play:9:0': {}, 'spot:1': {}, 'play:1:0': {} } }),
    );
    expect(Object.keys(d.games)).toEqual(['play:1:0']);
    expect((await readBackupCode(enc({ v: 7, lessons: {}, games: [1] }))).games).toEqual({});
  });
});
