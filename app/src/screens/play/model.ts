// Play's pure helpers: save recipes (as the live app's js/play.js changes progress.play and progress.sessions), what
// the board shows (notes, wrong squares, the coach's marks), and the numbers the screens print. No React here.
import {
  S,
  T,
  hasSpot,
  learnDone,
  logicalNotes,
  peers,
  units,
  values,
  type MarkMode,
  type PlayGame,
  type PlayPreferences,
  type SavedPlay,
  type Technique,
} from '../../engine';
import { playGameKey, type PlayGameSave, type PlayMode, type Recipe, type SaveV1, type Settings } from '../../save';
import type { CellMark } from '../../ui/board/boardLogic';
import { spotEnded, upNext } from '../learn/model';
import { lessonHref, lessonStepHref, spotHref } from '../links';

export const LEVELS = [
  { name: 'Easy', sub: 'Scanning and singles', article: 'an' },
  { name: 'Medium', sub: 'Pairs and pointing', article: 'a' },
  { name: 'Hard', sub: 'X-Wings and more', article: 'a' },
  { name: 'Expert', sub: 'Everything', article: 'an' },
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
export const autoOn = (s: Settings): boolean => s.autoNotes && s.noteStyle !== 'marks';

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

/** "about 40% done" (to the nearest 10), or "just started". */
export function doneWords(filled: number, total: number): string {
  if (!total || !filled) return 'just started';
  const pct = Math.max(10, Math.min(90, Math.round((filled / total) * 10) * 10));
  return 'about ' + String(pct) + '% done';
}

export const ordinal = (n: number): string => {
  const t = n % 100;
  return String(n) + (t >= 11 && t <= 13 ? 'th' : (['th', 'st', 'nd', 'rd'][n % 10] ?? 'th'));
};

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
 * Wrong squares (the live playHtml's bad list): with Show mistakes on, digits that aren't the solution's; with it
 * off, only digits that clash with another in their row, column or box (anyone can see those). A hint that points
 * at wrong digits shows them too.
 */
export function wrongSquares(g: PlayGame, showMistakes: boolean): Set<number> {
  const { b } = g.data;
  const out = new Set<number>();
  b.forEach((n, i) => {
    if (!n || g.given[i]) return;
    if (showMistakes ? n !== g.solution[i] : (peers[i] ?? []).some((j) => b[j] === n)) out.add(i);
  });
  if (!g.data.finished) for (const i of g.marks.bad ?? []) out.add(i);
  return out;
}

/**
 * A Hint that points out a wrong number is help too: the solve can't set a best (Codex C3). (With Show mistakes off
 * the coach asks first, and its check counts the same way: engine playCheck, A4.) Kept with the game's
 * hints (so it survives Undo, a reload and a backup) as tier 0, which names no skill and counts as no coach hint.
 */
export function countWarning(g: PlayGame): PlayGame {
  if (!g.marks.bad?.length || g.data.hints.some((h) => h.tier === 0)) return g;
  return { ...g, data: { ...g.data, hints: [...g.data.hints, { t: S.SCAN, tier: 0 }] } };
}

/** The coach's marks on the board: the outlined areas, the pattern's key squares, the answer, the notes it cuts. */
export function coachMarks(g: PlayGame): Partial<Record<number, CellMark[]>> {
  const M = g.marks,
    out: Partial<Record<number, CellMark[]>> = {};
  if (g.data.finished) return out;
  const add = (i: number, m: CellMark) => {
    const list = (out[i] ??= []);
    if (!list.includes(m)) list.push(m);
  };
  for (const u of [...(M.outline ?? []), ...(M.tint ?? [])]) for (const i of units[u] ?? []) add(i, 'area');
  for (const i of M.key ?? []) if (i !== undefined) add(i, 'key');
  for (const id of (M as { red?: string[] }).red ?? []) add(Number(id.split(':')[0]), 'ruledout');
  for (const i of (M as { answer?: number[] }).answer ?? []) add(i, 'answer');
  return out;
}

/** While the coach's marks show, the selection's tints step aside so the pattern stands out (live quietSel). */
export const coachQuiet = (g: PlayGame): boolean => {
  const M = g.marks as { key?: unknown[]; answer?: unknown[]; outline?: unknown[]; tint?: unknown[] };
  return !!(M.key?.length || M.answer?.length || M.outline?.length || M.tint?.length);
};

/** Erase has something to take out (the live canErase). */
export function canErase(g: PlayGame, prefs: PlayPreferences): boolean {
  const i = g.selected;
  if (i < 0 || g.given[i]) return false;
  const auto = prefs.auto && !prefs.marks;
  if (g.data.b[i]) return true;
  if (auto) return false;
  return prefs.marks ? !!(g.data.corner[i] || g.data.center[i]) : !!g.data.notes[i];
}

/** The note mode as the tool row shows it. */
export const toolMode = (g: PlayGame, prefs: PlayPreferences): 'off' | 'notes' | MarkMode =>
  prefs.marks ? (g.markMode ?? 'off') : g.noteMode ? 'notes' : 'off';

/** Digits shown as a mark in the selected square, to light the matching digits after writing a note. */
export const noteDigit = (g: PlayGame): number =>
  g.selected >= 0 && g.hi?.cell === g.selected ? g.hi.d : (g.data.b[g.selected] ?? 0);

// ---------------------------------------------------------------- the paused card's tip

/** One tip per difficulty, each about a skill that level needs. */
export const PAUSE_TIPS = [
  { t: S.HIDDEN_SINGLE, text: 'Boxes are the easiest place to spot hidden singles.' },
  {
    t: S.NAKED_SUBSET,
    text: 'Two squares in an area with the same two notes? Those numbers can’t go anywhere else in it.',
  },
  { t: S.STRONG, text: 'Pick one number and look at its notes across the whole board. Patterns show up faster.' },
  { t: S.XYWING, text: 'Look for a square with just two notes. Wings start there.' },
] as const;

/**
 * The paused card's tip: this level's, or the hardest one before it, and only about a skill the player has learned
 * (R17: an easy puzzle's tip taught hidden singles to a player with none learned). Empty when none is learned.
 */
export function pauseTip(level: number, lessons: SaveV1['learn']['lessons']): string {
  for (let k = Math.min(level, PAUSE_TIPS.length - 1); k >= 0; k--) {
    const tip = PAUSE_TIPS[k];
    if (tip && lessons[T[tip.t]?.id ?? '']?.mastered) return tip.text;
  }
  return '';
}

/**
 * Where "You needed a hint for" leads (C1): Spot practice only for a skill already mastered whose Spot practice hasn't
 * ended; with no drill left (none, or Spot ended: R4-C8, it opened the "that's enough" card), the lesson's Watch again.
 * A skill not taught yet points at the player's next lesson instead (that skill's, when it's the next one), never at
 * drills.
 */
export function stuckLink(s: SaveV1, t: Technique): { href: string; line: string } {
  const id = T[t]?.id ?? '';
  if (s.learn.lessons[id]?.mastered)
    return hasSpot(t) && !spotEnded(s, t)
      ? { href: spotHref(id), line: 'Practice what you got stuck on' }
      : { href: lessonStepHref(id, 'learn'), line: 'Look at the lesson again' };
  const next = upNext(s);
  if (next === t) return { href: lessonHref(id), line: 'Your next lesson' };
  return { href: lessonHref(T[next]?.id ?? ''), line: `Comes later. Your next lesson: ${T[next]?.name ?? ''}` };
}
