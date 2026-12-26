// Puzzles from elsewhere: typed in, sent in a link, and the day's. Any of them can be open at once, up to MOST_OPEN. Each
// is one record among the lesson sessions, 'play:x:<name>', for the reason skillPuzzle.ts gives: every version of the app
// keeps a session it doesn't know as it is.
// The name says which puzzle it is: its first numbers as a code (engine/puzzleCode.ts), so the same numbers are the same
// puzzle and never open twice. The day's has its date in front of the code: typing in or being sent the same numbers is
// another puzzle, and never marks the day done.
// A record this version can't read isn't shown, isn't counted and isn't deleted.
import { readPuzzleCode } from '../engine/puzzleCode';
import { dropTry, puzzleKey } from './dares';
import { importedPlayGame, isPlain, keeps, readGame } from './model';
import type { Recipe } from './store';
import type { PlayGameSave, PlayMode, SaveV1 } from './types';
import { packGame, withSteps } from './undoSteps';

export type ExtraKind = 'own' | 'sent' | 'day';
export interface ExtraPuzzle {
  name: string;
  kind: ExtraKind;
  /** its first numbers: 81 characters, 0 for empty */
  given: string;
  /** the day's date, 'YYYY-MM-DD'; null for any other */
  day: string | null;
  /** when it was last played (ms) */
  at: number;
  /** null until it has been opened once */
  game: PlayGameSave | null;
}
/** A puzzle being typed in, square by square. */
export interface TypedPuzzle {
  /** its numbers so far: 81 characters, 0 for empty */
  b: string;
  /** the square that's next, 0 to 80; -1 for none */
  at: number;
  /** how many squares have been gone through; 81 when all have */
  max: number;
}

/** This many can be open: about 3 MB of the phone's 5, with a level's four and a skill's at their longest. */
export const MOST_OPEN = 10;
/** A backup code brings back this many at most: it can be from anywhere, and each one has to be checked. */
export const MOST_RESTORED = 40;

const EXTRA = 'play:x:';
/** which was played last, and how many have been solved */
const COUNTS_KEY = 'play:extra';
const DRAFT_KEY = 'play:draft';

const isCount = (x: unknown): x is number => Number.isSafeInteger(x) && (x as number) >= 0;

export const extraName = (code: string, day: string | null = null): string => (day ? `${day}.${code}` : code);
/** What a name says: the first numbers, and the date for a day's. Null: not a name. */
export function readExtraName(name: string): { given: string; day: string | null } | null {
  const m = /^(?:(\d{4}-\d{2}-\d{2})\.)?([\w-]+)$/.exec(name);
  const given = m && readPuzzleCode(m[2] ?? '');
  return given ? { given, day: m[1] ?? null } : null;
}

// the records never change, so each is read once
const read = new WeakMap<object, ExtraPuzzle | null>();
function readRecord(name: string, r: unknown, mode: PlayMode): ExtraPuzzle | null {
  if (!isPlain(r)) return null;
  const known = read.get(r);
  if (known !== undefined) return known;
  const puzzle = (): ExtraPuzzle | null => {
    const is = readExtraName(name);
    if (!is) return null;
    let game: PlayGameSave | null = null;
    if (r.game !== null && r.game !== undefined) {
      game = readGame(r.game, mode);
      if (!game || !keeps(is.given, game.data.b)) return null;
      game = withSteps(game, isPlain(r.game) ? r.game.steps : null, is.given);
    }
    const at = typeof r.at === 'number' && Number.isFinite(r.at) ? r.at : 0;
    return { name, kind: is.day ? 'day' : r.kind === 'sent' ? 'sent' : 'own', ...is, at, game };
  };
  const p = puzzle();
  read.set(r, p);
  return p;
}
const recordOf = (s: SaveV1, name: string): unknown => s.learn.sessions[EXTRA + name];
/** The puzzle as far as the save module can check it; the engine still checks its numbers (readExtraGiven). */
export const readExtra = (s: SaveV1, name: string): ExtraPuzzle | null =>
  Object.hasOwn(s.learn.sessions, EXTRA + name) ? readRecord(name, recordOf(s, name), s.play.mode) : null;
const allExtras = (s: SaveV1): ExtraPuzzle[] =>
  Object.keys(s.learn.sessions)
    .filter((k) => k.startsWith(EXTRA))
    .flatMap((k) => readExtra(s, k.slice(EXTRA.length)) ?? [])
    .sort((a, b) => b.at - a.at);
const solved = (p: ExtraPuzzle): boolean => !!p.game?.data.finished;
/** The unfinished ones, the one played last first. */
export const openExtras = (s: SaveV1): ExtraPuzzle[] => allExtras(s).filter((p) => !solved(p));
/** The one that has to end before another can start; null while there's room. */
export function extraToEnd(s: SaveV1, name: string): ExtraPuzzle | null {
  const open = openExtras(s);
  return open.length < MOST_OPEN || open.some((p) => p.name === name) ? null : (open.at(-1) ?? null);
}

