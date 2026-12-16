// Codex's re-review of R1 (review 4, CODEX-REREVIEW.md), the regressions against main: under the same failures R1 must
// keep at least what main keeps. Each probe is the re-review's, on an Easy game with exact squares and its clock.
import { describe, expect, it } from 'vitest';
import { recordSolve, setPlayGame, updateLesson } from './actions';
import { LIVE_KEYS, NEXT_KEYS } from './ids';
import { parseSave, readPlayGame } from './model';
import { memoryAdapter, type MemoryAdapter } from './storage';
import { SaveStore } from './store';
import type { PlayGameSave, SaveV1 } from './types';

const zeros = () => Array.from({ length: 81 }, () => 0);
const game = (b: number[], elapsed: number): PlayGameSave => ({
  data: {
    b,
    notes: zeros(),
    corner: zeros(),
    center: zeros(),
    removed: zeros(),
    proven: zeros(),
    mistakes: 0,
    log: [],
    hints: [],
    last: null,
    reasons: {},
  },
  undo: [],
  redo: [],
  noteMode: false,
  markMode: null,
  lastMark: 'center',
  elapsed,
  uses: null,
  mode: 'coach',
  paused: false,
  hint: 0,
});
/** Easy 0's board with numbers put in: [square, number] */
const board = (...moves: [number, number][]) => {
  const b = zeros();
  for (const [i, n] of moves) b[i] = n;
  return b;
};
const R1C3 = 2,
  R1C7 = 6;

const stored = (a: MemoryAdapter, key: string): SaveV1 | null => {
  const p = parseSave(a.data.get(key) ?? null);
  return p.kind === 'ok' ? p.save : null;
};
const easy = (s: SaveV1 | null) => (s ? readPlayGame(s, 0) : null);

/** storage refuses only `key` from now on; returns the undo */
const refuse = (a: MemoryAdapter, key: string) => {
  const set = a.set.bind(a);
  a.set = (k, v) => (k === key ? false : set(k, v));
  return () => {
    a.set = set;
  };
};

/** Synced after the switch: Scanning mastered, one Easy solve, sound on, Easy 0 open with 9 at R1C3 at 5 seconds. */
function synced(): { a: MemoryAdapter; s: SaveStore } {
  const a = memoryAdapter();
  const s = new SaveStore({ adapter: a });
  s.update(updateLesson('scan', (L) => ({ ...L, mastered: true, stage: 'done' })));
  s.update(recordSolve(0, 123));
  s.setSettings({ sound: true });
  s.update((x) => ({ ...x, play: { ...x.play, n: [1, 0, 0, 0], cur: [0, -1, -1, -1] } }));
  s.update(setPlayGame(0, 0, game(board([R1C3, 9]), 5)));
  expect(s.flush()).toBe(true);
  return { a, s };
}

