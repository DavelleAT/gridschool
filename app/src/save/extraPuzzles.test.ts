// Puzzles typed in, sent and of the day, in the save: they survive reloads, backups and merges, a broken one never costs
// anything else, ten long ones fit, and the old app keeps them as they are.
import { describe, expect, it } from 'vitest';
import {
  S,
  bit,
  dayPuzzle,
  playEnter,
  playHistory,
  playPuzzle,
  puzzleCode,
  readExtraGiven,
  savePlay,
  skillPuzzle,
  spotRand,
  startExtraPlay,
  startPlay,
  startSkillPlay,
  type PlayGame,
} from '../engine';
import { extrasOpen, restoreOpens } from '../screens/settings/restoreCheck';
import { loadOldApp } from './__tests__/oldApp';
import { setPlayGame } from './actions';
import { backupPayload, makeBackupCode, readBackupCode, restoredSave, summaryOf } from './backup';
import {
  MOST_OPEN,
  MOST_RESTORED,
  extraName,
  extraPlaying,
  extraToEnd,
  extrasSolved,
  openExtras,
  readExtra,
  readExtraName,
  readTyped,
  recordExtraSolve,
  setExtraGame,
  setExtraPlaying,
  setTyped,
  startExtra,
  type NewExtra,
  type TypedPuzzle,
} from './extraPuzzles';
import { mergeSaves } from './merge';
import { freshSave, parseSave, toLegacy } from './model';
import { startSkillPuzzle, setSkillGame } from './skillPuzzle';
import { memoryAdapter } from './storage';
import { SaveStore } from './store';
import type { PlayGameSave, SaveV1 } from './types';

const DAY = '2026-12-25';
const auto = { auto: true, marks: false };
const start = (name: string, more: Partial<NewExtra> = {}) =>
  startExtra({ name, kind: 'own', mode: 'coach', now: 1, today: DAY, ...more });
const givenOf = async (n: number, L = 3) => (await playPuzzle(L, n)).given.join('');
/** `moves` numbers in, some wrong, and a step undone: as long as a game's undo gets. */
const games = new Map<string, PlayGame>();
function play(name: string, moves: number, seed = 1): PlayGame {
  const key = [name, moves, seed].join();
  const known = games.get(key);
  if (known) return structuredClone(known);
  const puzzle = readExtraGiven(readExtraName(name)?.given ?? '');
  if (!puzzle) throw new Error('not a puzzle');
  const rand = spotRand(seed);
  let g = startExtraPlay(name, puzzle, 'coach', auto);
  for (let k = 0; k < moves; k++) {
    const empty = g.data.b.flatMap((n, i) => (n ? [] : [i]));
    const i = empty[rand(empty.length)] ?? -1;
    const n = k % 5 === 4 ? ((g.solution[i] ?? 0) % 9) + 1 : (g.solution[i] ?? 0);
    g = playEnter({ ...g, selected: i, paused: false }, n, auto, 1000 + k);
    if (k % 5 === 4) g = playEnter({ ...g, selected: i }, g.solution[i] ?? 0, auto, 1000 + k);
  }
  games.set(key, structuredClone(g));
  return g;
}
async function played(moves = 3, n = 0) {
  const name = extraName(puzzleCode(await givenOf(n)));
  const g = playHistory(play(name, moves + 1, n + 1), 'undo');
  return { name, g, s: setExtraGame(name, savePlay(g), 5)(start(name)(freshSave())) };
}
const solve = (s: SaveV1, name: string): SaveV1 => {
  const g = play(name, 81);
  expect(g.data.finished).toBeTruthy();
  return recordExtraSolve(setExtraGame(name, savePlay(g), 9)(s));
};
const text = (s: SaveV1) => JSON.stringify(s);
const reload = (s: SaveV1): SaveV1 => {
  const p = parseSave(text(s));
  if (p.kind !== 'ok') throw new Error('did not read back');
  return p.save;
};
const withRecord = (name: string, record: unknown, s = freshSave()): SaveV1 => ({
  ...s,
  learn: { ...s.learn, sessions: { ...s.learn.sessions, ['play:x:' + name]: record } },
});
/** A code made on one device, restored on another, with every check Restore makes. */
async function restored(s: SaveV1 | Record<string, unknown>): Promise<SaveV1> {
  const code =
    'meta' in s ? await makeBackupCode(s as SaveV1) : 'GS0.' + Buffer.from(JSON.stringify(s)).toString('base64url');
  const r = await restoreOpens(restoredSave(freshSave(), await readBackupCode(code)));
  if (typeof r === 'boolean') throw new Error('refused');
  return r;
}

