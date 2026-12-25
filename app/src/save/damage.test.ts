// Damaged saves (improve R1B): what comes back when a part of the save, or the mark of the switch, goes missing, or
// storage is full. Only from a copy written from that very save: one that's older may have what the player has since
// erased, so everything else is as it was (the last describes).
import { describe, expect, it } from 'vitest';
import { fakeLocks, memoryTabs, settle } from './__tests__/tabs';
import { markPractice, markSoundMet, markWelcomed, recordSolve, setPlayGame, updateLesson } from './actions';
import { makeBackupCode } from './backup';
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
    markWelcomed,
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

/** Writes to `key` are refused until the function it returns is called. */
function refuse(a: MemoryAdapter, key: string): () => void {
  const set = a.set.bind(a);
  a.set = (k, v) => (k === key ? false : set(k, v));
  return () => {
    a.set = set;
  };
}
/** Restores a code with one practice day and one puzzle solved, nothing else. */
async function restoreDay(s: SaveStore): Promise<void> {
  const day = markPractice('spot', true, new Date(NOW - 5 * 86_400_000));
  const r = await s.checkRestore(await makeBackupCode(recordSolve(0, 99)(day(freshSave(NOW)))));
  if (!r.ok) throw new Error(r.message);
  expect(s.applyRestore(r).ok).toBe(true);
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
  ];
  for (const path of PARTS)
    it(`${path}: it comes back from the old app’s copy, and stays`, () => {
      for (const value of [undefined, null, 7]) {
        const a = played();
        const before = a.data.get(NEXT_KEYS.save);
        const spare = a.data.get(NEXT_KEYS.lastGood);
        damage(a, NEXT_KEYS.save, path, value);
        const s = on(a);
        expectAll(s.get());
        // the very save it was, and the spare untouched
        expect(JSON.parse(a.data.get(NEXT_KEYS.save) ?? '')).toEqual(JSON.parse(before ?? ''));
        expect(a.data.get(NEXT_KEYS.lastGood)).toBe(spare);
        save(s, (x) => ({ ...x, app: { ...x.app, where: 'learn' } }));
        s.dispose();
        const again = on(a);
        expectAll(again.get());
        again.dispose();
      }
    });

  it('no room to write it whole again: it shows, and the spare doesn’t give way', () => {
    const a = played();
    const spare = a.data.get(NEXT_KEYS.lastGood);
    damage(a, NEXT_KEYS.save, 'learn', null);
    refuse(a, NEXT_KEYS.save);
    const s = on(a);
    expectAll(s.get());
    s.dispose();
    expect(a.data.get(NEXT_KEYS.lastGood)).toBe(spare);
  });

  for (const [what, behind] of [
    ['a write to it was refused', (a: MemoryAdapter) => refuse(a, LIVE_KEYS.store)],
    ['the record of it was refused', (a: MemoryAdapter) => refuse(a, NEXT_KEYS.liveRev)],
  ] as const)
    it(`the old app’s copy may be older (${what}): nothing is taken from it`, () => {
      const a = played();
      const s = on(a);
      const again = behind(a);
      s.update(setTyped(null));
      s.flush();
      s.dispose();
      again();
      damage(a, NEXT_KEYS.save, 'learn.sessions', undefined);
      const t = on(a);
      expect(readTyped(t.get())).toBeNull();
      t.dispose();
    });
});

