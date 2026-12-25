// Damaged saves (improve R1B): damage is read as missing, never as a value, and a good copy is never written over by a
// worse one. Each case is one that lost progress another copy, or the open tab, still had.
import { describe, expect, it } from 'vitest';
import { fakeLocks, memoryTabs, settle } from './__tests__/tabs';
import { markPractice, markSoundMet, recordSolve, setPlayGame, updateLesson } from './actions';
import { extraName, readExtra, readTyped, setTyped, startExtra } from './extraPuzzles';
import { LIVE_KEYS, NEXT_KEYS } from './ids';
import { freshSave, readPlayGame, toLegacy } from './model';
import { memoryAdapter, type MemoryAdapter } from './storage';
import { SaveStore, type Recipe } from './store';
import type { PlayGameSave, SaveV1 } from './types';
import { tabWriter } from './writer';
import { puzzleCode } from '../engine';

const NOW = Date.UTC(2026, 11, 20, 15);
const zeros = (): number[] => Array.from({ length: 81 }, () => 0);
const game = (numbers: number, elapsed: number): PlayGameSave => {
  const board = (n: number) => ({
    b: zeros().map((_, i) => (i < n ? (i % 9) + 1 : 0)),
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
  });
  return {
    data: board(numbers),
    undo: [board(numbers - 1)],
    redo: [],
    noteMode: false,
    markMode: null,
    lastMark: 'center',
    elapsed,
    uses: null,
    mode: 'coach',
    paused: false,
    hint: 0,
  };
};
const master = (id: string, time = NOW): Recipe =>
  updateLesson(id, (L) => ({
    ...L,
    stage: 'done',
    mastered: true,
    passed: true,
    seen: true,
    attempts: [{ ok: true, time }],
  }));
const open = (g: PlayGameSave): Recipe => {
  const put = setPlayGame(0, 0, g);
  return (s) => put({ ...s, play: { ...s.play, n: [1, 0, 0, 0], cur: [0, -1, -1, -1] } });
};
const mastered = (s: SaveV1): string[] =>
  Object.entries(s.learn.lessons).flatMap(([id, L]) => (L.mastered ? [id] : []));
const numbers = (s: SaveV1): number | undefined => readPlayGame(s, 0)?.data.b.filter(Boolean).length;

const SENT = extraName(
  puzzleCode('53007000060019500009800006080006000340080300170002000606000028000041900500008007' + '9'),
);
const COACHED = 'apply:xwing:svlgk3';

/** A store on `a`, a minute later at every look at the clock. */
let clock = NOW;
const on = (a: MemoryAdapter): SaveStore => new SaveStore({ adapter: a, now: () => (clock += 60_000) });
const save = (s: SaveStore, ...changes: Recipe[]): void => {
  for (const c of changes) expect(s.update(c)).toBe(true);
  expect(s.flush()).toBe(true);
};
/** Skills, solves, a streak, an open puzzle with undo, one that was sent, one being typed, the coach brought in. */
function played(): MemoryAdapter {
  clock = NOW;
  const a = memoryAdapter();
  const s = on(a);
  s.setSettings({ theme: 'dark', haptics: false });
  save(
    s,
    master('scan'),
    master('notes'),
    recordSolve(0, 200),
    markPractice('play', true, new Date(NOW)),
    markSoundMet,
    open(game(20, 5000)),
    startExtra({ name: SENT, kind: 'sent', mode: 'coach', now: NOW, today: '2026-12-20' }),
    setTyped({ now: { b: '5' + '0'.repeat(80), at: 1, max: 1 }, undo: [{ b: '0'.repeat(81), at: 0, max: 0 }] }),
    (x) => ({
      ...x,
      learn: { ...x.learn, sessions: { ...x.learn.sessions, [COACHED]: { b: '0'.repeat(81), told: true } } },
    }),
  );
  save(s, (x) => ({ ...x, app: { ...x.app, where: 'play' } }));
  s.dispose();
  return a;
}
function expectAll(s: SaveV1): void {
  expect(mastered(s)).toEqual(['scan', 'notes']);
  expect(s.stats.solved[0]).toBe(1);
  expect(s.stats.best[0]).toBe(200);
  expect(s.today.days).toHaveLength(1);
  expect(s.today.streak.days).toHaveLength(1);
  expect(numbers(s)).toBe(20);
  expect(readPlayGame(s, 0)?.undo).toHaveLength(1);
  expect(readExtra(s, SENT)?.kind).toBe('sent');
  expect(readTyped(s)?.undo).toHaveLength(1);
  expect(s.learn.sessions[COACHED]).toMatchObject({ told: true });
  expect(s.app.soundMet).toBe(true);
  expect(s.settings).toMatchObject({ theme: 'dark', haptics: false });
}
/** The text in `key` with the part at `path` changed (undefined: taken out). */
function damage(a: MemoryAdapter, key: string, path: string, value: unknown): void {
  const raw = JSON.parse(a.data.get(key) ?? '') as Record<string, unknown>;
  const keys = path.split('.');
  const last = keys.pop() ?? '';
  let o = raw;
  for (const k of keys) o = o[k] as Record<string, unknown>;
  if (value === undefined) Reflect.deleteProperty(o, last);
  else o[last] = value;
  a.data.set(key, JSON.stringify(raw));
}