describe('Codex re-review #5: a stale synced mirror never beats a newer spare', () => {
  it('two refused mirror writes, then the save is lost: the newer move comes back (main recovers it at 6 s)', () => {
    const { a, s } = synced();
    const allow = refuse(a, LIVE_KEYS.store);
    s.update(setPlayGame(0, 0, game(board([R1C3, 9], [R1C7, 8]), 6)));
    expect(s.flush()).toBe(false);
    s.update(setPlayGame(0, 0, game(board([R1C3, 9], [R1C7, 8]), 7)));
    expect(s.flush()).toBe(false);
    s.dispose(false);
    allow();
    a.data.delete(NEXT_KEYS.save);
    const back = new SaveStore({ adapter: a });
    const g = easy(back.get());
    expect(back.get().play.cur[0]).toBe(0);
    expect(g?.data.b[R1C3]).toBe(9);
    expect(g?.data.b[R1C7]).toBe(8);
    // at least main's 6 seconds (R1's spare holds the latest save: 7)
    expect(g?.elapsed).toBeGreaterThanOrEqual(6);
    expect(back.get().settings.sound).toBe(true);
    expect(back.get().learn.lessons.scan?.mastered).toBe(true);
    back.dispose(false);
  });

  it('one refused mirror write, then the save is lost: the move comes back', () => {
    const { a, s } = synced();
    const allow = refuse(a, LIVE_KEYS.store);
    s.update(setPlayGame(0, 0, game(board([R1C3, 9], [R1C7, 8]), 6)));
    expect(s.flush()).toBe(false);
    s.dispose(false);
    allow();
    a.data.delete(NEXT_KEYS.save);
    const g = easy(new SaveStore({ adapter: a }).get());
    expect(g?.data.b[R1C7]).toBe(8);
    expect(g?.elapsed).toBe(6);
  });

  it('C4 still holds: a refused spare with a newer mirror: the mirror’s move comes back, nothing older wins', () => {
    const { a, s } = synced();
    const allow = refuse(a, NEXT_KEYS.lastGood);
    s.update(setPlayGame(0, 0, game(board([R1C3, 9], [R1C7, 8]), 6)));
    expect(s.flush()).toBe(true);
    s.dispose(false);
    allow();
    // the spare is a save behind; the old app's copy has the move
    expect(easy(stored(a, NEXT_KEYS.lastGood))?.data.b[R1C7]).toBe(0);
    a.data.delete(NEXT_KEYS.save);
    const back = new SaveStore({ adapter: a });
    const g = easy(back.get());
    expect(g?.data.b[R1C7]).toBe(8);
    expect(g?.elapsed).toBe(6);
    // the new app's own extras from the spare
    expect(back.get().stats.solved[0]).toBe(1);
    expect(back.get().stats.best[0]).toBe(123);
  });

  it('no record (which copy is newer isn’t proven): the spare’s game stays, as on main; the mirror only adds progress', () => {
    const { a, s } = synced();
    const allow = refuse(a, NEXT_KEYS.lastGood);
    s.update(setPlayGame(0, 0, game(board([R1C3, 9], [R1C7, 8]), 6)));
    s.update(updateLesson('notes', (L) => ({ ...L, seen: true, attempts: [{ ok: true, time: 42 }] })));
    expect(s.flush()).toBe(true);
    s.dispose(false);
    allow();
    a.data.delete(NEXT_KEYS.liveSyncRev);
    a.data.delete(NEXT_KEYS.save);
    const back = new SaveStore({ adapter: a }).get();
    // R1 fix pass 4, principle 2: a copy only wins on proof. Main keeps only the spare: 9 at R1C3 at 5 seconds
    const g = easy(back);
    expect(g?.data.b[R1C3]).toBe(9);
    expect(g?.data.b[R1C7]).toBe(0);
    expect(g?.elapsed).toBe(5);
    // the answer only the old app's copy holds is kept (more than main)
    expect(back.learn.lessons.notes?.attempts).toEqual([{ ok: true, time: 42 }]);
  });

  it('C4 still holds: a broken save with both copies in step loses nothing from the last write', () => {
    const { a, s } = synced();
    s.update(setPlayGame(0, 0, game(board([R1C3, 9], [R1C7, 8]), 6)));
    s.update(recordSolve(0, 99));
    expect(s.flush()).toBe(true);
    s.dispose(false);
    a.data.set(NEXT_KEYS.save, '{broken');
    const back = new SaveStore({ adapter: a });
    expect(easy(back.get())?.data.b[R1C7]).toBe(8);
    expect(back.get().stats.solved[0]).toBe(2);
    expect(back.get().stats.best[0]).toBe(99);
  });
});

