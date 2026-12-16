// Storage that refuses (review 4, B5): the tab says so and stays that way until it can save, nothing is taken that
// couldn't be saved, Try again works, and a player with nothing to lose can still play, clearly without saving.
import { describe, expect, it } from 'vitest';
import { markPractice, setPlayGame, updateLesson } from './actions';
import { LIVE_KEYS, NEXT_KEYS } from './ids';
import { parseSave, readPlayGame } from './model';
import { memoryAdapter } from './storage';
import { SaveStore } from './store';
import type { PlayGameSave, SaveV1 } from './types';
import { tabWriter } from './writer';

const noNotes = () => Array.from({ length: 81 }, () => 0);
const game = (b: number[]): PlayGameSave => ({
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
  undo: [],
  redo: [],
  noteMode: false,
  markMode: null,
  lastMark: 'center',
  elapsed: 5,
  uses: null,
  mode: 'coach',
  paused: false,
  hint: 0,
});

describe('first launch with storage refusing every write (bugs-codex #10)', () => {
  it('blocked, not “can save”; nothing taken; with nothing to lose, play without saving is offered', () => {
    const a = memoryAdapter();
    a.fail = true;
    const store = new SaveStore({ adapter: a });
    expect(store.status.writer).toBe('active');
    expect(store.status.canSave).toBe(false);
    expect(store.status.blocked).not.toBeNull();
    expect(store.update(markPractice('play'))).toBe(false);
    expect(store.playWithoutSaving()).toBe(true);
    expect(store.status).toMatchObject({ canSave: true, temporary: true });
    expect(store.update(updateLesson('scan', (L) => ({ ...L, mastered: true })))).toBe(true);
    // storage comes back: Try again saves what was played
    a.fail = false;
    store.retry();
    expect(store.status).toMatchObject({ canSave: true, temporary: false, blocked: null });
    const p = parseSave(a.data.get(NEXT_KEYS.save) ?? null);
    expect(p.kind === 'ok' && p.save.learn.lessons.scan?.mastered).toBe(true);
  });

  it('R1-C2: Try again keeps the game played without saving: the exact move, the open puzzle and the settings', () => {
    const a = memoryAdapter();
    a.fail = true;
    const store = new SaveStore({ adapter: a });
    expect(store.playWithoutSaving()).toBe(true);
    // Play starts Easy puzzle 0 and the player puts a 1 at R1C3, with sound on
    const b = Array.from({ length: 81 }, () => 0);
    b[2] = 1;
    expect(store.update((s) => ({ ...s, play: { ...s.play, n: [1, 0, 0, 0], cur: [0, -1, -1, -1] } }))).toBe(true);
    store.update(setPlayGame(0, 0, game(b)));
    store.setSettings({ sound: true });
    a.fail = false;
    store.retry();
    expect(store.status).toMatchObject({ canSave: true, temporary: false, blocked: null });
    const check = (s: SaveV1) => {
      expect(s.play.cur[0]).toBe(0);
      expect(s.play.n[0]).toBe(1);
      expect(readPlayGame(s, 0)?.data.b[2]).toBe(1);
      expect(s.settings.sound).toBe(true);
    };
    check(store.get());
    const p = parseSave(a.data.get(NEXT_KEYS.save) ?? null);
    if (p.kind !== 'ok') throw new Error('not saved');
    check(p.save);
    store.dispose();
    check(new SaveStore({ adapter: a }).get());
  });

  it('with progress on the device (the old app’s save), play without saving is not offered: it stays protected', () => {
    const a = memoryAdapter({ [LIVE_KEYS.store]: JSON.stringify({ v: 7, lessons: { kite: { mastered: true } } }) });
    a.fail = true;
    const store = new SaveStore({ adapter: a });
    expect(store.status.canSave).toBe(false);
    expect(store.get().learn.lessons.kite?.mastered).toBe(true);
    expect(store.playWithoutSaving()).toBe(false);
    expect(store.update(markPractice('play'))).toBe(false);
    // Try again once storage works: the switch finishes, progress intact
    a.fail = false;
    store.retry();
    expect(store.status).toMatchObject({ canSave: true, blocked: null });
    expect(store.get().learn.lessons.kite?.mastered).toBe(true);
  });
});

