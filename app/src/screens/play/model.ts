// Play's pure helpers: save recipes (as the live app's js/play.js changes progress.play and progress.sessions), what
// the board shows (notes, wrong squares, the coach's marks), and the numbers the screens print. No React here.
import {
  S,
  T,
  hasSpot,
  learnDone,
  logicalNotes,
  notRight,
  playHintsGiven,
  values,
  type MarkMode,
  type PlayGame,
  type PlayPreferences,
  type SavedPlay,
  type Technique,
} from '../../engine';
import { playGameKey, type PlayGameSave, type PlayMode, type Recipe, type SaveV1, type Settings } from '../../save';
import { clashWords, clashesOf } from '../../ui/board/boardLogic';
import { nameInText, spotEnded } from '../learn/model';
import { lessonStepHref, spotHref } from '../links';

export const LEVELS = [
  { name: 'Easy', article: 'an' },
  { name: 'Medium', article: 'a' },
  { name: 'Hard', article: 'a' },
  { name: 'Expert', article: 'an' },
] as const;
export type LevelIndex = 0 | 1 | 2 | 3;

export const levelName = (L: number): string => LEVELS[L]?.name ?? 'Easy';

/**
 * Settings as the engine reads them: auto-notes works with full notes only (the live game.auto). With the lessons,
 * the coach names only the skills whose Watch is done; any other move it describes in plain words (C2).
 */
export const playPrefs = (s: Settings, lessons?: SaveV1['learn']['lessons']): PlayPreferences => ({
  auto: s.autoNotes,
  marks: s.noteStyle === 'marks',
  ...(lessons ? { learned: learnedSkills(lessons) } : {}),
});
/** The skills the player has been taught by name: Watch done (or passed or mastered). */
export const learnedSkills = (lessons: SaveV1['learn']['lessons']): Technique[] =>
  T.flatMap((l, t) => (learnDone(lessons[l.id] ?? {}) ? [t as Technique] : []));

/**
 * A new puzzle at difficulty L (the live startGame(true)): the open one at L is dropped, the next one not played
 * yet takes its place, and Play remembers the difficulty and the mode for next time.
 */
export const startNewPuzzle =
  (L: LevelIndex, mode: PlayMode): Recipe =>
  (s) => {
    const cur = [...s.play.cur],
      n = [...s.play.n];
    const games = { ...s.play.games };
    const open = cur[L] ?? -1;
    if (open >= 0) Reflect.deleteProperty(games, playGameKey(L, open));
    cur[L] = n[L] ?? 0;
    n[L] = (n[L] ?? 0) + 1;
    return { ...s, play: { ...s.play, level: L, mode, cur, n, games } };
  };

/** Open the puzzle already started at L (the live play-go): only the difficulty changes. */
export const chooseLevel =
  (L: LevelIndex): Recipe =>
  (s) =>
    s.play.level === L ? s : { ...s, play: { ...s.play, level: L } };

/** The press-and-hold tip has done its job (used once, or a puzzle solved). */
export const tipSeen: Recipe = (s) => (s.play.tip ? s : { ...s, play: { ...s.play, tip: true } });

/** The engine's game as the save keeps it (the live persistGame). */
export const toSave = (saved: SavedPlay): PlayGameSave => saved;
/** A saved game as the engine reads it (the engine repairs it against the puzzle's givens). */
export const fromSave = (saved: PlayGameSave): SavedPlay => saved as unknown as SavedPlay;

// ---------------------------------------------------------------- times and counts

/** 06:41, or 1:02:09 past an hour (the live playTime). ms in. */
export function clock(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000)),
    h = Math.floor(s / 3600),
    m = Math.floor(s / 60) % 60,
    x = String(s % 60).padStart(2, '0');
  return (h ? String(h) + ':' + String(m).padStart(2, '0') : String(m).padStart(2, '0')) + ':' + x;
}