describe('Codex re-review #1: a damaged old-app copy never replaces the healthy game, and the spare keeps it', () => {
  const damaged: [string, string][] = [
    ['{}', '{}'],
    ['a version and no skills', '{"v":7,"lessons":{}}'],
    ['skills but no other section', '{"v":7,"lessons":{"scan":{"stage":"done","mastered":true,"attempts":[]}}}'],
  ];
  for (const [name, text] of damaged)
    it('the old app’s key holds ' + name + ': the open game, its clock and the settings stay', () => {
      const { a, s } = synced();
      s.dispose(false);
      const spare = a.data.get(NEXT_KEYS.lastGood);
      a.data.set(LIVE_KEYS.store, text);
      const back = new SaveStore({ adapter: a });
      // nothing new in the damaged copy: the spare isn't written over
      expect(a.data.get(NEXT_KEYS.lastGood)).toBe(spare);
      const check = (x: SaveV1 | null) => {
        expect(x?.play.cur[0]).toBe(0);
        expect(easy(x)?.data.b[R1C3]).toBe(9);
        expect(easy(x)?.elapsed).toBe(5);
        expect(x?.settings.sound).toBe(true);
        expect(x?.learn.lessons.scan?.mastered).toBe(true);
        expect(x?.stats.solved[0]).toBe(1);
        expect(x?.stats.best[0]).toBe(123);
      };
      check(back.get());
      check(stored(a, NEXT_KEYS.save));
      // main's outcome: the spare still holds the game, so losing the save now still brings it back
      check(stored(a, NEXT_KEYS.lastGood));
      back.dispose(false);
      a.data.delete(NEXT_KEYS.save);
      check(new SaveStore({ adapter: a }).get());
    });

  it('the damaged copy is written again from the healthy save, so a rollback reads the game and the settings', () => {
    const { a, s } = synced();
    s.dispose(false);
    a.data.set(LIVE_KEYS.store, '{}');
    new SaveStore({ adapter: a }).dispose(false);
    const live = JSON.parse(a.data.get(LIVE_KEYS.store) ?? '{}') as {
      prefs: { sound: boolean };
      lessons: Record<string, { mastered: boolean }>;
    };
    expect(live.prefs.sound).toBe(true);
    expect(live.lessons.scan?.mastered).toBe(true);
  });

  it('progress only the damaged copy holds is kept too; the healthy copy’s game and settings still win', () => {
    const { a, s } = synced();
    s.dispose(false);
    a.data.set(LIVE_KEYS.store, '{"v":7,"lessons":{"kite":{"stage":"done","mastered":true,"attempts":[]}}}');
    const back = new SaveStore({ adapter: a });
    expect(back.get().learn.lessons.kite?.mastered).toBe(true);
    expect(back.get().learn.lessons.scan?.mastered).toBe(true);
    expect(easy(back.get())?.data.b[R1C3]).toBe(9);
    expect(back.get().settings.sound).toBe(true);
    expect(easy(stored(a, NEXT_KEYS.lastGood))?.data.b[R1C3]).toBe(9);
  });
});

describe('R1 fix pass 3: a reconciliation with the old app’s copy never overwrites the spare', () => {
  it('Codex’s final check: only the open game in the old app’s copy is null; the spare keeps it, as on main', () => {
    const { a, s } = synced();
    s.dispose(false);
    const live = JSON.parse(a.data.get(LIVE_KEYS.store) ?? '{}') as { sessions: Record<string, unknown> };
    live.sessions['play:0:0'] = null;
    a.data.set(LIVE_KEYS.store, JSON.stringify(live));
    const back = new SaveStore({ adapter: a });
    // looked at straight away: the spare still holds the game
    const spare = stored(a, NEXT_KEYS.lastGood);
    expect(spare?.play.cur[0]).toBe(0);
    expect(easy(spare)?.data.b[R1C3]).toBe(9);
    expect(easy(spare)?.elapsed).toBe(5);
    back.dispose(false);
    a.data.delete(NEXT_KEYS.save);
    const again = new SaveStore({ adapter: a });
    expect(easy(again.get())?.data.b[R1C3]).toBe(9);
    expect(easy(again.get())?.elapsed).toBe(5);
    expect(again.get().settings.sound).toBe(true);
    again.dispose(false);
  });

  /** the old app after a rollback: a move at R1C7 at 6 seconds, Kite mastered */
  const rollback = (a: MemoryAdapter) => {
    const live = JSON.parse(a.data.get(LIVE_KEYS.store) ?? '{}') as {
      sessions: Record<string, PlayGameSave>;
      lessons: Record<string, { mastered: boolean; stage: string }>;
    };
    live.sessions['play:0:0'] = game(board([R1C3, 9], [R1C7, 8]), 6);
    live.lessons.kite = {
      ...(live.lessons.kite ?? { mastered: false, stage: 'learn' }),
      mastered: true,
      stage: 'done',
    };
    a.data.set(LIVE_KEYS.store, JSON.stringify(live));
  };

  it('a real rollback: the old app’s newer game still wins; the spare takes it at the next write', () => {
    const { a, s } = synced();
    s.dispose(false);
    rollback(a);
    const back = new SaveStore({ adapter: a });
    expect(easy(back.get())?.data.b[R1C7]).toBe(8);
    expect(easy(back.get())?.elapsed).toBe(6);
    expect(back.get().learn.lessons.kite?.mastered).toBe(true);
    // until then the spare is the save before, as main keeps it
    expect(easy(stored(a, NEXT_KEYS.lastGood))?.data.b[R1C7]).toBe(0);
    back.setSettings({ theme: 'dark' });
    expect(back.flush()).toBe(true);
    expect(easy(stored(a, NEXT_KEYS.lastGood))?.data.b[R1C7]).toBe(8);
    back.dispose(false);
  });

  it('a real rollback, then the save is lost before the next write: the spare’s game, the old app’s progress too', () => {
    const { a, s } = synced();
    s.dispose(false);
    rollback(a);
    new SaveStore({ adapter: a }).dispose(false);
    a.data.delete(NEXT_KEYS.save);
    const back = new SaveStore({ adapter: a });
    // main keeps only the spare here; the progress from the old app's copy is kept as well
    expect(easy(back.get())?.data.b[R1C3]).toBe(9);
    expect(back.get().learn.lessons.kite?.mastered).toBe(true);
    expect(back.get().learn.lessons.scan?.mastered).toBe(true);
    expect(back.get().settings.sound).toBe(true);
    expect(back.get().stats.best[0]).toBe(123);
  });

  it('gsnext.save changed under the app with its rev unchanged: recovery never takes the copy written from it', () => {
    const { a, s } = synced();
    s.dispose(false);
    const save = JSON.parse(a.data.get(NEXT_KEYS.save) ?? '{}') as SaveV1;
    save.settings = { ...save.settings, sound: 'x' as unknown as boolean };
    a.data.set(NEXT_KEYS.save, JSON.stringify(save));
    // read with the default (as on main), and the old app's copy written again from it
    const back = new SaveStore({ adapter: a });
    expect(back.get().settings.sound).toBe(false);
    back.dispose(false);
    a.data.delete(NEXT_KEYS.save);
    expect(new SaveStore({ adapter: a }).get().settings.sound).toBe(true);
  });
});

