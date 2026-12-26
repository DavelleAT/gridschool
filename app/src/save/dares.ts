// Dares: the name that goes with a puzzle you send, your own first solve of each puzzle, and the times friends sent.
// One record among the lesson sessions, 'dare', for the reason skillPuzzle.ts gives: every version of the app keeps a
// session it doesn't know. A puzzle's first solve is the one that counts: a replay knows the answers, and so may a solve
// after a try that was dropped.
import { canSend, cleanName, isFillText, type Solve } from '../engine/dare';
import { isPlain } from './model';
import type { Recipe } from './store';
import type { SaveV1 } from './types';

export const DARE_KEY = 'dare';
/** Your own first solve of a puzzle. */
export interface OwnSolve extends Omit<Solve, 'name'> {
  puzzle: string;
  /** when it was finished: the game's own `finished`, so its Solved knows it's this one and not a replay */
  when: number;
  /** its time has gone back to whoever sent the puzzle without one */
  back?: true;
}
export interface FriendSolve extends Solve {
  puzzle: string;
  /** your time has gone back to them */
  back?: true;
}
export interface DareRecord {
  name: string;
  /** the name has been asked for */
  asked: boolean;
  /** the latest first */
  own: readonly OwnSolve[];
  /** the one being played against first */
  friends: readonly FriendSolve[];
  /** puzzles with a try that was started and dropped before they were ever solved, the latest first */
  dropped: readonly string[];
}
const OWN_MOST = 300;
/** Only the latest keep the order they were solved in: it's most of the record, and only a picture needs it. */
const OWN_WITH_ORDER = 20;
const FRIENDS_MOST = 40;
const DROPPED_MOST = 300;

/** A puzzle in the record: 11 letters for its 81 numbers. Two never share one by chance. */
export function puzzleKey(given: readonly number[] | string): string {
  let a = 0xdeadbeef,
    b = 0x41c6ce57;
  for (const c of typeof given === 'string' ? given : given.join('')) {
    a = Math.imul(a ^ c.charCodeAt(0), 2654435761);
    b = Math.imul(b ^ c.charCodeAt(0), 1597334677);
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36).padStart(11, '0');
}

/** Which solve it is: this puzzle, finished then. The same one always gets the same number, and no two people's do. */
export const solveId = (puzzle: string, finished: number): number =>
  parseInt(puzzleKey(`${puzzle} ${String(finished)}`), 36) % 2 ** 30;

const isKey = (x: unknown): x is string => typeof x === 'string' && /^[0-9a-z]{11}$/.test(x);
const isCount = (x: unknown): x is number => Number.isSafeInteger(x) && (x as number) >= 0;
function solveOf(x: unknown): (Omit<Solve, 'name'> & { puzzle: string }) | null {
  if (!isPlain(x)) return null;
  const { puzzle, id, secs, hints, at } = x;
  if (!isKey(puzzle) || !isCount(id) || !isCount(hints) || typeof secs !== 'number' || !canSend(secs)) return null;
  return { puzzle, id, secs, hints, at: isFillText(at) ? at : null };
}
const backOf = (x: Record<string, unknown>): { back?: true } => (x.back === true ? { back: true } : {});
const list = (x: unknown): unknown[] => (Array.isArray(x) ? x : []);
const NONE: DareRecord = { name: '', asked: false, own: [], friends: [], dropped: [] };
// the records never change, so each is read once
const read = new WeakMap<object, DareRecord>();
export function readDares(s: SaveV1): DareRecord {
  const raw = s.learn.sessions[DARE_KEY];
  if (!isPlain(raw)) return NONE;
  const known = read.get(raw);
  if (known) return known;
  const out: DareRecord = {
    name: typeof raw.name === 'string' ? cleanName(raw.name) : '',
    asked: raw.asked === true,
    own: list(raw.own)
      .slice(0, OWN_MOST)
      .flatMap((x) => {
        const one = solveOf(x);
        if (!one || !isPlain(x)) return [];
        return { ...one, when: isCount(x.when) ? x.when : 0, ...backOf(x) };
      }),
    friends: list(raw.friends)
      .slice(0, FRIENDS_MOST)
      .flatMap((x) => {
        const one = solveOf(x);
        return one && isPlain(x)
          ? { ...one, name: typeof x.name === 'string' ? cleanName(x.name) : '', ...backOf(x) }
          : [];
      }),
    dropped: [...new Set(list(raw.dropped).filter(isKey))].slice(0, DROPPED_MOST),
  };
  read.set(raw, out);
  return out;
}
const put = (s: SaveV1, change: Partial<DareRecord>): SaveV1 => {
  const next = { ...readDares(s), ...change };
  const record = {
    ...next,
    own: next.own.slice(0, OWN_MOST).map((x, k) => (k < OWN_WITH_ORDER || x.at === null ? x : { ...x, at: null })),
    friends: next.friends.slice(0, FRIENDS_MOST),
    dropped: next.dropped.slice(0, DROPPED_MOST),
  };
  return { ...s, learn: { ...s.learn, sessions: { ...s.learn.sessions, [DARE_KEY]: record } } };
};

