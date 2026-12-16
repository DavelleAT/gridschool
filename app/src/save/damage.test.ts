// R1 fix pass 4 (review 4, Codex's sweep check): damaged data is missing, never a value (principle 1), and a recovery
// never writes over a copy with a save that holds less (principle 3). Main 87ff5c2's outcome is in each test's comment.
import { describe, expect, it } from 'vitest';
import { recordSolve, setPlayGame, updateLesson } from './actions';
import { LIVE_KEYS, NEXT_KEYS } from './ids';
import { readPlayGame } from './model';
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

// R1 fix pass 4 (Codex's sweep check), principle 1: damage is missing, never an answer, a miss or a mastery.
/** Scanning mastered with 60 answers at distinct times; then a move to Play, so both spares hold the answers */
function sixty(): MemoryAdapter {
  const a = memoryAdapter();
  const s = new SaveStore({ adapter: a });
  const attempts = Array.from({ length: 60 }, (_, k) => ({ ok: true, time: 1000 + k }));
  s.update(updateLesson('scan', (L) => ({ ...L, mastered: true, stage: 'done', seen: true, attempts })));
  expect(s.flush()).toBe(true);
  s.update((x) => ({ ...x, app: { ...x.app, where: 'play' } }));
  expect(s.flush()).toBe(true);
  s.dispose(false);
  return a;
}
const answers = (x: SaveV1) => x.learn.lessons.scan?.attempts ?? [];

describe('R1 fix pass 4: a damaged answer or flag never counts', () => {
  it('Codex’s probe: the mirror’s last answer set to null displaces nothing and records no miss', () => {
    const a = sixty();
    const mirror = JSON.parse(a.data.get(LIVE_KEYS.store) ?? '{}') as {
      lessons: Record<string, { attempts: { ok: unknown }[] }>;
    };
    const last = mirror.lessons.scan?.attempts[59];
    if (last) last.ok = null;
    a.data.set(LIVE_KEYS.store, JSON.stringify(mirror));
    const first = new SaveStore({ adapter: a });
    expect(answers(first.get())).toHaveLength(60);
    expect(answers(first.get()).every((x) => x.ok)).toBe(true);
    first.dispose(false);
    a.data.delete(NEXT_KEYS.save);
    const back = new SaveStore({ adapter: a }).get();
    // main recovers all 60; ed6b86a had 59 right, lost the oldest and added a miss at the last one's time
    expect(answers(back)).toEqual(Array.from({ length: 60 }, (_, k) => ({ ok: true, time: 1000 + k })));
  });

  for (const key of [LIVE_KEYS.store, NEXT_KEYS.save])
    it('an unearned Notes mastered flag set to {} in ' + key + ' never becomes a mastery', () => {
      const a = sixty();
      const raw = JSON.parse(a.data.get(key) ?? '{}') as Record<string, unknown>;
      const lessons = (key === NEXT_KEYS.save ? (raw.learn as Record<string, unknown>).lessons : raw.lessons) as Record<
        string,
        Record<string, unknown>
      >;
      if (lessons.notes) lessons.notes.mastered = {};
      a.data.set(key, JSON.stringify(raw));
      const first = new SaveStore({ adapter: a });
      expect(first.get().learn.lessons.notes?.mastered).toBe(false);
      first.dispose(false);
      a.data.delete(NEXT_KEYS.save);
      expect(new SaveStore({ adapter: a }).get().learn.lessons.notes?.mastered).toBe(false);
    });
});

describe('R1 fix pass 4, principle 1: a part of gsnext.save read as missing comes back from the spare', () => {
  it('a damaged flag or answer in gsnext.save shows what the spare holds (main’s !!{} only got it right by chance)', () => {
    const { a, s } = synced();
    s.update(updateLesson('notes', (L) => ({ ...L, learned: true, seen: true, attempts: [{ ok: true, time: 7 }] })));
    expect(s.flush()).toBe(true);
    s.dispose(false);
    const raw = JSON.parse(a.data.get(NEXT_KEYS.save) ?? '{}') as {
      learn: { lessons: Record<string, Record<string, unknown>>; sessions: Record<string, unknown> };
      play: { games: Record<string, unknown> };
    };
    const notes = raw.learn.lessons.notes ?? {};
    notes.learned = 'x';
    notes.attempts = [{ ok: null, time: 7 }];
    raw.play.games['play:0:0'] = null;
    a.data.set(NEXT_KEYS.save, JSON.stringify(raw));
    const back = new SaveStore({ adapter: a }).get();
    expect(back.learn.lessons.notes?.learned).toBe(true);
    expect(back.learn.lessons.notes?.attempts).toEqual([{ ok: true, time: 7 }]);
    expect(easy(back)?.data.b[R1C3]).toBe(9);
  });
});

describe('R1 fix pass 4, principle 3: a recovery never writes over a copy with a save that holds less', () => {
  it('the spare stays as it is when the recovered save doesn’t hold it (a 61st answer would push its oldest out)', () => {
    const a = sixty();
    const s = new SaveStore({ adapter: a });
    // only gsnext.save takes the 61st answer: the old app's copy refuses it, and the spare's write never lands
    // (the tab closes between the two writes)
    const spare = a.data.get(NEXT_KEYS.lastGood) ?? '';
    const allowMirror = refuse(a, LIVE_KEYS.store);
    s.update(updateLesson('scan', (L) => ({ ...L, attempts: [...L.attempts, { ok: false, time: 5000 }] })));
    expect(s.flush()).toBe(false);
    s.dispose(false);
    allowMirror();
    a.data.set(NEXT_KEYS.lastGood, spare);
    // gsnext.save damaged so it can't be read whole: recovery takes the spare and what the damaged save still holds
    const raw = JSON.parse(a.data.get(NEXT_KEYS.save) ?? '{}') as { learn: { lessons: Record<string, unknown> } };
    raw.learn.lessons.notes = null;
    a.data.set(NEXT_KEYS.save, JSON.stringify(raw));
    const back = new SaveStore({ adapter: a });
    expect(back.status.recovered).toBe(true);
    expect(answers(back.get())).toHaveLength(60);
    expect(answers(back.get()).at(-1)).toEqual({ ok: false, time: 5000 });
    // the recovered save lost the oldest answer to the limit: the spare, which still has it, is left as main leaves it
    expect(a.data.get(NEXT_KEYS.lastGood)).toBe(spare);
    // the next ordinary write puts the latest save there again
    back.setSettings({ haptics: false });
    expect(back.flush()).toBe(true);
    expect(a.data.get(NEXT_KEYS.lastGood)).toBe(a.data.get(NEXT_KEYS.save));
    back.dispose(false);
  });

  it('the old app’s copy stays as it is when the recovered save doesn’t hold it (its move isn’t proven newer)', () => {
    const { a, s } = synced();
    const allow = refuse(a, NEXT_KEYS.lastGood);
    s.update(setPlayGame(0, 0, game(board([R1C3, 9], [R1C7, 8]), 6)));
    expect(s.flush()).toBe(true);
    s.dispose(false);
    allow();
    a.data.delete(NEXT_KEYS.liveSyncRev);
    const mirror = a.data.get(LIVE_KEYS.store);
    a.data.set(NEXT_KEYS.save, '{broken');
    const back = new SaveStore({ adapter: a });
    // not proven newer: the spare's game, as on main (principle 2)
    expect(easy(back.get())?.data.b[R1C7]).toBe(0);
    expect(back.status.saveFailed).toBe(false);
    // main writes the spare's game over it; R1 leaves the 8 there
    expect(a.data.get(LIVE_KEYS.store)).toBe(mirror);
    back.dispose(false);
  });
});