it('undamaged, everything is there', () => {
  const s = on(played());
  expectAll(s.get());
  s.dispose();
});

describe('the mark that the switch is done goes missing', () => {
  for (const both of [false, true])
    it(`nothing goes back to the day of the switch (${both ? 'both apps' : 'only the old app'} played before it)`, () => {
      const a = memoryAdapter({ [LIVE_KEYS.store]: JSON.stringify(toLegacy(master('scan')(freshSave(NOW)))) });
      if (both) a.data.set(NEXT_KEYS.save, JSON.stringify({ ...master('notes')(freshSave(NOW)), rev: 3 }));
      const s = on(a);
      s.setSettings({ theme: 'dark' });
      save(s, master('elim'), recordSolve(0, 100));
      const before = s.get();
      s.dispose();
      a.data.delete(NEXT_KEYS.switched);
      const again = on(a);
      expect(again.get()).toEqual(before);
      expect(a.data.get(NEXT_KEYS.switched)).toBe('1');
      again.dispose();
    });
});

describe('one part of gsnext.save missing, or the wrong kind', () => {
  const PARTS = [
    'settings',
    'learn',
    'learn.lessons',
    'learn.lessons.scan',
    'learn.sessions',
    'today',
    'today.days',
    'today.streak',
    'play',
    'play.n',
    'play.cur',
    'play.games',
    'stats',
    'stats.solved',
    'stats.best',
    'app',
  ];
  for (const path of PARTS)
    it(`${path}: it comes back from the copies, and no copy gets worse`, () => {
      for (const value of [undefined, null, 7]) {
        const a = played();
        damage(a, NEXT_KEYS.save, path, value);
        const s = on(a);
        expectAll(s.get());
        save(s, (x) => ({ ...x, app: { ...x.app, where: 'learn' } }));
        s.dispose();
        // each copy on its own still has everything
        a.data.delete(NEXT_KEYS.save);
        const spare = on(a);
        expectAll(spare.get());
        spare.dispose();
      }
    });

  it('one open puzzle, sent or at a level, the wrong kind: that one comes back', () => {
    const a = played();
    damage(a, NEXT_KEYS.save, 'learn.sessions.play:x:' + SENT, null);
    damage(a, NEXT_KEYS.save, 'play.games.play:0:0', null);
    const s = on(a);
    expectAll(s.get());
    s.dispose();
  });

  it('what is whole stays as it is: the newer save is not put back to the copy', () => {
    const a = played();
    const s = on(a);
    save(s, master('elim'), open(game(30, 9000)));
    s.dispose();
    damage(a, NEXT_KEYS.save, 'stats', null);
    const again = on(a);
    expect(mastered(again.get())).toEqual(['scan', 'notes', 'elim']);
    expect(numbers(again.get())).toBe(30);
    expect(again.get().stats.solved[0]).toBe(1);
    again.dispose();
  });

  it('a puzzle that ended is not brought back', () => {
    const a = played();
    const s = on(a);
    save(s, setTyped(null), setPlayGame(0, 0, null));
    s.dispose();
    damage(a, NEXT_KEYS.save, 'stats', null);
    const again = on(a);
    expect(readTyped(again.get())).toBeNull();
    expect(again.get().play.games).toEqual({});
    again.dispose();
  });
});