describe('kept in the save', () => {
  it('comes back exactly after closing the app, undo and redo steps too', async () => {
    for (const moves of [0, 3, 30, 60]) {
      const { s, g, name } = await played(moves);
      const back = readExtra(reload(s), name);
      expect(back?.game).toEqual(JSON.parse(JSON.stringify(savePlay(g))));
      expect(back?.game?.undo.length).toBe(Math.min(g.undo.length, 40));
      expect(back).toMatchObject({ kind: 'own', day: null, at: 5, given: g.given.join('') });
      expect(extraPlaying(reload(s))).toBe(name);
      expect(reload(s).play).toEqual({ ...freshSave().play, mode: 'coach' });
      expect(reload(s).schema).toBe(1);
    }
  });
  it('playing on after a reload undoes the same steps', async () => {
    const { s, g, name } = await played(20);
    const puzzle = readExtraGiven(g.given.join(''));
    const saved = readExtra(reload(s), name)?.game;
    if (!puzzle || !saved) throw new Error('lost');
    let a = g,
      b = startExtraPlay(name, puzzle, 'coach', auto, saved as never);
    while (a.undo.length) {
      a = playHistory({ ...a, paused: false }, 'undo');
      b = playHistory({ ...b, paused: false }, 'undo');
      expect(b.data.b).toEqual(a.data.b);
      expect(b.data.notes).toEqual(a.data.notes);
    }
  });
  it('two can be open, the one played last first; a level’s puzzle played since takes its place', async () => {
    const a = await played(3, 0),
      b = extraName(puzzleCode(await givenOf(1)));
    const s = start(b, { kind: 'sent', now: 20 })(a.s);
    expect(openExtras(s).map((p) => [p.name, p.kind])).toEqual([
      [b, 'sent'],
      [a.name, 'own'],
    ]);
    expect(extraPlaying(setExtraPlaying(null)(s))).toBeNull();
    expect(openExtras(setExtraPlaying(null)(s))).toHaveLength(2);
  });
  it('the same numbers again are the same puzzle, where it was', async () => {
    const { s, name } = await played(5);
    const again = start(name, { kind: 'sent', now: 50, mode: 'free' })(s);
    expect(readExtra(again, name)).toEqual(readExtra(s, name));
    expect(again.play.mode).toBe('coach');
  });
  it('a game never lands on a puzzle that has ended', async () => {
    const { g } = await played(3);
    const none = freshSave();
    expect(setExtraGame(g.extra ?? '', savePlay(g), 1)(none)).toBe(none);
  });
  it('a finished one goes when the next starts, in one write; today’s stays, so Today knows', async () => {
    const own = await played(3, 0);
    const day = extraName(puzzleCode(await givenOf(1)), DAY),
      old = extraName(puzzleCode(await givenOf(2)), '2026-12-24'),
      next = extraName(puzzleCode(await givenOf(3)));
    let s = solve(own.s, own.name);
    s = solve(start(day)(s), day);
    s = solve(start(old)(s), old);
    const adapter = memoryAdapter();
    const store = new SaveStore({ adapter, ownLiveKeys: false, now: () => 1 });
    store.update(() => s);
    store.flush();
    store.update(start(next));
    store.flush();
    const { sessions } = reload(JSON.parse(adapter.get('gsnext.save') ?? '') as SaveV1).learn;
    expect(Object.keys(sessions).sort()).toEqual(['play:extra', 'play:x:' + day, 'play:x:' + next].sort());
    // the write before it still had yesterday's: no write is without both the finished one and the next
    expect(adapter.get('gsnext.save.last-good')).toContain(old);
    expect(extrasSolved(store.get())).toBe(3);
  });
});

