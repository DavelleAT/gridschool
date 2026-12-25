// The puzzle for a skill (Play's top row). It's one record among the lesson sessions, 'play:skill', because every
// version of the app, the old one too, keeps a session it doesn't know as it is: the schema stays 1, an older version
// opens the save and loses nothing, and the levels' puzzles are untouched.
// The record holds the puzzle itself, not its place in a file, so the puzzles can change without breaking a game.
// A record this version can't read isn't shown and isn't deleted; only starting a new puzzle for a skill replaces it, and
// its counts carry on if they can be read.
import { LESSON_IDS } from './ids';
import { isPlain, importedPlayGame, keeps, readGame, repairBoard } from './model';
import type { Recipe } from './store';
import type { PlayGameSave, PlayMode, SaveV1 } from './types';

export const SKILL_KEY = 'play:skill';

/** The counts: puzzles started, by skill id (which one comes next), and puzzles solved. */
export interface SkillCounts {
  n: Record<string, number>;
  solved: number;
}
export interface SkillPuzzleSave {
  /** the skill it's for, by its id */
  id: string;
  /** its first numbers: 81 characters, 0 for empty */
  given: string;
  /** null until it has been opened once */
  game: PlayGameSave | null;
  /** it's the puzzle played last, before any left open at a level */
  playing: boolean;
}

const isCount = (x: unknown): x is number => Number.isSafeInteger(x) && (x as number) >= 0;
const recordOf = (s: SaveV1): unknown => s.learn.sessions[SKILL_KEY];
const isId = (x: unknown): x is string => typeof x === 'string' && (LESSON_IDS as readonly string[]).includes(x);

function countsOf(raw: unknown): SkillCounts {
  const r = isPlain(raw) ? raw : {};
  const n = isPlain(r.n)
    ? Object.fromEntries(
        Object.entries(r.n)
          .filter((x): x is [string, number] => /^[a-z]{1,20}$/.test(x[0]) && isCount(x[1]))
          .slice(0, 60),
      )
    : {};
  return { n, solved: isCount(r.solved) ? r.solved : 0 };
}
export const skillCounts = (s: SaveV1): SkillCounts => countsOf(recordOf(s));

/** The record's puzzle as far as the save module can check it; the engine still checks its numbers (readSkillGiven). */
export function readSkillPuzzle(s: SaveV1): SkillPuzzleSave | null {
  const r = recordOf(s);
  if (!isPlain(r) || !isId(r.id) || typeof r.given !== 'string' || !/^\d{81}$/.test(r.given)) return null;
  let game: PlayGameSave | null = null;
  if (r.game !== null && r.game !== undefined) {
    game = readGame(r.game, s.play.mode);
    if (!game || !keeps(r.given, game.data.b)) return null;
  }
  return { id: r.id, given: r.given, game, playing: r.playing === true };
}
/** Is that the puzzle in the record? A tab that lost its place never writes over another. */
const holds = (s: SaveV1, id: string, given: string): boolean => {
  const p = readSkillPuzzle(s);
  return !!p && p.id === id && p.given === given;
};

const put = (s: SaveV1, change: Record<string, unknown>): SaveV1 => {
  const was = recordOf(s);
  // what a later version may have added to it stays
  const sessions = { ...s.learn.sessions, [SKILL_KEY]: { ...(isPlain(was) ? was : {}), ...change } };
  return { ...s, learn: { ...s.learn, sessions } };
};

/** A new puzzle for a skill takes the record's place; its counts go on. */
export const startSkillPuzzle =
  (id: string, given: string, mode: PlayMode): Recipe =>
  (s) => {
    const { n, solved } = skillCounts(s);
    const next = put(s, { id, given, game: null, playing: true, n: { ...n, [id]: (n[id] ?? 0) + 1 }, solved });
    return { ...next, play: { ...next.play, mode } };
  };
/** Saves the game (or, with null, starts the same puzzle over). */
export const setSkillGame =
  (id: string, given: string, game: PlayGameSave | null): Recipe =>
  (s) =>
    holds(s, id, given) ? put(s, { game }) : s;
