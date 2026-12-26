// Quitting a puzzle: it goes from its place, and nothing else changes: not a best time, a count, a skill or a day. The
// level gives its next one, and one that was sent or a day's can be opened again, fresh. That go is no race and no first
// solve once the numbers have been on the board: the try that went is remembered (dares.ts, dropTry).
// The last one quit in each place is noted, among the lesson sessions as skillPuzzle.ts explains. The old app's copy of
// the save can be behind this one (storage refused it), and the two are merged after a rollback: without the note, a
// puzzle that's only in the older copy would come back.
import { dropTry, puzzleKey } from './dares';
import { readExtra } from './extraPuzzles';
import { isPlain, playGameKey, readPlayGame } from './model';
import { readSkillPuzzle, withoutSkillPuzzle } from './skillPuzzle';
import type { Recipe } from './store';
import type { SaveV1 } from './types';

export const QUIT_KEY = 'play:quit';
const EXTRA = 'play:x:';
/** This many typed in, sent or a day's are noted: more than can be open. */
const MOST = 40;

interface Quits {
  /** by level: the number of the last one quit there. A level's numbers only go up. */
  levels: Record<string, number>;
  /** the first numbers of a skill's */
  skill: string | null;
  /** by name, and when (ms): one opened again since then isn't quit */
  extras: Record<string, number>;
}
const numbers = (x: unknown): Record<string, number> =>
  isPlain(x)
    ? Object.fromEntries(Object.entries(x).filter((e): e is [string, number] => typeof e[1] === 'number'))
    : {};
function readQuits(s: SaveV1): Quits {
  const raw = s.learn.sessions[QUIT_KEY];
  const r = isPlain(raw) ? raw : {};
  return {
    levels: numbers(r.levels),
    skill: typeof r.skill === 'string' ? r.skill : null,
    extras: numbers(r.extras),
  };
}
const withSessions = (s: SaveV1, sessions: Record<string, unknown>): SaveV1 => ({
  ...s,
  learn: { ...s.learn, sessions },
});
const without = <T>(all: Record<string, T>, gone: (key: string) => boolean): Record<string, T> =>
  Object.fromEntries(Object.entries(all).filter(([k]) => !gone(k)));
/** The try at it is dropped too, if it was ever opened: one that wasn't has no game. */
const dropped = (s: SaveV1, given: string | readonly number[], game: unknown): SaveV1 =>
  game ? dropTry(puzzleKey(given))(s) : s;
const note = (s: SaveV1, change: Partial<Quits>): SaveV1 =>
  withSessions(s, { ...s.learn.sessions, [QUIT_KEY]: { ...readQuits(s), ...change } });

/** Puzzle n of a level, while it's the one there. Its first numbers aren't in the save, so they're passed in; null when
 *  they aren't here. */
export const quitLevel =
  (level: number, n: number, given: readonly number[] | null): Recipe =>
  (s) => {
    if (n < 0 || s.play.cur[level] !== n) return s;
    const cur = s.play.cur.map((x, l) => (l === level ? -1 : x));
    const games = without(s.play.games, (k) => k === playGameKey(level, n));
    const next = given ? dropped(s, given, readPlayGame(s, level)) : s;
    return note({ ...next, play: { ...s.play, cur, games } }, { levels: { ...readQuits(s).levels, [level]: n } });
  };
/** The puzzle for a skill with these first numbers, while it's the one there. */
export const quitSkill =
  (given: string): Recipe =>
  (s) => {
    const p = readSkillPuzzle(s);
    return p?.given === given ? note(dropped(withoutSkillPuzzle(s), given, p.game), { skill: given }) : s;
  };
/** One typed in, sent or a day's. */
export const quitExtra =
  (name: string, now: number): Recipe =>
  (s) => {
    const p = readExtra(s, name);
    if (!p) return s;
    const before = Object.entries(readQuits(s).extras).filter(([k]) => k !== name);
    const extras = Object.fromEntries<number>([...before, [name, now] as const].slice(-MOST));
    const sessions = without(s.learn.sessions, (k) => k === EXTRA + name);
    return note(dropped(withSessions(s, sessions), p.given, p.game), { extras });
  };

/** An older copy of the save, less what has been quit since in the newer one. Where a level's goes, the newer copy's
 *  own puzzle takes its place, as it does where the older copy knows of the quit but never had the next one. */
export function withoutQuits(older: SaveV1, newer: SaveV1): SaveV1 {
  if (!isPlain(newer.learn.sessions[QUIT_KEY])) return older;
  const { levels, skill, extras } = readQuits(newer);
  const games = { ...older.play.games };
  const cur = older.play.cur.map((n, l) => {
    const now = newer.play.cur[l] ?? -1,
      quit = levels[l];
    if (quit === undefined || n === now || n > quit) return n;
    if (n < 0 && (now <= quit || now < (older.play.n[l] ?? 0))) return n;
    Reflect.deleteProperty(games, playGameKey(l, n));
    const key = playGameKey(l, now);
    if (Object.hasOwn(newer.play.games, key)) games[key] = newer.play.games[key];
    return now;
  });
  let s: SaveV1 = { ...older, play: { ...older.play, cur, games } };
  if (skill !== null && readSkillPuzzle(s)?.given === skill && readSkillPuzzle(newer)?.given !== skill)
    s = withoutSkillPuzzle(s);
  const quit = (k: string): boolean => {
    const name = k.startsWith(EXTRA) ? k.slice(EXTRA.length) : '';
    const p = Object.hasOwn(extras, name) ? readExtra(s, name) : null;
    return !!p && p.at <= (extras[name] ?? 0);
  };
  return withSessions(s, {
    ...without(s.learn.sessions, quit),
    [QUIT_KEY]: newer.learn.sessions[QUIT_KEY],
  });
}