describe('the day’s', () => {
  it('is another puzzle than the same numbers typed in or sent', async () => {
    const code = puzzleCode(await givenOf(0));
    const day = extraName(code, DAY);
    let s = solve(start(extraName(code), { kind: 'sent' })(freshSave()), extraName(code));
    // solving the sent one marks nothing
    expect(readExtra(s, day)).toBeNull();
    s = setExtraGame(day, savePlay(play(day, 4)), 7)(start(day)(s));
    expect(readExtra(s, day)).toMatchObject({ kind: 'day', day: DAY });
    // and typing them in again leaves the day's where it was
    const again = start(extraName(code))(s);
    expect(readExtra(again, day)).toEqual(readExtra(s, day));
    expect(readExtra(again, extraName(code))?.game).toBeNull();
  });
});

describe('ten at most', () => {
  const many = async (count: number) => {
    let s = freshSave();
    for (let n = 0; n < count; n++) s = start(extraName(puzzleCode(await givenOf(n))), { now: 100 + n })(s);
    return s;
  };
  it('the eleventh names the one played longest ago, and only a yes ends it', async () => {
    const s = await many(MOST_OPEN);
    const first = extraName(puzzleCode(await givenOf(0))),
      eleventh = extraName(puzzleCode(await givenOf(30)));
    expect(extraToEnd(await many(MOST_OPEN - 1), eleventh)).toBeNull();
    expect(extraToEnd(s, first)).toBeNull();
    expect(extraToEnd(s, eleventh)?.name).toBe(first);
    const asked = extraToEnd(s, eleventh);
    const next = start(eleventh, { end: asked, now: 500 })(s);
    expect(openExtras(next)).toHaveLength(MOST_OPEN);
    expect(readExtra(next, first)).toBeNull();
    // nothing goes without being named
    expect(start(eleventh)(s)).toBe(s);
    // nor once it has been played since, or when it's no longer the oldest
    const again = setExtraGame(first, savePlay(play(first, 0)), 99)(s);
    expect(extraToEnd(again, eleventh)?.name).toBe(first);
    expect(start(eleventh, { end: asked })(again)).toBe(again);
    const played = setExtraGame(first, savePlay(play(first, 0)), 900)(s);
    expect(start(eleventh, { end: asked })(played)).toBe(played);
    // and with room again, nothing ends
    const nine = await many(MOST_OPEN - 1);
    expect(openExtras(start(eleventh, { end: asked })(nine))).toHaveLength(MOST_OPEN);
  });
  it('fits: ten Expert puzzles, four levels’ and a skill’s, all with 40 steps, stored three times', async () => {
    let s = freshSave();
    for (let n = 0; n < MOST_OPEN; n++) {
      const name = extraName(puzzleCode(await givenOf(n)));
      const game = savePlay(play(name, 46, n + 1));
      expect(game.undo).toHaveLength(40);
      s = setExtraGame(name, game, 100 + n)(start(name, { now: 100 + n })(s));
    }
    const extras = text(s).length;
    const long = (g: PlayGame): PlayGameSave => {
      let x = g;
      for (let k = 0; k < 46; k++) {
        const i = x.data.b.indexOf(0);
        x = playEnter({ ...x, selected: i, paused: false }, x.solution[i] ?? 0, auto, 1);
      }
      return savePlay(x);
    };
    for (const L of [0, 1, 2, 3]) {
      s = setPlayGame(L, 5, long(await startPlay(L, 5, 'coach', auto)))(s);
      s.play.cur[L] = 5;
    }
    const board = await skillPuzzle(S.XWING, 0);
    s = startSkillPuzzle('xwing', board.join(''), 'coach')(s);
    s = setSkillGame('xwing', board.join(''), long(startSkillPlay(S.XWING, board, 'coach', auto)))(s);
    // a store that holds what a phone does, 5 MB counted as characters
    const LIMIT = 5 * 1024 * 1024;
    const held = new Map<string, string>();
    const plain = memoryAdapter();
    const adapter = {
      ...plain,
      get: (k: string) => held.get(k) ?? null,
      set: (k: string, v: string) => {
        const size = [...held].reduce(
          (n, [key, x]) => n + (key === k ? 0 : key.length + x.length),
          k.length + v.length,
        );
        if (size > LIMIT) return false;
        held.set(k, v);
        return true;
      },
      remove: (k: string) => {
        held.delete(k);
      },
    };
    const store = new SaveStore({ adapter: adapter, ownLiveKeys: true, now: () => 1 });
    expect(store.update(() => s)).toBe(true);
    expect(store.flush()).toBe(true);
    store.update((x) => ({ ...x, updatedAt: 2 }));
    expect(store.flush()).toBe(true);
    const total = [...held.values()].reduce((n, x) => n + x.length, 0);
    // ten are 185,000 characters, less than one level's puzzle; all three copies of everything are 3.96 of 5.24 million
    expect(extras).toBeLessThan(250_000);
    expect(held.get('gsnext.save.last-good')?.length).toBeGreaterThan(extras);
    expect(held.get('stillgrid-training')?.length).toBeGreaterThan(extras);
    expect(total).toBeLessThan(LIMIT * 0.8);
  });
});

