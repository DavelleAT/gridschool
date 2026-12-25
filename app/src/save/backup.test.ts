// @vitest-environment node
// Backup codes both ways against the live app's own makeBackupCode / readBackupCode, and the restore guard.
import { describe, expect, it } from 'vitest';
import { canon, loadOldApp, viaJSON } from './__tests__/oldApp';
import { S, applyKey, pool, startUseIt, type SavedUseIt } from '../engine';
import { updateLesson } from './actions';
import { SHAPES } from './__tests__/shapes';
import {
  BackupCodeError,
  CODE_LIMITS,
  RESTORE_MESSAGES,
  backupPayload,
  makeBackupCode,
  readBackupCode,
  restoreErrorMessage,
  restoredSave,
  summaryOf,
} from './backup';
import { LESSON_IDS, NEXT_KEYS } from './ids';
import { sanitizeLegacy } from './legacy';
import { freshSave, fromLegacy, playGameKey, readPlayGame, toLegacy } from './model';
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
      const save = fromLegacy(sanitizeLegacy(viaJSON(shape.save)));
      for (const compress of [true, false]) {
        const code = await makeBackupCode(save, { compress });
        expect(code.startsWith(compress ? 'GS1.' : 'GS0.')).toBe(true);
        expect(await oldRestore(code)).toBe(stripped(toLegacy(save)));
      }
    });

  it('the best times at speeds 2 and 3 don’t stop the live app reading a code or a save from here', async () => {
    const raw = viaJSON(SHAPES.find((s) => s.name === 'v7-full')?.save);
    const save = fromLegacy(sanitizeLegacy(raw));
    const kite = save.learn.lessons.kite;
    const spot = kite?.spot;
    if (!spot) throw new Error('no spot');
    const more = structuredClone(save);
    more.learn.lessons.kite = { ...kite, spot: { ...spot, fast2: 25, fast3: 40 } };
    // the live app leaves them out and keeps everything else, its own best too
    expect(await oldRestore(await makeBackupCode(more))).toBe(await oldRestore(await makeBackupCode(save)));
    expect(codeView(toLegacy(more))).toBe(codeView(toLegacy(save)));
    expect(more.learn.lessons.kite.spot?.fast).toBe(spot.fast);
  });

  it('round trip: here -> live app -> here keeps everything a code carries', async () => {
    const save = fromLegacy(sanitizeLegacy(viaJSON(SHAPES.find((s) => s.name === 'v7-full')?.save)), {
      stats: { solved: [3, 1, 0, 2], best: [200, 300, null, 900] },
    });
    // here -> live app (restored there) -> a new code from the live app -> here
    const there = await old.readBackupCode(await makeBackupCode(save));
    old.setProgress(there);
    const back = await readBackupCode(await old.makeBackupCode());
    expect(stripped(back.progress)).toBe(stripped(toLegacy(save)));
    // the live app doesn't know the new app's extras, so they don't survive its code
    expect(back.stats).toBeNull();
    // a code straight from here keeps them
    const direct = await readBackupCode(await makeBackupCode(save));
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
        'learnSessions',
      ].sort(),
    );
    expect(p.v).toBe(7);
  });

  // "Numbers left on keys" was a setting until the redesign's round 2
  it('a code made when the app still had Numbers left opens, and the setting is simply gone', async () => {
    const save = fromLegacy(sanitizeLegacy(viaJSON(SHAPES.find((s) => s.name === 'v7-full')?.save)));
    const p = backupPayload(save);
    const text = JSON.stringify({ ...p, prefs: { ...(p.prefs as object), numbersLeft: false } });
    const d = await readBackupCode('GS0.' + Buffer.from(text).toString('base64url'));
    expect(stripped(d.progress)).toBe(stripped(toLegacy(save)));
    expect(restoredSave(freshSave(), d).settings).toEqual(save.settings);
  });
});