const put = (s: SaveV1, key: string, change: Record<string, unknown>): SaveV1 => {
  const was = s.learn.sessions[key];
  // what a later version may have added to it stays
  const sessions = { ...s.learn.sessions, [key]: { ...(isPlain(was) ? was : {}), ...change } };
  return { ...s, learn: { ...s.learn, sessions } };
};
const without = (s: SaveV1, keys: readonly string[]): SaveV1 => {
  if (!keys.some((k) => Object.hasOwn(s.learn.sessions, k))) return s;
  const sessions = Object.fromEntries(Object.entries(s.learn.sessions).filter(([k]) => !keys.includes(k)));
  return { ...s, learn: { ...s.learn, sessions } };
};

const countsOf = (raw: unknown): { last: string | null; solved: number } => {
  const r = isPlain(raw) ? raw : {};
  return {
    last: typeof r.last === 'string' && readExtraName(r.last) ? r.last : null,
    solved: isCount(r.solved) ? r.solved : 0,
  };
};
export const extrasSolved = (s: SaveV1): number => countsOf(s.learn.sessions[COUNTS_KEY]).solved;
/** The one played last of all the open puzzles, or null: that was a level's or a skill's. */
export const extraPlaying = (s: SaveV1): string | null => {
  const { last } = countsOf(s.learn.sessions[COUNTS_KEY]);
  return last && readExtra(s, last) ? last : null;
};
/** Which was played last: this one, or (null) a level's or a skill's. */
export const setExtraPlaying =
  (name: string | null): Recipe =>
  (s) =>
    extraPlaying(s) === name ? s : put(s, COUNTS_KEY, { last: name });

export interface NewExtra {
  name: string;
  kind: ExtraKind;
  mode: PlayMode;
  now: number;
  /** today's date: its finished puzzle stays, so Today knows it's done */
  today: string;
  /** the one that ends to make room, by the player's own yes, as it was when they were asked */
  end?: Pick<ExtraPuzzle, 'name' | 'at'> | null;
}
/**
 * It opens: a new one, or the one with this name that's still open. In the same change, so in the same write, the
 * finished ones go. With no room, one ends only if it's still the one the player said yes to, and hasn't been played
 * since; otherwise nothing changes, and there's another to ask about (extraToEnd). With room, nothing ends.
 */
export const startExtra =
  ({ name, kind, mode, now, today, end }: NewExtra): Recipe =>
  (s) => {
    const is = readExtraName(name);
    if (!is) return s;
    const full = extraToEnd(s, name);
    if (full && (full.name !== end?.name || full.at !== end.at)) return s;
    const was = readExtra(s, name);
    let next = s;
    if (!was || solved(was))
      next = put(without(s, [EXTRA + name]), EXTRA + name, { kind: is.day ? 'day' : kind, at: now, game: null });
    const over = allExtras(next).filter(
      (p) => p.name !== name && (p.name === full?.name || (solved(p) && p.day !== today)),
    );
    next = without(
      next,
      over.map((p) => EXTRA + p.name),
    );
    if (full?.game) next = dropTry(puzzleKey(full.given))(next);
    next = setExtraPlaying(name)(next);
    return was && !solved(was) ? next : { ...next, play: { ...next.play, mode } };
  };
/** Saves the game (or, with null, starts the same puzzle over). A tab that lost its place never brings one back. */
export const setExtraGame =
  (name: string, game: PlayGameSave | null, now: number): Recipe =>
  (s) =>
    readExtra(s, name) ? put(s, EXTRA + name, { at: now, game: game && packGame(game) }) : s;
/** One was solved: counted once, with the puzzles solved. It has no best time. */
export const recordExtraSolve: Recipe = (s) => put(s, COUNTS_KEY, { solved: extrasSolved(s) + 1 });

// ---------------------------------------------------------------- the one being typed in

const isTyped = (x: unknown): x is TypedPuzzle =>
  isPlain(x) &&
  typeof x.b === 'string' &&
  /^\d{81}$/.test(x.b) &&
  isCount(x.max) &&
  x.max <= 81 &&
  Number.isInteger(x.at) &&
  (x.at as number) >= -1 &&
  (x.at as number) <= 80 &&
  // nowhere to type, and not at the end: it would be stuck
  (x.at !== -1 || x.max === 81);