describe('gsnext.save cut short', () => {
  const cut = (a: MemoryAdapter): void => {
    a.data.set(NEXT_KEYS.save, (a.data.get(NEXT_KEYS.save) ?? '').slice(0, 200));
  };

  it('the last thing done comes back from the old app’s copy, which is newer than the spare', () => {
    const a = played();
    const s = on(a);
    save(s, master('elim', clock + 1), open(game(30, 9000)));
    s.dispose();
    cut(a);
    const again = on(a);
    expect(mastered(again.get())).toEqual(['scan', 'notes', 'elim']);
    expect(numbers(again.get())).toBe(30);
    expect(again.get().stats.solved[0]).toBe(1);
    again.dispose();
  });

  it('a spare from long before (no room for a newer one) costs only what the old app’s copy can’t hold', () => {
    const a = played();
    const old = a.data.get(NEXT_KEYS.lastGood) ?? '';
    const s = on(a);
    save(s, master('elim'), open(game(30, 9000)));
    save(s, master('xwing'), open(game(40, 300_000)));
    s.dispose();
    a.data.set(NEXT_KEYS.lastGood, old);
    cut(a);
    const again = on(a);
    expect(mastered(again.get())).toEqual(['scan', 'notes', 'elim', 'xwing']);
    expect(numbers(again.get())).toBe(40);
    again.dispose();
  });

  it('the old app’s copy is the one behind: the spare’s puzzle and settings stay', () => {
    const a = played();
    const live = a.data.get(LIVE_KEYS.store) ?? '',
      sync = a.data.get(NEXT_KEYS.liveSync) ?? '';
    const s = on(a);
    s.setSettings({ theme: 'light' });
    save(s, open(game(30, 9000)));
    save(s, (x) => ({ ...x, app: { ...x.app, where: 'learn' } }));
    s.dispose();
    a.data.set(LIVE_KEYS.store, live);
    a.data.set(NEXT_KEYS.liveSync, sync);
    cut(a);
    const again = on(a);
    expect(numbers(again.get())).toBe(30);
    expect(again.get().settings.theme).toBe('light');
    again.dispose();
  });
});

describe('the old app’s copy damaged, gsnext.save fine', () => {
  for (const [what, hurt] of [
    ['empty', (a: MemoryAdapter) => a.data.set(LIVE_KEYS.store, '{}')],
    ['a number', (a: MemoryAdapter) => a.data.set(LIVE_KEYS.store, '7')],
    ...['v', 'theme', 'prefs', 'play', 'play.n', 'play.cur', 'sessions', 'lessons'].map(
      (p) =>
        [
          'without ' + p,
          (a: MemoryAdapter) => {
            damage(a, LIVE_KEYS.store, p, undefined);
          },
        ] as const,
    ),
  ] as const)
    it(`${what}: the settings and the open puzzle stay`, () => {
      const a = played();
      hurt(a);
      const s = on(a);
      expectAll(s.get());
      s.dispose();
      expect(JSON.parse(a.data.get(LIVE_KEYS.store) ?? '')).toMatchObject({ v: 7, theme: 'dark' });
    });
});

describe('storage full, then this tab stops saving', () => {
  /** refuses the save and its copies while `full` */
  const filling = (a: MemoryAdapter) => {
    const room = { full: false };
    const set = a.set.bind(a);
    a.set = (k, v) => (room.full && (k.startsWith(NEXT_KEYS.save) || k === LIVE_KEYS.store) ? false : set(k, v));
    return room;
  };

  it('another tab opens, and this one is used again: what it couldn’t write is still here, and goes in', async () => {
    const tabs = memoryTabs();
    const locks = fakeLocks();
    const tab = () => {
      const adapter = tabs.tab();
      const room = filling(adapter);
      return { room, s: new SaveStore({ adapter, writer: tabWriter(adapter, { locks, liveTabKeys: true }) }) };
    };
    const a = tab();
    await settle();
    save(a.s, master('scan'));
    a.room.full = true;
    a.s.update(master('notes'));
    expect(a.s.flush()).toBe(false);
    const b = tab();
    await settle(400);
    expect(a.s.getStatus().writer).toBe('elsewhere');
    a.s.takeOver();
    await settle(400);
    expect(mastered(a.s.get())).toEqual(['scan', 'notes']);
    expect(a.s.getStatus().saveFailed).toBe(true);
    a.room.full = false;
    expect(a.s.flush()).toBe(true);
    b.s.takeOver();
    await settle(400);
    expect(mastered(b.s.get())).toEqual(['scan', 'notes']);
    a.s.dispose(false);
    b.s.dispose(false);
  });

  it('the page is left and comes back: the same', () => {
    const a = memoryAdapter();
    const room = filling(a);
    const s = on(a);
    save(s, master('scan'));
    room.full = true;
    s.update(master('notes'));
    s.pause();
    room.full = false;
    s.takeOver();
    expect(mastered(s.get())).toEqual(['scan', 'notes']);
    expect(s.flush()).toBe(true);
    s.dispose();
  });

  it('the other tab saved meanwhile: its save stays, as before', async () => {
    const tabs = memoryTabs();
    const one = tabs.tab();
    const room = filling(one);
    const a = new SaveStore({ adapter: one });
    await settle();
    save(a, open(game(20, 5000)));
    room.full = true;
    a.update(open(game(25, 6000)));
    a.flush();
    const b = new SaveStore({ adapter: tabs.tab() });
    await settle(400);
    save(b, open(game(40, 9000)));
    room.full = false;
    a.takeOver();
    await settle(400);
    expect(numbers(a.get())).toBe(40);
    a.dispose(false);
    b.dispose(false);
  });
});