describe('Dim finished numbers in a code', () => {
  it('comes back on; a code from before it has it off; the old app opens a code with it', async () => {
    const save = freshSave();
    const on = { ...save, settings: { ...save.settings, dimFinished: true } };
    const code = await makeBackupCode(on);
    expect(restoredSave(save, await readBackupCode(code)).settings).toEqual(on.settings);
    expect(restoredSave(on, await readBackupCode(await makeBackupCode(save))).settings.dimFinished).toBeUndefined();
    expect(viaJSON(await old.readBackupCode(code))).toEqual(
      viaJSON(await old.readBackupCode(await makeBackupCode(save))),
    );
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
      'That code doesn’t work. Check that you copied all of it.',
    );
    expect(restoreErrorMessage(new SyntaxError('x'))).toBe(RESTORE_MESSAGES.bad);
    expect(RESTORE_MESSAGES.empty).toBe('Paste a backup code first.');
    expect(RESTORE_MESSAGES.cantSave).toBe('Couldn’t save on this device. Your progress wasn’t changed.');
    expect(RESTORE_MESSAGES.restored(3)).toBe('Restored. 3 of 20 mastered.');
  });
});

describe('restoring through the store', () => {
  const started = (): { store: SaveStore; adapter: ReturnType<typeof memoryAdapter> } => {
    const adapter = memoryAdapter();
    const store = new SaveStore({ adapter, writeDelay: 0 });
    store.update(updateLesson('scan', (L) => ({ ...L, seen: true })));
    store.flush();
    return { store, adapter };
  };

  it('a code replaces progress and settings, from the live app', async () => {
    const { store } = started();
    const code = await oldCode(SHAPES.find((s) => s.name === 'v7-full')?.save);
    const check = await store.checkRestore(code, 'play');
    if (!check.ok) throw new Error(check.message);
    expect(check.askFirst).toBe(true);
    expect(check.masteredHere).toBe(0);
    expect(check.masteredInCode).toBe(1);
    const r = store.applyRestore(check);
    expect(r).toEqual({ ok: true, message: 'Restored. 1 of 20 mastered.' });
    const s = store.get();
    expect(s.settings.theme).toBe('dark');
    expect(s.settings.noteStyle).toBe('marks');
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

  it('only the open puzzle per difficulty comes back; anything else under games is left out (A10)', async () => {
    const enc = (raw: unknown) => 'GS0.' + Buffer.from(JSON.stringify(raw)).toString('base64url');
    const game = { data: board(4), undo: [board(0)], redo: [], elapsed: 30, uses: [['junk']], extra: 1 };
    const d = await readBackupCode(
      enc({
        v: 7,
        lessons: {},
        play: { n: [2, 0, 0, 0], cur: [1, -1, -1, -1] },
        games: { 'play:0:1': game, 'play:0:0': 5, 'play:9:0': {}, 'spot:1': {}, 'play:1:0': {} },
      }),
    );
    expect(Object.keys(d.games)).toEqual(['play:0:1']);
    const g = d.games['play:0:1'] as Record<string, unknown>;
    // rebuilt from the fields a game has: no undo steps, no Solved-card counts from the code, nothing extra
    expect(g).toMatchObject({ undo: [], redo: [], uses: null, elapsed: 30 });
    expect(g.extra).toBeUndefined();
    expect((await readBackupCode(enc({ v: 7, lessons: {}, games: [1] }))).games).toEqual({});
  });

  it('an open puzzle Play couldn’t read refuses the whole code, before anything is replaced (A10)', async () => {
    const enc = (raw: unknown) => 'GS0.' + Buffer.from(JSON.stringify(raw)).toString('base64url');
    const zeros = Array.from({ length: 81 }, () => 0);
    const play = { n: [1, 0, 0, 0], cur: [0, -1, -1, -1] };
    const broken = [
      // code-codex #3's probe: a board of zeros and a clock that is an object nobody can turn into a number
      { data: { b: zeros }, elapsed: { toString: null } },
      { data: { b: zeros }, elapsed: -5 },
      { data: { b: zeros }, elapsed: 'soon' },
      { data: { b: zeros.slice(1) }, elapsed: 3 },
      { data: { b: zeros.map(() => 12) }, elapsed: 3 },
      { elapsed: 3 },
      {},
      5,
    ];
    for (const g of broken)
      await expect(readBackupCode(enc({ v: 7, lessons: {}, play, games: { 'play:0:0': g } }))).rejects.toThrow(
        BackupCodeError,
      );
    // through the store: refused with the usual message, and storage is exactly as it was
    const adapter = memoryAdapter();
    const store = new SaveStore({ adapter });
    store.update(updateLesson('scan', (L) => ({ ...L, mastered: true })));
    store.flush();
    const before = adapter.data.get(NEXT_KEYS.save);
    const r = await store.checkRestore(enc({ v: 7, lessons: {}, play, games: { 'play:0:0': broken[0] } }));
    expect(r).toEqual({ ok: false, message: RESTORE_MESSAGES.bad });
    expect(adapter.data.get(NEXT_KEYS.save)).toBe(before);
  });
});

describe('a damaged code fails loudly (A9)', () => {
  const enc = (raw: unknown) => 'GS0.' + Buffer.from(JSON.stringify(raw)).toString('base64url');
  // code-codex #2's probe: the first lesson mastered, and a lastLesson that can't be turned into text. The live app's
  // sanitize throws on it and starts fresh; a restore must not read it as empty progress
  const damaged = enc({ lessons: [{ mastered: true }], lastLesson: { toString: null } });

  it('the code is refused, not read as a fresh start', async () => {
    await expect(readBackupCode(damaged)).rejects.toThrow(BackupCodeError);
    expect(restoreErrorMessage(await readBackupCode(damaged).catch((e: unknown) => e))).toBe(RESTORE_MESSAGES.bad);
  });

  it('through the store: nothing changes, on a device with progress or without', async () => {
    for (const progressed of [true, false]) {
      const adapter = memoryAdapter();
      const store = new SaveStore({ adapter });
      if (progressed) store.update(updateLesson('scan', (L) => ({ ...L, mastered: true })));
      store.flush();
      const before = adapter.data.get(NEXT_KEYS.save);
      expect(await store.checkRestore(damaged)).toEqual({ ok: false, message: RESTORE_MESSAGES.bad });
      expect(adapter.data.get(NEXT_KEYS.save)).toBe(before);
    }
  });

  it('a good code shows what changes before anything does: this device’s counts and the code’s', async () => {
    const adapter = memoryAdapter();
    const store = new SaveStore({ adapter });
    for (const id of ['scan', 'notes', 'nakedsingle', 'hiddensingle', 'elim'])
      store.update(updateLesson(id, (L) => ({ ...L, mastered: true, seen: true })));
    store.update((s) => ({ ...s, stats: { ...s.stats, solved: [3, 0, 0, 0] } }));
    store.flush();
    const before = adapter.data.get(NEXT_KEYS.save);
    const r = await store.checkRestore(enc({ v: 7, lessons: { scan: { seen: true }, notes: { stage: 'drill' } } }));
    if (!r.ok) throw new Error(r.message);
    expect(r.askFirst).toBe(true);
    expect(r.here).toEqual({ learned: 5, started: 5, solved: 3, streak: 0, open: 0, empty: false });
    // a code from the live app has no puzzle counts: this device keeps its own, so that doesn't change
    expect(r.inCode).toEqual({ learned: 0, started: 2, solved: 3, streak: 0, open: 0, empty: false });
    // asking changed nothing
    expect(adapter.data.get(NEXT_KEYS.save)).toBe(before);
  });
});

describe('codes too big to be real are refused before they are unpacked in full (B10)', () => {
  const small = { chars: 2000, bytes: 4000 };
  const enc = (raw: unknown) => 'GS0.' + Buffer.from(JSON.stringify(raw)).toString('base64url');

  it('too many characters: refused before anything is decoded', async () => {
    const code = enc({ v: 7, lessons: {}, pad: 'x'.repeat(3000) });
    await expect(readBackupCode(code, small)).rejects.toMatchObject({ code: 'size' });
    expect(restoreErrorMessage(new BackupCodeError('size'))).toBe(RESTORE_MESSAGES.bad);
  });

  it('a GS0 code over the byte limit', async () => {
    const code = enc({ v: 7, lessons: {}, pad: ' '.repeat(4100) });
    await expect(readBackupCode(code, { chars: 1e6, bytes: 4000 })).rejects.toMatchObject({ code: 'size' });
  });

  it('a short GS1 code that unpacks past the limit stops reading there', async () => {
    const big = new TextEncoder().encode(JSON.stringify({ v: 7, lessons: {}, pad: ' '.repeat(2_000_000) }));
    const packed = new Uint8Array(
      await new Response(new Blob([big]).stream().pipeThrough(new CompressionStream('deflate-raw'))).arrayBuffer(),
    );
    const code = 'GS1.' + Buffer.from(packed).toString('base64url');
    expect(code.length).toBeLessThan(small.chars * 2);
    await expect(readBackupCode(code, { chars: 1e6, bytes: 4000 })).rejects.toMatchObject({ code: 'size' });
  });

  it('the biggest real save fits well inside the limits, both forms', async () => {
    const board = (b0: number) => ({
      b: Array.from({ length: 81 }, (_, i) => (i === 0 ? b0 : 0)),
      notes: Array.from({ length: 81 }, () => 0),
      mistakes: 1,
      log: [],
      hints: [],
      reasons: {},
      last: null,
    });
    const day = (k: number) => new Date(Date.UTC(2025, 0, 1 + k)).toISOString().slice(0, 10);
    const days = Array.from({ length: 400 }, (_, k) => day(k));
    const raw = {
      v: 7,
      days,
      streak: { days, did: Object.fromEntries(days.slice(-60).map((d) => [d, ['lesson', 'spot', 'keep', 'play']])) },
      play: { n: [9999, 9999, 9999, 9999], cur: [9998, 9998, 9998, 9998] },
      lessons: Object.fromEntries(
        LESSON_IDS.map((id) => [
          id,
          {
            stage: 'spot',
            mastered: true,
            seen: true,
            attempts: Array.from({ length: 60 }, (_, k) => ({ ok: k % 3 > 0, time: 1765000000000 + k * 7919 })),
            recent: Array.from({ length: 10 }, (_, k) => id + ':drill:' + String(k)),
            applyDone: Array.from({ length: 30 }, (_, k) => 'b' + String(k * 7919)),
          },
        ]),
      ),
    };
    const s = fromLegacy(sanitizeLegacy(raw));
    const reasons = Object.fromEntries(
      Array.from({ length: 81 }, (_, i) => [String(i), { cell: i, text: 'Only 7 fits here: '.repeat(6) }]),
    );
    for (let L = 0; L < 4; L++)
      s.play.games[playGameKey(L, 9998)] = {
        data: {
          ...board(1),
          notes: Array.from({ length: 81 }, () => 1022),
          reasons,
          log: Array.from({ length: 81 }, (_, i) => i),
        },
        undo: [],
        redo: [],
        elapsed: 35999,
        mode: 'coach',
      };
    for (const compress of [true, false]) {
      const code = await makeBackupCode(s, { compress });
      expect(code.length).toBeLessThan(CODE_LIMITS.chars / 5);
      const d = await readBackupCode(code);
      expect(Object.keys(d.games)).toHaveLength(4);
    }
  });
});

describe('a code holds the unfinished lessons and the bests too (A3)', () => {
  const enc = (raw: unknown) => 'GS0.' + Buffer.from(JSON.stringify(raw)).toString('base64url');
  const sessions = {
    'apply:xwing:svlgk3': {
      b: '0'.repeat(80) + '8',
      m: [[3, 6]],
      order: [80],
      mistakes: 1,
      hints: 2,
      hint: 0,
      told: true,
    },
    'drill:scan:drill': {
      plan: [['scan', 'place']],
      i: 0,
      retries: 0,
      seed: 7,
      used: [],
      hist: [],
      cur: null,
      view: null,
    },
    'warm:notes': { steps: { 1: { step: 1, h: 'abc', state: 'right' } } },
    'pass:scan': { best: 9, of: 10 },
    'checkpoint:basics': { best: 7, of: 8 },
  };
  const played = (): SaveV1 => {
    const s = fromLegacy(sanitizeLegacy({ v: 7, lessons: { xwing: { stage: 'apply', seen: true } } }));
    return { ...s, learn: { ...s.learn, sessions } };
  };

  it('a Use it board, a Practice round, a warm-up, a pass record and a checkpoint best all come back', async () => {
    for (const compress of [true, false]) {
      const back = restoredSave(
        fromLegacy(sanitizeLegacy(null)),
        await readBackupCode(await makeBackupCode(played(), { compress })),
      );
      expect(back.learn.sessions).toEqual(sessions);
    }
  });

  it('restoring your own code on the same phone keeps the Use it board (bugs-codex #4)', async () => {
    const adapter = memoryAdapter();
    const store = new SaveStore({ adapter });
    store.update(() => played());
    store.flush();
    const r = await store.checkRestore(await store.makeBackupCode());
    if (!r.ok) throw new Error(r.message);
    expect(store.applyRestore(r).ok).toBe(true);
    expect(store.get().learn.sessions['apply:xwing:svlgk3']).toEqual(sessions['apply:xwing:svlgk3']);
    const again = new SaveStore({ adapter });
    expect(again.get().learn.sessions['checkpoint:basics']).toEqual({ best: 7, of: 8 });
  });

  it('the live app ignores them (they ride outside its sessions), and still restores everything it knows', async () => {
    const code = await makeBackupCode(played());
    const there = (await old.readBackupCode(code)) as { sessions: Record<string, unknown> };
    expect(there.sessions).toEqual({});
    expect(await oldRestore(code)).toBe(stripped(toLegacy(played())));
  });

  it('old codes (no lesson sessions) restore as before, with none', async () => {
    // shaped like the tester's code (rebuild/TESTER-BACKUP-CODE.txt, kept out of this public repo): v7, every skill
    // opened and taken to Use it, none mastered, stats with nothing solved, no games, no sessions
    const lesson = {
      stage: 'apply',
      step: 0,
      attempts: [],
      mastered: false,
      applied: true,
      passed: false,
      seen: true,
      recent: [],
      learned: true,
      warm: true,
      drilled: true,
      applyDone: ['1tn7rc2'],
    };
    const raw = {
      v: 7,
      theme: 'auto',
      prefs: {
        timer: true,
        mistakes: true,
        haptics: true,
        auto: false,
        match: true,
        peers: true,
        marks: false,
        motion: true,
        sound: false,
        bigText: false,
        shapes: false,
      },
      play: { level: 0, mode: 'coach', n: [0, 0, 0, 0], cur: [-1, -1, -1, -1], tip: false },
      lessons: Object.fromEntries(LESSON_IDS.map((id) => [id, lesson])),
      days: [],
      last: null,
      welcomed: false,
      keep: { n: 0, id: '', sn: -1, streak: 0 },
      how: { spot: 0, keep: 0, drill: 0 },
      streak: { days: [], did: {} },
      stats: { solved: [0, 0, 0, 0], best: [null, null, null, null] },
    };
    for (const code of [enc(raw), await oldCode(raw)]) {
      const d = await readBackupCode(code);
      expect(d.sessions).toEqual({});
      const back = restoredSave(played(), d);
      expect(back.learn.sessions).toEqual({});
      expect(summaryOf(back)).toEqual({ learned: 0, started: 20, solved: 0, streak: 0, open: 0, empty: false });
    }
  });

  it('a lesson session the screens couldn’t read refuses the code; kinds this version doesn’t know are left out', async () => {
    const base = { v: 7, lessons: {} };
    const bad = [
      { 'apply:xwing:svlgk3': { b: 5 } },
      { 'apply:xwing:svlgk3': { b: '0'.repeat(80) } },
      { 'apply:xwing:svlgk3': { b: '0'.repeat(81), mistakes: { toString: null } } },
      { 'drill:scan:drill': { plan: 'x', hist: [], i: 0 } },
      { 'checkpoint:basics': { best: 9, of: 8 } },
      { 'pass:scan': 'x' },
    ];
    for (const learnSessions of bad)
      await expect(readBackupCode(enc({ ...base, learnSessions }))).rejects.toThrow(BackupCodeError);
    const d = await readBackupCode(
      enc({
        ...base,
        learnSessions: { 'someday:scan': { x: 1 }, 'apply:nope:abc': {}, 'pass:scan': { best: 1, of: 2 } },
      }),
    );
    expect(d.sessions).toEqual({ 'pass:scan': { best: 1, of: 2 } });
  });
});

describe('R1-C7: a Notes Use it board in a code must be one Use it can open', () => {
  const enc = (raw: unknown) => 'GS0.' + Buffer.from(JSON.stringify(raw)).toString('base64url');
  const puzzle = pool(S.NOTES, 'apply')[0];
  if (!puzzle) throw new Error('no Notes Use it board');
  const key = 'apply:notes:' + applyKey(puzzle);
  const code = (session: unknown) => enc({ v: 7, lessons: {}, learnSessions: { [key]: session } });

  it('notesBy that isn’t a map of squares to notes refuses the code (Use it would break on it)', async () => {
    // the consumer really does break on the first one
    expect(() => startUseIt(S.NOTES, 0, { cell: 0, hints: 0, hint: 0, notesBy: null } as never)).toThrow();
    for (const notesBy of [null, [], 'x', { 3: 'x' }, { 3: 600 }, { 3: -1 }, { 99: 1 }, { x: 1 }])
      await expect(readBackupCode(code({ cell: 0, hints: 0, hint: 0, notesBy }))).rejects.toThrow(BackupCodeError);
  });

  it('a good one comes over and Use it opens it with its notes', async () => {
    const start = startUseIt(S.NOTES, 0);
    if (!('multi' in start)) throw new Error('not a Notes board');
    const cell = start.multi.cell;
    const d = await readBackupCode(code({ cell, hints: 1, hint: 0, notesBy: { [cell]: 6 } }));
    const back = startUseIt(S.NOTES, 0, d.sessions[key] as SavedUseIt);
    if (!('multi' in back)) throw new Error('not a Notes board');
    expect([...(back.multi.notesBy?.[cell] ?? [])].sort()).toEqual([2, 3]); // bit d is the note d + 1
  });
});

describe('R1-C8: a code with a damaged skill is refused, not read as no progress', () => {
  const enc = (raw: unknown) => 'GS0.' + Buffer.from(JSON.stringify(raw)).toString('base64url');
  it('a known skill that isn’t a record (null, a number, a list, text) refuses the code', async () => {
    for (const scan of [null, 3, [], 'mastered'])
      await expect(readBackupCode(enc({ v: 7, lessons: { scan } }))).rejects.toThrow(BackupCodeError);
  });
  it('fields an old code never had are still fine: a record with fewer fields, or no skills at all', async () => {
    expect(
      (await readBackupCode(enc({ v: 7, lessons: { scan: { mastered: true } } }))).progress.lessons.scan?.mastered,
    ).toBe(true);
    expect((await readBackupCode(enc({ v: 7, lessons: { scan: {} } }))).progress.lessons.scan?.mastered).toBe(false);
    await expect(readBackupCode(enc({ v: 7, lessons: {} }))).resolves.toBeTruthy();
  });
});

// Codex R1-lite review #4 (R1 re-review #9): a code whose skills are there but damaged (a list of nulls, a field of the
// wrong kind) was read leniently: it previewed as empty and could replace progress, or turned junk into mastery.
describe('R1L-C4: a code with damaged skill data is refused; old codes still restore', () => {
  const enc = (raw: unknown) => 'GS0.' + Buffer.from(JSON.stringify(raw)).toString('base64url');
  const refused = (raw: unknown) => expect(readBackupCode(enc(raw))).rejects.toThrow(BackupCodeError);

  it('skills by position that aren’t records (lessons: [null]) refuse the code', async () => {
    await refused({ v: 7, lessons: [null] });
    await refused({ lessons: [{ mastered: true }, null] });
    await refused({ lessons: [{ mastered: true }, 3] });
  });

  it('a known field of the wrong kind refuses the code (no junk mastery)', async () => {
    await refused({ v: 7, lessons: { scan: { mastered: 'junk', attempts: null } } });
    for (const scan of [
      { mastered: 'junk' },
      { mastered: 1 },
      { attempts: null },
      { attempts: [{ time: 'x', ok: true }] },
      { attempts: [null] },
      { step: 'two' },
      { stage: 4 },
      { seen: 'yes' },
      { passed: {} },
      { recent: 'b1' },
      { applyDone: [1] },
      { spot: [] },
    ])
      await refused({ v: 7, lessons: { scan } });
    await refused({ lessons: [{ mastered: 'junk' }] });
  });

  it('through the store: a damaged code changes nothing on a device with progress', async () => {
    const adapter = memoryAdapter();
    const store = new SaveStore({ adapter, writeDelay: 0 });
    store.update(updateLesson('kite', (L) => ({ ...L, mastered: true, passed: true })));
    store.flush();
    const before = adapter.data.get(NEXT_KEYS.save);
    for (const raw of [
      { v: 7, lessons: [null] },
      { v: 7, lessons: { scan: { mastered: 'junk', attempts: null } } },
    ])
      expect((await store.checkRestore(enc(raw))).ok).toBe(false);
    expect(adapter.data.get(NEXT_KEYS.save)).toBe(before);
    expect(store.get().learn.lessons.kite?.mastered).toBe(true);
  });

  it('valid old codes still restore: by position, by id with fewer fields, the old visited flag', async () => {
    const list = await readBackupCode(enc({ lessons: [{ mastered: true, attempts: [{ ok: true, time: 5 }] }, {}] }));
    expect(list.progress.lessons.scan?.mastered).toBe(true);
    const v4 = await readBackupCode(enc({ v: 4, lessons: { xwing: { mastered: true, step: 2, visited: true } } }));
    expect(v4.progress.lessons.xwing?.mastered).toBe(true);
    for (const shape of REAL) {
      const raw = viaJSON(shape.save) as Record<string, unknown>;
      if (!raw.lessons || typeof raw.lessons !== 'object') continue;
      // what the live app makes of each shape, as a code: restores here
      await expect(readBackupCode(await oldCode(shape.save))).resolves.toBeTruthy();
    }
  });
});

describe('R1-C9: a code with only an unfinished puzzle counts it', () => {
  it('a fresh game with a 9 at R1C3 round-trips, and the summary says it is there', async () => {
    const s = fromLegacy(sanitizeLegacy({ v: 7 }));
    const b = Array.from({ length: 81 }, () => 0);
    b[2] = 9;
    const noNotes = () => Array.from({ length: 81 }, () => 0);
    const game = {
      data: {
        b,
        notes: noNotes(),
        corner: noNotes(),
        center: noNotes(),
        removed: noNotes(),
        proven: noNotes(),
        mistakes: 0,
        log: [],
        hints: [],
        last: null,
        reasons: {},
      },
      elapsed: 3,
    };
    const withGame: SaveV1 = {
      ...s,
      play: { ...s.play, n: [1, 0, 0, 0], cur: [0, -1, -1, -1], games: { [playGameKey(0, 0)]: game } },
    };
    const back = restoredSave(
      fromLegacy(sanitizeLegacy({ v: 7 })),
      await readBackupCode(await makeBackupCode(withGame)),
    );
    expect(readPlayGame(back, 0)?.data.b[2]).toBe(9);
    expect(summaryOf(back)).toMatchObject({ open: 1, empty: false });
    expect(summaryOf(s)).toMatchObject({ open: 0, empty: true });
  });
});