it('a phone with no room left: it says so, and what was saved before stays', async () => {
  const { s } = await played(3);
  const plain = memoryAdapter();
  let full = false;
  const store = new SaveStore({
    adapter: { ...plain, set: (k, v) => !full && plain.set(k, v) },
    ownLiveKeys: false,
    now: () => 1,
  });
  store.update(() => s);
  expect(store.flush()).toBe(true);
  const before = plain.get('gsnext.save');
  full = true;
  store.update(start(extraName(puzzleCode(await givenOf(1)))));
  expect(store.flush()).toBe(false);
  expect(store.getStatus().saveFailed).toBe(true);
  expect(plain.get('gsnext.save')).toBe(before);
});

describe('a record that can’t be read', () => {
  const bad: [string, (r: Record<string, unknown>) => unknown][] = [
    ['a board that isn’t one', (r) => ({ ...r, game: { data: { b: 'x' } } })],
    ['a board without its first numbers', (r) => ({ ...r, game: { data: { b: Array(81).fill(9) } } })],
    ['a list', () => [1, 2]],
    ['text', () => 'broken'],
    ['nothing', () => null],
  ];
  it.each(bad)('%s: not shown, not counted, not deleted; the others are fine', async (_, breakIt) => {
    const { s, name } = await played();
    const other = extraName(puzzleCode(await givenOf(1)));
    const record = breakIt(s.learn.sessions['play:x:' + name] as Record<string, unknown>);
    const b = start(other)(reload(withRecord(name, record, s)));
    expect(openExtras(b).map((p) => p.name)).toEqual([other]);
    expect(b.learn.sessions['play:x:' + name]).toEqual(record);
    expect(summaryOf(b).open).toBe(1);
  });
  it.each(bad)('%s, in a backup code: everything else is restored', async (_, breakIt) => {
    const { s, name } = await played();
    const other = extraName(puzzleCode(await givenOf(1)));
    const full = start(other)(s);
    full.stats.solved = [4, 0, 0, 0];
    const payload = backupPayload(full) as { learnSessions: Record<string, unknown> };
    payload.learnSessions['play:x:' + name] = breakIt(
      payload.learnSessions['play:x:' + name] as Record<string, unknown>,
    );
    const r = await restored(payload);
    expect(openExtras(r).map((p) => p.name)).toEqual([other]);
    expect(r.stats.solved[0]).toBe(4);
  });
  it('a name that isn’t a puzzle’s', () => {
    for (const name of ['', 'x', 'A'.repeat(47), '2026-12-25.', '__proto__', '2026-12-25.' + 'A'.repeat(46)]) {
      expect(readExtraName(name), name).toBeNull();
      expect(openExtras(withRecord(name, { kind: 'own', at: 1, game: null }))).toEqual([]);
      const s = freshSave();
      expect(start(name)(s)).toBe(s);
    }
  });
  it('damaged undo steps cost only the undo: the board and notes stay', async () => {
    const { s, name, g } = await played(10);
    const record = s.learn.sessions['play:x:' + name] as { game: { steps: { undo: unknown[]; redo: unknown[] } } };
    const breaks: unknown[] = [
      'x',
      [null],
      [{ b: { a: [99, 1] } }],
      [{ b: { a: [0] } }],
      [{ b: { a: [0, 'x'] } }],
      [{ b: { v: null } }],
      [{ b: { x: 1 } }],
      [{ b: 7 }],
      [{ b: { a: g.given.flatMap((n, i) => (n ? [i, 0] : [])) } }],
      Array(5000).fill({}),
      [...record.game.steps.undo.slice(0, 3), 5],
    ];
    for (const undo of breaks) {
      const hurt = { ...record, game: { ...record.game, steps: { ...record.game.steps, undo } } };
      const back = readExtra(reload(withRecord(name, hurt, s)), name);
      expect(back?.game?.undo, JSON.stringify(undo).slice(0, 60)).toEqual([]);
      expect(back?.game?.redo).toHaveLength(1);
      expect(back?.game?.data).toEqual(readExtra(s, name)?.game?.data);
    }
  });
});