/** "6 minutes 41 seconds" for screen readers. */
export function clockWords(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000)),
    h = Math.floor(s / 3600),
    m = Math.floor(s / 60) % 60,
    x = s % 60;
  const part = (n: number, w: string) => String(n) + ' ' + (n === 1 ? w : w + 's');
  return [h ? part(h, 'hour') : '', m || h ? part(m, 'minute') : '', part(x, 'second')].filter(Boolean).join(' ');
}

/** Squares the player has filled, of the ones the puzzle left empty. */
export function filledOf(b: readonly number[], given: readonly number[]): { filled: number; total: number } {
  let filled = 0,
    total = 0;
  for (let i = 0; i < 81; i++) {
    if (given[i]) continue;
    total++;
    if (b[i]) filled++;
  }
  return { filled, total };
}

// ---------------------------------------------------------------- what the board shows

/**
 * The notes on show (the live playHtml): auto-notes draws every possible digit less the ones ruled out; Show me
 * (hint 3) fills in the move's own squares only, so the player's notes everywhere else stay as they were.
 */
export function shownNotes(g: PlayGame, prefs: PlayPreferences): number[] {
  const { b, notes } = g.data;
  const auto = prefs.auto && !prefs.marks;
  const mv3 = g.hint >= 3 ? g.shown : null;
  let out: number[];
  if (auto) out = logicalNotes(g);
  else if (mv3) {
    const cells = new Set([...mv3.key, ...mv3.cut.map((c) => c[0]), ...(mv3.put ? [mv3.put[0]] : [])]);
    const m = logicalNotes(g);
    out = m.map((x, i) => (cells.has(i) ? x : prefs.marks ? 0 : (notes[i] ?? 0)));
  } else out = prefs.marks ? b.map(() => 0) : [...notes];
  return out.map((x, i) => (b[i] ? 0 : x));
}

export const maskLists = (masks: readonly number[]): number[][] => masks.map((m) => values(m));

/**
 * The squares shown as wrong: with Show mistakes on, numbers that aren't the solution's. With it off nothing is marked,
 * except the ones a hint was asked to check.
 */
export function wrongSquares(g: PlayGame, showMistakes: boolean): Set<number> {
  const out = new Set<number>();
  if (showMistakes)
    g.data.b.forEach((n, i) => {
      if (n && !g.given[i] && n !== g.solution[i]) out.add(i);
    });
  if (!g.data.finished) for (const i of g.marks.bad ?? []) out.add(i);
  return out;
}

/** What a full board that isn't solved says ('' for any other). With Show mistakes off nothing is marked, so it
 *  says neither which numbers nor how many. */
export function fullWords(g: PlayGame, showMistakes: boolean): string {
  if (g.data.finished || g.data.b.includes(0)) return '';
  const n = wrongSquares(g, showMistakes).size;
  return n ? notRight(n) : 'Not all of your numbers are right.';
}

/** A square shown as wrong, the numbers it clashes with (nearest first), and the words for it. Only numbers known to be
 *  right count as the clash. */
export function clashAt(g: PlayGame, i: number): { at: number; by: number[]; words: string } {
  const { b } = g.data;
  const { by, lines } = clashesOf(b, i, (j) => !!g.given[j] || b[j] === g.solution[j]);
  return { at: i, by, words: clashWords(b[i] ?? 0, lines, by.length) };
}

/** Why the number in square `i` is wrong, for one shown as wrong with a coach. On your own it's marked and counted,
 *  and nothing says or shows why. */
export const whyWrong = (g: PlayGame, i: number, showMistakes: boolean): ReturnType<typeof clashAt> | null =>
  g.mode === 'coach' && wrongSquares(g, showMistakes).has(i) ? clashAt(g, i) : null;