/** What's typed so far, and the steps back; null: nothing, or nothing that can be read. */
export function readTyped(s: SaveV1): { now: TypedPuzzle; undo: TypedPuzzle[] } | null {
  const r = s.learn.sessions[DRAFT_KEY];
  if (!isTyped(r)) return null;
  const board = ({ b, at, max }: TypedPuzzle): TypedPuzzle => ({ b, at, max });
  // a step: the square that changed, what it had, and where the typing was
  const undo: TypedPuzzle[] = [];
  let from = r.b;
  const steps: unknown[] = Array.isArray((r as { undo?: unknown }).undo)
    ? (r as unknown as { undo: unknown[] }).undo
    : [];
  for (const step of [...steps].reverse()) {
    if (!Array.isArray(step) || step.length !== 4 || !step.every(Number.isInteger)) return { now: board(r), undo: [] };
    const [i, n, at, max] = step as [number, number, number, number];
    if (i < 0 || i > 80 || n < 0 || n > 9) return { now: board(r), undo: [] };
    const was = { b: from.slice(0, i) + String(n) + from.slice(i + 1), at, max };
    if (!isTyped(was)) return { now: board(r), undo: [] };
    undo.unshift(was);
    from = was.b;
  }
  return { now: board(r), undo };
}
/** Keeps what's typed; null once it's being played, or when nothing is left of it. */
export const setTyped =
  (typed: { now: TypedPuzzle; undo: readonly TypedPuzzle[] } | null): Recipe =>
  (s) => {
    if (!typed) return without(s, [DRAFT_KEY]);
    const { now, undo } = typed;
    // a long night of fixing: the oldest steps go
    const kept = undo.slice(-300);
    const steps = kept.map((was, k) => {
      const next = (kept[k + 1] ?? now).b;
      const i = Math.max(
        0,
        Array.from(was.b).findIndex((n, j) => n !== next[j]),
      );
      return [i, Number(was.b[i]), was.at, was.max];
    });
    return put(s, DRAFT_KEY, { ...now, undo: steps });
  };

// ---------------------------------------------------------------- backup codes and merging

/** What a backup code carries: the unfinished ones without their undo steps, how many were solved, and what's typed. */
export function carriedExtras(s: SaveV1): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const { name, kind, at, game } of openExtras(s))
    out[EXTRA + name] = { kind, at, game: game && { ...game, undo: [], redo: [] } };
  const { last, solved: n } = countsOf(s.learn.sessions[COUNTS_KEY]);
  if (n || (last && out[EXTRA + last])) out[COUNTS_KEY] = { last: last && out[EXTRA + last] ? last : null, solved: n };
  const typed = readTyped(s);
  if (typed) out[DRAFT_KEY] = typed.now;
  return out;
}
/**
 * The same from a backup code, rebuilt field by field. One that can't be read is left out and never stops the rest of the
 * restore. The engine still checks each puzzle's numbers (restoreCheck.ts).
 */
export function importedExtras(raw: Record<string, unknown>, mode: PlayMode): Record<string, unknown> {
  const found: [string, { kind: ExtraKind; at: number; game: PlayGameSave | null }][] = [];
  for (const [k, r] of Object.entries(raw)) {
    const name = k.startsWith(EXTRA) ? k.slice(EXTRA.length) : '';
    const is = name ? readExtraName(name) : null;
    if (!is || !isPlain(r)) continue;
    const none = r.game === null || r.game === undefined;
    const game = none ? null : importedPlayGame(r.game, mode);
    if (!none && (!game || !keeps(is.given, game.data.b))) continue;
    const at = typeof r.at === 'number' && Number.isFinite(r.at) ? r.at : 0;
    found.push([k, { kind: is.day ? 'day' : r.kind === 'sent' ? 'sent' : 'own', at, game }]);
  }
  const out: Record<string, unknown> = Object.fromEntries(
    found.sort(([, a], [, b]) => b.at - a.at).slice(0, MOST_RESTORED),
  );
  const { last, solved: n } = countsOf(raw[COUNTS_KEY]);
  if (n || last) out[COUNTS_KEY] = { last, solved: n };
  const typed = raw[DRAFT_KEY];
  if (isTyped(typed)) out[DRAFT_KEY] = { b: typed.b, at: typed.at, max: typed.max };
  return out;
}
/** The save without these (the engine couldn't play them). */
export const withoutExtras = (s: SaveV1, names: readonly string[]): SaveV1 =>
  without(
    s,
    names.map((n) => EXTRA + n),
  );
/**
 * Two saves of one player: every puzzle either side has open. One that both have: as it was played last (the side used
 * last, when that's a tie), and never one that can't be read over one that can.
 */
export function mergedExtras(recent: SaveV1, other: SaveV1): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  const both = Object.keys(recent.learn.sessions).filter((k) => Object.hasOwn(other.learn.sessions, k));
  for (const k of both) {
    if (!k.startsWith(EXTRA)) continue;
    const mine = readExtra(recent, k.slice(EXTRA.length)),
      theirs = readExtra(other, k.slice(EXTRA.length));
    if (theirs && (!mine || theirs.at > mine.at)) out[k] = other.learn.sessions[k];
  }
  if (both.includes(DRAFT_KEY) && !readTyped(recent) && readTyped(other))
    out[DRAFT_KEY] = other.learn.sessions[DRAFT_KEY];
  if (both.includes(COUNTS_KEY)) {
    const mine = recent.learn.sessions[COUNTS_KEY];
    out[COUNTS_KEY] = {
      ...(isPlain(mine) ? mine : {}),
      last: countsOf(mine).last,
      solved: Math.max(extrasSolved(recent), extrasSolved(other)),
    };
  }
  return out;
}