describe('backup and restore', () => {
  it('every open one comes over with its kind and board; the undo steps stay behind', async () => {
    const a = await played(5, 0);
    const day = extraName(puzzleCode((await dayPuzzle(DAY)).join('')), DAY),
      sent = extraName(puzzleCode(await givenOf(2)));
    const s = solve(start(sent, { kind: 'sent', now: 30 })(start(day, { now: 20 })(a.s)), sent);
    const r = await restored(start(day)(s));
    expect(openExtras(r).map((p) => [p.name, p.kind])).toEqual([
      [day, 'day'],
      [a.name, 'own'],
    ]);
    expect(readExtra(r, a.name)?.game).toMatchObject({ undo: [], redo: [], data: { b: a.g.data.b } });
    expect(extraPlaying(r)).toBe(day);
    expect(summaryOf(r)).toMatchObject({ open: 2, solved: 1, empty: false });
  });
  it('one with no answer, or more than one, is left out', async () => {
    const { s, name } = await played();
    const empty = extraName(puzzleCode('1' + '0'.repeat(80)));
    const r = await restored(start(empty, { kind: 'sent' })(s));
    expect(openExtras(r).map((p) => p.name)).toEqual([name]);
    expect(await extrasOpen(s)).toBe(s);
  });
  it('a day’s that isn’t that date’s puzzle is left out, and so is a date that isn’t one; the rest comes back', async () => {
    const { s, name } = await played();
    const right = extraName(puzzleCode((await dayPuzzle(DAY)).join('')), DAY);
    let full = start(right, { now: 50 })(s);
    for (let d = 10; d < 15; d++) {
      const other = await dayPuzzle(`2026-12-${String(d)}`);
      full = start(extraName(puzzleCode(other.join('')), DAY), { now: 60 + d })(full);
    }
    const never = '2026-02-31';
    full = start(extraName(puzzleCode((await dayPuzzle(never)).join('')), never), { now: 90 })(full);
    expect(openExtras(full)).toHaveLength(8);
    expect(openExtras(await restored(full)).map((p) => p.name)).toEqual([right, name]);
  });
  it('a damaged mark that rules out a right number is dropped, and the rest of the game comes back', async () => {
    const { s, name, g } = await played(5);
    const i = g.data.b.indexOf(0);
    const right = bit(g.solution[i] ?? 0),
      wrong = bit(((g.solution[i] ?? 0) % 9) + 1);
    const hurt = structuredClone(savePlay(g));
    hurt.data.removed[i] = right | wrong;
    hurt.data.proven[i] = right;
    const r = readExtra(await restored(setExtraGame(name, hurt, 5)(s)), name);
    expect(r?.game?.data.removed[i]).toBe(wrong);
    expect(r?.game?.data.proven[i]).toBe(0);
    expect(r).toMatchObject({ at: 5, game: { data: { b: g.data.b, notes: g.data.notes } } });
  });
  it('a code with a thousand brings back the ones played last, and doesn’t hang', async () => {
    const sessions: Record<string, unknown> = {};
    const given = await givenOf(0);
    const solution = readExtraGiven(given)?.solution ?? [];
    const holes = given.split('').flatMap((n, i) => (n === '0' ? [i] : []));
    for (let k = 0; k < 1000; k++) {
      // the same puzzle with different numbers filled in
      const more = given
        .split('')
        .map((n, i) => ((k >> holes.indexOf(i)) & 1 && holes.includes(i) ? String(solution[i]) : n));
      sessions['play:x:' + extraName(puzzleCode(more.join('')))] = { kind: 'sent', at: k, game: null };
    }
    const r = await restored({ ...backupPayload(freshSave()), learnSessions: sessions });
    expect(openExtras(r)).toHaveLength(MOST_RESTORED);
    expect(openExtras(r)[0]?.at).toBe(999);
  });
  it('a save that never had one makes the same code as before', () => {
    expect(backupPayload(freshSave()).learnSessions).toEqual({});
  });
});