describe('the claim to save (code-codex #6)', () => {
  it('a claim storage didn’t take is not “can save”', () => {
    const a = memoryAdapter({ [NEXT_KEYS.switched]: '1' });
    const set = a.set.bind(a);
    a.set = (k, v) => (k === 'gsnext.writer' ? false : set(k, v));
    const store = new SaveStore({ adapter: a });
    expect(store.status).toMatchObject({ writer: 'active', blocked: 'storage', canSave: false });
    a.set = set;
    store.retry();
    expect(store.status).toMatchObject({ writer: 'active', blocked: null, canSave: true });
  });

  it('a Web Lock the browser refuses outright falls back to the storage claim instead of starting for ever', async () => {
    const a = memoryAdapter({ [NEXT_KEYS.switched]: '1' });
    const locks = { request: () => Promise.reject(new DOMException('no', 'SecurityError')) };
    const store = new SaveStore({ adapter: a, writer: tabWriter(a, { locks, liveTabKeys: true }) });
    expect(store.status.writer).toBe('starting');
    await new Promise((r) => setTimeout(r, 0));
    expect(store.status).toMatchObject({ writer: 'active', canSave: true });
  });
});

// Codex R1-lite review #1: storage that can't be read looks empty, so Play without saving is offered on a device that
// does hold a game. Try again must never write what was played over what storage holds.
describe('R1L-C1: Try again never writes play without saving over a saved game', () => {
  const R1C3 = 2,
    R1C7 = 6;
  const board = (cell: number, n: number) => {
    const b = Array.from({ length: 81 }, () => 0);
    b[cell] = n;
    return b;
  };
  const easy0 = (s: SaveV1) => ({ ...s, play: { ...s.play, n: [1, 0, 0, 0], cur: [0, -1, -1, -1] } });
  /** a device with Easy 0 saved, a 9 at R1C3 (in gsnext.save, the old app's copy and, after one more write, the spare) */
  function saved() {
    const a = memoryAdapter();
    const first = new SaveStore({ adapter: a, writeDelay: 0 });
    first.update(easy0);
    first.update(setPlayGame(0, 0, game(board(R1C3, 9))));
    first.update(markPractice('play'));
    first.flush();
    first.dispose();
    return a;
  }
  /** a reload where storage refuses reads as well as writes: it looks empty */
  function denied(a: ReturnType<typeof memoryAdapter>) {
    const get = a.get.bind(a);
    let deny = true;
    a.get = (k) => (deny ? null : get(k));
    a.fail = true;
    const store = new SaveStore({ adapter: a, writeDelay: 0 });
    return {
      store,
      allow: () => {
        deny = false;
        a.fail = false;
      },
    };
  }
  const nine = (s: SaveV1 | null) => (s ? readPlayGame(s, 0)?.data.b : undefined);
  const stored = (a: ReturnType<typeof memoryAdapter>, key: string): SaveV1 | null => {
    const p = parseSave(a.data.get(key) ?? null);
    return p.kind === 'ok' ? p.save : null;
  };
  const mirrorBoard = (a: ReturnType<typeof memoryAdapter>) =>
    (JSON.parse(a.data.get(LIVE_KEYS.store) ?? '{}') as { sessions?: Record<string, { data: { b: number[] } }> })
      .sessions?.['play:0:0']?.data.b;
  const everyCopy = (a: ReturnType<typeof memoryAdapter>) => [
    nine(stored(a, NEXT_KEYS.save)),
    nine(stored(a, NEXT_KEYS.lastGood)),
    mirrorBoard(a),
  ];

  it('the same puzzle played without saving: the saved 9 stays in every copy, after Try again and a further save', () => {
    const a = saved();
    const { store, allow } = denied(a);
    expect(store.status.blocked).not.toBeNull();
    expect(store.playWithoutSaving()).toBe(true);
    // Play starts Easy puzzle 0 (it looks like nothing was started) and the player puts an 8 at R1C7
    store.update(easy0);
    store.update(setPlayGame(0, 0, game(board(R1C7, 8))));
    allow();
    store.retry();
    expect(store.status).toMatchObject({ canSave: true, temporary: false, blocked: null });
    expect(nine(store.get())?.[R1C3]).toBe(9);
    for (const b of everyCopy(a)) expect([b?.[R1C3], b?.[R1C7]]).toEqual([9, 0]);
    // a further save: the spare copy turns over, and still holds the 9
    store.update(markPractice('lesson'));
    store.flush();
    for (const b of everyCopy(a)) expect([b?.[R1C3], b?.[R1C7]]).toEqual([9, 0]);
    store.dispose();
    expect(nine(new SaveStore({ adapter: a }).get())?.[R1C3]).toBe(9);
  });

  it('writes refused but reads fine: Try again keeps the saved game too', () => {
    const a = memoryAdapter({ [NEXT_KEYS.switched]: '1' });
    const first = new SaveStore({ adapter: a, writeDelay: 0 });
    expect(first.playWithoutSaving()).toBe(false);
    first.dispose();
    // nothing saved yet: playing without saving is offered; meanwhile another tab saves Easy 0 with a 9
    a.fail = true;
    const store = new SaveStore({ adapter: a, writeDelay: 0 });
    expect(store.playWithoutSaving()).toBe(true);
    store.update(easy0);
    store.update(setPlayGame(0, 0, game(board(R1C7, 8))));
    a.fail = false;
    const other = saved();
    for (const k of [NEXT_KEYS.save, NEXT_KEYS.lastGood, LIVE_KEYS.store]) a.data.set(k, other.data.get(k) ?? '');
    store.retry();
    expect(nine(store.get())?.[R1C3]).toBe(9);
    expect(nine(stored(a, NEXT_KEYS.save))?.[R1C7]).toBe(0);
    expect(mirrorBoard(a)?.[R1C3]).toBe(9);
  });

  it('a lesson session on the same key and the settings: what storage holds wins; what it doesn’t have comes over', () => {
    const a = memoryAdapter();
    const first = new SaveStore({ adapter: a, writeDelay: 0 });
    first.update((s) => ({
      ...s,
      learn: { ...s.learn, sessions: { 'pass:scan': { best: 6, of: 6 }, 'checkpoint:basics': { best: 4, of: 6 } } },
    }));
    first.update(updateLesson('scan', (L) => ({ ...L, seen: true, step: 2 })));
    first.setSettings({ sound: false });
    first.flush();
    first.dispose();
    const { store, allow } = denied(a);
    expect(store.playWithoutSaving()).toBe(true);
    store.update((s) => ({
      ...s,
      learn: { ...s.learn, sessions: { 'pass:scan': { best: 1, of: 6 }, 'pass:notes': { best: 5, of: 6 } } },
    }));
    store.update(updateLesson('notes', (L) => ({ ...L, seen: true })));
    store.update(easy0);
    store.update(setPlayGame(0, 0, game(board(R1C7, 8))));
    store.setSettings({ sound: true });
    allow();
    store.retry();
    for (const s of [store.get(), stored(a, NEXT_KEYS.save)]) {
      if (!s) throw new Error('not saved');
      expect(s.learn.sessions['pass:scan']).toEqual({ best: 6, of: 6 });
      expect(s.learn.sessions['checkpoint:basics']).toEqual({ best: 4, of: 6 });
      expect(s.learn.sessions['pass:notes']).toEqual({ best: 5, of: 6 });
      expect(s.learn.lessons.scan?.step).toBe(2);
      expect(s.learn.lessons.notes?.seen).toBe(true);
      expect(s.settings.sound).toBe(false);
      // storage had no game open: the one played comes over
      expect(readPlayGame(s, 0)?.data.b[R1C7]).toBe(8);
    }
  });
});