/** Your first solve of a puzzle; undefined for one you haven't solved, as far back as this is kept. */
export const ownSolve = (s: SaveV1, puzzle: string): OwnSolve | undefined =>
  readDares(s).own.find((x) => x.puzzle === puzzle);
/** The times friends sent for a puzzle, the one being played against first. */
export const friendSolves = (s: SaveV1, puzzle: string): FriendSolve[] =>
  readDares(s).friends.filter((x) => x.puzzle === puzzle);

/** A try at it was started and dropped, with hints or without, and it had never been solved: no solve of it is a first. */
export const wasDropped = (s: SaveV1, puzzle: string): boolean =>
  !ownSolve(s, puzzle) && readDares(s).dropped.includes(puzzle);
/**
 * The unfinished game goes, with its clock and hints. Everything that drops one says so here, and it stays said when the
 * puzzle is gone and its link is opened again.
 */
export const dropTry =
  (puzzle: string): Recipe =>
  (s) =>
    ownSolve(s, puzzle) || wasDropped(s, puzzle) ? s : put(s, { dropped: [puzzle, ...readDares(s).dropped] });

/** The name, once it's been asked for or changed in Settings; '' for none. */
export const setDareName =
  (name: string): Recipe =>
  (s) => {
    const was = readDares(s),
      now = cleanName(name);
    return was.asked && was.name === now ? s : put(s, { name: now, asked: true });
  };
/** A puzzle was solved. Only the first time is kept, and none after a try that was dropped. */
export const keepOwnSolve =
  (solve: OwnSolve): Recipe =>
  (s) =>
    ownSolve(s, solve.puzzle) || wasDropped(s, solve.puzzle) || !canSend(solve.secs)
      ? s
      : put(s, { own: [solve, ...readDares(s).own] });
/** A friend's time arrived, or it's the one being played against now: it comes first. Its name is the one it has now. */
export const keepFriendSolve =
  (solve: FriendSolve): Recipe =>
  (s) => {
    const { friends } = readDares(s);
    const same = (x: FriendSolve) => x.puzzle === solve.puzzle && x.id === solve.id;
    const was = friends.find(same);
    if (was && was === friends[0] && was.name === solve.name) return s;
    return put(s, { friends: [was ? { ...was, name: solve.name } : solve, ...friends.filter((x) => !same(x))] });
  };
/** Your time went back: to the friend with this solve, or with null, to whoever sent the puzzle without a time. */
export const markSentBack =
  (puzzle: string, to: number | null): Recipe =>
  (s) => {
    const { own, friends } = readDares(s);
    const done = <T extends { puzzle: string; id: number; back?: true }>(all: readonly T[], id: number | null): T[] =>
      all.map((x) => (x.puzzle === puzzle && (id === null || x.id === id) ? { ...x, back: true as const } : x));
    return put(s, to === null ? { own: done(own, null) } : { friends: done(friends, to) });
  };

// ---------------------------------------------------------------- starting over, backup codes and merging

/** Only the name: what Start over leaves, as it leaves Settings, and what a backup code carries. */
export function carriedDares(s: SaveV1): Record<string, unknown> {
  const { name, asked } = readDares(s);
  return name || asked ? { [DARE_KEY]: { name, asked } } : {};
}
export function importedDares(raw: Record<string, unknown>): Record<string, unknown> {
  const r = raw[DARE_KEY];
  return isPlain(r) && typeof r.name === 'string'
    ? { [DARE_KEY]: { name: cleanName(r.name), asked: r.asked === true } }
    : {};
}
const union = <T extends { puzzle: string }>(a: readonly T[], b: readonly T[], key: (x: T) => string): T[] => {
  const had = new Set(a.map(key));
  return [...a, ...b.filter((x) => !had.has(key(x)))];
};
/** Two saves of one player, or a backup code's and this phone's: the first one's name, and what either has. */
export function mergedDares(recent: SaveV1, other: SaveV1): Record<string, unknown> {
  if (!isPlain(other.learn.sessions[DARE_KEY])) return {};
  const [a, b] = [readDares(recent), readDares(other)];
  // the first solve counts, whichever side it's on
  const own = union(a.own, b.own, (x) => x.puzzle).map((x) => {
    const y = b.own.find((o) => o.puzzle === x.puzzle);
    return y && y.when < x.when ? y : x;
  });
  const { name, asked } = a.asked || a.name ? a : b;
  const next = put(recent, {
    name,
    asked,
    own: own.sort((x, y) => y.when - x.when),
    friends: union(a.friends, b.friends, (x) => `${x.puzzle} ${String(x.id)}`),
    dropped: [...new Set([...a.dropped, ...b.dropped])],
  });
  return { [DARE_KEY]: next.learn.sessions[DARE_KEY] };
}