describe('two saves of one player', () => {
  it('every puzzle of both, each as it was played last, and the higher count', async () => {
    const a = await played(3, 0),
      b = await played(5, 1);
    const later = setExtraGame(a.name, savePlay(play(a.name, 9)), 50)(start(a.name)(b.s));
    for (const recent of ['app', 'live'] as const) {
      const m = mergeSaves(recordExtraSolve(a.s), later, recent, 0);
      expect(openExtras(m).map((p) => p.name)).toEqual([a.name, b.name]);
      expect(readExtra(m, a.name)?.at).toBe(50);
      expect(readExtra(m, a.name)?.game?.undo.length).toBeGreaterThan(5);
      expect(extrasSolved(m)).toBe(1);
    }
  });
  it('one that can’t be read never beats one that can', async () => {
    const { s, name } = await played();
    for (const recent of ['app', 'live'] as const)
      expect(readExtra(mergeSaves(withRecord(name, 'junk'), s, recent, 0), name)).toEqual(readExtra(s, name));
  });
});

describe('the one being typed in', () => {
  const E = '0'.repeat(81);
  const typing = (n: number): { now: TypedPuzzle; undo: TypedPuzzle[] } => {
    const undo: TypedPuzzle[] = [];
    let now: TypedPuzzle = { b: E, at: 0, max: 0 };
    for (let i = 0; i < n; i++) {
      undo.push(now);
      const d = String(i % 4 ? 0 : (i % 9) + 1);
      now = { b: now.b.slice(0, i) + d + now.b.slice(i + 1), at: i === 80 ? -1 : i + 1, max: i + 1 };
    }
    return { now, undo };
  };
  it('waits halfway with its steps back, and goes when it’s played', () => {
    for (const n of [1, 40, 81]) {
      const typed = typing(n);
      const s = reload(setTyped(typed)(freshSave()));
      expect(readTyped(s)).toEqual(typed);
      expect(text(s).length - text(freshSave()).length).toBeLessThan(2000);
      expect(setTyped(null)(s).learn.sessions).toEqual({});
    }
  });
  it('a damaged one: its steps back go first, and then it starts over', () => {
    const typed = typing(30);
    const s = setTyped(typed)(freshSave());
    const hurt = (change: object): SaveV1 => {
      const r = s.learn.sessions['play:draft'] as object;
      return { ...s, learn: { ...s.learn, sessions: { 'play:draft': { ...r, ...change } } } };
    };
    for (const undo of [5, [1], [[1, 2]], [[99, 1, 0, 0]], [[0, 'x', 0, 0]]])
      expect(readTyped(hurt({ undo }))).toEqual({ now: typed.now, undo: [] });
    for (const bad of [{ b: 'x' }, { at: 81 }, { max: -1 }, { at: -1 }]) expect(readTyped(hurt(bad))).toBeNull();
  });
  it('comes over in a code, without its steps back', async () => {
    const typed = typing(30);
    expect(readTyped(await restored(setTyped(typed)(freshSave())))).toEqual({ now: typed.now, undo: [] });
  });
});

describe('the old app (a rollback)', () => {
  it('reads the save, saves over it, and everything is still there', async () => {
    const old = loadOldApp();
    const { s } = await played(12);
    const all = setTyped({ now: { b: '1' + '0'.repeat(80), at: 1, max: 1 }, undo: [] })(recordExtraSolve(s));
    expect(Object.keys(all.learn.sessions)).toHaveLength(3);
    const theirs = old.toStored(old.sanitize(JSON.parse(JSON.stringify(toLegacy(all))))) as {
      sessions: Record<string, unknown>;
      play: unknown;
    };
    expect(theirs.sessions).toEqual(JSON.parse(JSON.stringify(all.learn.sessions)));
    expect(theirs.play).toMatchObject({ cur: [-1, -1, -1, -1], n: [0, 0, 0, 0] });
    await expect(old.readBackupCode(await makeBackupCode(all, { compress: false }))).resolves.toBeTruthy();
  });
});