/** It was solved: counted once, with the puzzles solved. It has no best time. */
export const recordSkillSolve: Recipe = (s) => put(s, { ...skillCounts(s), solved: skillCounts(s).solved + 1 });
/** The skill whose puzzle Play has picked by itself: that's once for each skill learned (I2). One whose puzzles they've
 *  started counts as had. */
export function skillOffered(s: SaveV1, id: string): boolean {
  const r = recordOf(s);
  return (isPlain(r) && r.offered === id) || (skillCounts(s).n[id] ?? 0) > 0;
}
export const offerSkill =
  (id: string): Recipe =>
  (s) =>
    skillOffered(s, id) ? s : put(s, { offered: id });
/** Which was played last: this one, or a level's. */
export const skillPlaying =
  (playing: boolean): Recipe =>
  (s) => {
    const p = readSkillPuzzle(s);
    return !p || p.playing === playing ? s : put(s, { playing });
  };

// ---------------------------------------------------------------- backup codes and merging

const hasCounts = (c: SkillCounts): boolean => c.solved > 0 || Object.keys(c.n).length > 0;
const offeredIn = (raw: unknown): { offered?: string } =>
  isPlain(raw) && isId(raw.offered) ? { offered: raw.offered } : {};
/** What stays without a puzzle: the counts, and the skill already offered. */
function restOf(raw: unknown): Record<string, unknown> | null {
  const c = countsOf(raw);
  const rest = { ...(hasCounts(c) ? c : {}), ...offeredIn(raw) };
  return Object.keys(rest).length ? rest : null;
}

/** What a backup code carries: the counts, the skill already offered, and the puzzle while it's unfinished, without its
 *  undo steps. */
export function carriedSkill(s: SaveV1): Record<string, unknown> | null {
  const p = readSkillPuzzle(s);
  if (p && !p.game?.data.finished)
    return { ...p, game: p.game && { ...p.game, undo: [], redo: [] }, ...skillCounts(s), ...offeredIn(recordOf(s)) };
  return restOf(recordOf(s));
}
/**
 * The record from a backup code, rebuilt field by field. One that can't be read never stops the rest of the restore: the
 * puzzle is left out, and its counts come if they can.
 */
export function importedSkill(raw: unknown, mode: PlayMode): Record<string, unknown> | null {
  const r = isPlain(raw) ? raw : {};
  if (isId(r.id) && typeof r.given === 'string' && /^\d{81}$/.test(r.given)) {
    const { id, given } = r;
    const none = r.game === null || r.game === undefined;
    const game = none ? null : importedPlayGame(r.game, mode);
    if (none || (game && repairBoard(game.data) && keeps(given, game.data.b)))
      return { id, given, game, playing: r.playing === true, ...countsOf(raw), ...offeredIn(raw) };
  }
  return restOf(raw);
}
/** The save without the record's puzzle (the engine couldn't play it): its counts stay, and the skill already offered. */
export function withoutSkillPuzzle(s: SaveV1): SaveV1 {
  const sessions = { ...s.learn.sessions };
  const rest = restOf(recordOf(s));
  if (rest) sessions[SKILL_KEY] = rest;
  else Reflect.deleteProperty(sessions, SKILL_KEY);
  return { ...s, learn: { ...s.learn, sessions } };
}
/** Two saves of one player: the open puzzle of the side used last, and the higher of each count. */
export function mergedSkill(recent: SaveV1, other: SaveV1): Record<string, unknown> {
  const mine = recordOf(recent),
    theirs = recordOf(other);
  if (mine === undefined && theirs === undefined) return {};
  const base = mine !== undefined && (readSkillPuzzle(recent) || !readSkillPuzzle(other)) ? mine : theirs;
  // two records nobody can read: the recent one, as it is
  if (!isPlain(base)) return { [SKILL_KEY]: base };
  const a = countsOf(mine),
    b = countsOf(theirs);
  const n = Object.fromEntries(
    [...new Set([...Object.keys(a.n), ...Object.keys(b.n)])].map((k) => [k, Math.max(a.n[k] ?? 0, b.n[k] ?? 0)]),
  );
  return { [SKILL_KEY]: { ...base, n, solved: Math.max(a.solved, b.solved) } };
}