/**
 * A Hint that points out a wrong number is help too: the solve can't set a best (Codex C3). (With Show mistakes off
 * the coach asks first, and its check counts the same way: engine playCheck, A4.) Kept with the game's
 * hints (so it survives Undo, a reload and a backup) as tier 0, which names no skill and counts as no coach hint.
 */
export function countWarning(g: PlayGame): PlayGame {
  if (!g.marks.bad?.length || g.data.hints.some((h) => h.tier === 0)) return g;
  return { ...g, data: { ...g.data, hints: [...g.data.hints, { t: S.SCAN, tier: 0 }] } };
}

/** Erase has something to take out (the live canErase). */
export function canErase(g: PlayGame, prefs: PlayPreferences): boolean {
  const i = g.selected;
  if (i < 0 || g.given[i]) return false;
  const auto = prefs.auto && !prefs.marks;
  if (g.data.b[i]) return true;
  if (auto) return false;
  return prefs.marks ? !!(g.data.corner[i] || g.data.center[i]) : !!g.data.notes[i];
}

/**
 * The square of the last number placed, for someone coming back to the puzzle; null when the last move was a note, an
 * erase or an undo, or when the save can't say. It's read from the undo steps: the last one and the board differ in that
 * square alone. It never looks at the answer.
 */
export function lastPlaced({ data, undo, redo }: PlayGame): number | null {
  const before = undo.at(-1)?.b;
  if (!before || redo.length || data.finished) return null;
  const changed = data.b.flatMap((n, i) => (n === before[i] ? [] : [i]));
  const at = changed.length === 1 ? changed[0] : undefined;
  return at !== undefined && data.b[at] ? at : null;
}

/** The note mode as the tool row shows it. */
export const toolMode = (g: PlayGame, prefs: PlayPreferences): 'off' | 'notes' | MarkMode =>
  prefs.marks ? (g.markMode ?? 'off') : g.noteMode ? 'notes' : 'off';

/** The number with the most left to place: it rests on the Paused screen. On a full board that would be one you got
 *  wrong somewhere, so there it's always 1. */
export function restingNumber(b: readonly number[]): number {
  if (!b.includes(0)) return 1;
  const n = Array.from({ length: 10 }, (_, d) => b.filter((x) => x === d).length);
  return [1, 2, 3, 4, 5, 6, 7, 8, 9].reduce((a, d) => ((n[d] ?? 0) < (n[a] ?? 0) ? d : a), 1);
}

/** How much of the puzzle's empty squares are filled, in percent: 100 only when all of them are. */
export function percentDone(b: readonly number[], given: readonly number[]): number {
  const { filled, total } = filledOf(b, given);
  return total ? Math.floor((filled / total) * 100) : 0;
}

/** How far an open puzzle is, in words. Full but still open, it's never "100% done", and it doesn't say why. */
export const doneWords = (b: readonly number[], given: readonly number[]): string =>
  b.includes(0) ? `${String(percentDone(b, given))}% done` : 'Board full';

/** The same puzzle again from its first numbers (Paused, Start over): its saved game goes. */
export const restartPuzzle =
  (L: number, n: number): Recipe =>
  (s) => {
    const games = { ...s.play.games };
    Reflect.deleteProperty(games, playGameKey(L, n));
    return { ...s, play: { ...s.play, games } };
  };

/**
 * What a solve with hints offers to practice: the first skill you needed a hint for, once you've had its lesson. Null
 * when you haven't, even if a later hint was for one you have.
 */
export function practiceLink(s: SaveV1, g: PlayGame): { t: Technique; href: string; label: string } | null {
  const t = playHintsGiven(g)[0]?.t;
  if (t === undefined) return null;
  const id = T[t]?.id ?? '',
    lesson = s.learn.lessons[id];
  if (!lesson || !learnDone(lesson)) return null;
  const href = lesson.mastered && hasSpot(t) && !spotEnded(s, t) ? spotHref(id) : lessonStepHref(id, 'drill');
  return { t, href, label: `Practice ${nameInText(t)}` };
}