// R1 fix pass 4 (Codex's sweep check): the revision record refused, absent or stale is not proof that the old app's
// copy is newer, so it never wins over a valid spare.
describe('R1 fix pass 4: a refused, absent or stale revision record never lets the old app’s copy beat the spare', () => {
  /** Codex's probe: only the mirror's open game set to null; the first reopen as `record` says; then the save lost */
  const probe = (record: 'refused' | 'absent' | 'stale') => {
    const { a, s } = synced();
    s.update((x) => ({ ...x, app: { ...x.app, where: 'play' } }));
    expect(s.flush()).toBe(true);
    s.dispose(false);
    const before = a.data.get(NEXT_KEYS.liveSyncRev) ?? '';
    const mirror = JSON.parse(a.data.get(LIVE_KEYS.store) ?? '{}') as { sessions: Record<string, unknown> };
    mirror.sessions['play:0:0'] = null;
    a.data.set(LIVE_KEYS.store, JSON.stringify(mirror));
    const allow = record === 'refused' ? refuse(a, NEXT_KEYS.liveSyncRev) : () => undefined;
    const first = new SaveStore({ adapter: a });
    first.dispose(false);
    allow();
    if (record === 'absent') a.data.delete(NEXT_KEYS.liveSyncRev);
    if (record === 'stale') a.data.set(NEXT_KEYS.liveSyncRev, before);
    a.data.delete(NEXT_KEYS.save);
    const back = new SaveStore({ adapter: a }).get();
    // main 87ff5c2 restores 9 at R1C3 at 5 seconds with sound on
    const g = easy(back);
    expect(g?.data.b[R1C3]).toBe(9);
    expect(g?.elapsed).toBe(5);
    expect(back.settings.sound).toBe(true);
    expect(back.learn.lessons.scan?.mastered).toBe(true);
  };
  it('refused while the app reopens', () => {
    probe('refused');
  });
  it('taken out after it closes', () => {
    probe('absent');
  });
  it('stale (the record of an earlier copy)', () => {
    probe('stale');
  });

  it('#5 with the record absent before two refused mirror writes: the spare’s 8 at 7 seconds comes back', () => {
    const { a, s } = synced();
    a.data.delete(NEXT_KEYS.liveSyncRev);
    const allow = refuse(a, LIVE_KEYS.store);
    s.update(setPlayGame(0, 0, game(board([R1C3, 9], [R1C7, 8]), 6)));
    expect(s.flush()).toBe(false);
    s.update(setPlayGame(0, 0, game(board([R1C3, 9], [R1C7, 8]), 7)));
    expect(s.flush()).toBe(false);
    s.dispose(false);
    allow();
    a.data.delete(NEXT_KEYS.save);
    const g = easy(new SaveStore({ adapter: a }).get());
    // main recovers 8 at 6 seconds; ed6b86a went back to an empty square at 5
    expect(g?.data.b[R1C7]).toBe(8);
    expect(g?.elapsed).toBeGreaterThanOrEqual(6);
  });
});