describe('what the player erased, restored over or cleared stays gone, whatever is damaged after', () => {
  const REMOVALS: Record<string, (s: SaveStore) => unknown> = {
    'Start over': (s) => s.startOver(),
    'a restore': (s) => restoreDay(s),
    'a typed puzzle cleared': (s) => {
      save(s, setTyped(null));
    },
  };
  const DAMAGE: [string, string | null, string][] = [
    ...['settings', 'learn', 'learn.lessons', 'learn.sessions', 'today', 'play', 'play.games', 'stats', 'app'].map(
      (p): [string, string, string] => [p + ' missing', NEXT_KEYS.save, p],
    ),
    ...['theme', 'play', 'sessions', 'lessons'].map((p): [string, string, string] => [
      p + ' missing from the old app’s copy',
      LIVE_KEYS.store,
      p,
    ]),
    ['the mark of the switch missing', null, NEXT_KEYS.switched],
    ['the record of the old app’s copy missing', null, NEXT_KEYS.liveRev],
  ];
  for (const [what, remove] of Object.entries(REMOVALS))
    it(what, async () => {
      for (const [damaged, key, at] of DAMAGE) {
        const a = played();
        const s = on(a);
        await remove(s);
        s.dispose();
        if (key) damage(a, key, at, undefined);
        else a.data.delete(at);
        for (let k = 0; k < 2; k++) {
          const t = on(a);
          expect(readTyped(t.get()), damaged).toBeNull();
          if (what !== 'a typed puzzle cleared') {
            expect(mastered(t.get()), damaged).toEqual([]);
            expect(numbers(t.get()), damaged).toBeUndefined();
            expect(readExtra(t.get(), SENT), damaged).toBeNull();
            expect(t.get().stats.best[0], damaged).not.toBe(200);
          }
          save(t, (x) => ({ ...x, app: { ...x.app, where: k ? 'home' : 'learn' } }));
          t.dispose();
        }
      }
    });
});

// the review's five cases (IMPROVE-R1B-REVIEW-REPORT.md), each as it was before this round
describe('never less than before', () => {
  it('1. the old app played on, and its copy lacks its theme: its newer board stays', () => {
    const a = memoryAdapter();
    const s = on(a);
    save(s, open(game(1, 1000)));
    const live = toLegacy(open(game(3, 9000))(s.get())) as unknown as Record<string, unknown>;
    s.dispose();
    delete live.theme;
    a.data.set(LIVE_KEYS.store, JSON.stringify(live));
    const again = on(a);
    expect(numbers(again.get())).toBe(3);
    again.dispose();
    expect(numbers(on(a).get())).toBe(3);
  });

  it('2. storage full, and the old app saved newer moves meanwhile: they stay', () => {
    const a = memoryAdapter();
    const s = on(a);
    save(s, open(game(1, 1000)));
    const again = refuse(a, NEXT_KEYS.save);
    s.update(open(game(2, 2000)));
    s.pause();
    a.data.set(LIVE_KEYS.store, JSON.stringify(toLegacy(open(game(4, 4000))(s.get()))));
    s.takeOver();
    expect(numbers(s.get())).toBe(4);
    again();
    s.flush();
    s.dispose();
    expect(numbers(on(a).get())).toBe(4);
  });

  it('3. a restore, then the skills go missing: the ones from before it don’t come back', async () => {
    const a = memoryAdapter();
    const s = on(a);
    save(s, master('scan'));
    await restoreDay(s);
    s.dispose();
    damage(a, NEXT_KEYS.save, 'learn', undefined);
    const again = on(a);
    expect(mastered(again.get())).toEqual([]);
    expect(again.get().today.streak.days).toHaveLength(1);
    again.dispose();
    expect(a.data.get(LIVE_KEYS.store)).not.toContain('"mastered":true');
  });

  it('4. a restore the old app’s copy never got, then the save is cut short: the restore stays', async () => {
    const a = memoryAdapter();
    const s = on(a);
    save(s, master('scan'), open(game(1, 1000)));
    s.dispose();
    const preview = new SaveStore({ adapter: a, ownLiveKeys: false, now: () => (clock += 60_000) });
    await restoreDay(preview);
    preview.setSettings({ theme: 'dark' });
    preview.dispose();
    a.data.set(NEXT_KEYS.save, (a.data.get(NEXT_KEYS.save) ?? '').slice(0, 200));
    const again = on(a);
    expect(mastered(again.get())).toEqual([]);
    expect(numbers(again.get())).toBeUndefined();
    again.dispose();
  });

  it('5. the stats go missing while storage refuses the save: the spare still has them', () => {
    const a = memoryAdapter();
    const s = on(a);
    save(s, recordSolve(0, 42));
    save(s, master('scan'));
    s.dispose();
    damage(a, NEXT_KEYS.save, 'stats', undefined);
    const again = refuse(a, NEXT_KEYS.save);
    on(a).dispose();
    again();
    a.data.set(NEXT_KEYS.save, (a.data.get(NEXT_KEYS.save) ?? '').slice(0, 200));
    const t = on(a);
    expect(t.get().stats.solved[0]).toBe(1);
    expect(t.get().stats.best[0]).toBe(42);
    t.dispose();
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
