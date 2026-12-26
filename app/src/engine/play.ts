import { S, SUBSET_SKILLS, logicOrder, techRank } from './curriculum';
import { skillOrder } from './skill-play';
import { spotSeed, symBoard, symmetry } from './spot-stream';
import { emptyNotes, readBoard } from './position';
import {
  apply,
  bit,
  canProveErase,
  candidates,
  cells,
  movesFor,
  peers,
  solutions,
  trace,
  units,
  values,
} from './solver';
import { T, skillName, techLabel } from './lessons';
import { aN, cap, list, numWord, setWords, unitName, unitsOfCell } from './words';
import { areaList, facts } from './facts';
import type { Technique } from './curriculum';
import type { Board, Move, Notes } from './types';
import type { Facts } from './facts';
import type { FeedbackMarks } from './question';

export type PlayLevel = 'easy' | 'medium' | 'hard' | 'expert';
export type PlayPuzzle = [board: string, hardest: Technique, uses: Partial<Record<Technique, number>>];
export type PlayLibrary = Readonly<Record<PlayLevel, readonly Readonly<PlayPuzzle>[]>>;

export async function loadPlayLibrary(): Promise<PlayLibrary> {
  const { playLibrary } = await import('./play-library');
  return playLibrary;
}

export const PLAY_KEYS: readonly PlayLevel[] = ['easy', 'medium', 'hard', 'expert'];
export const PLAY_HINTS = ['Hint', 'Where?', 'Show me', 'Do it'] as const;
const UNDO_LIMIT = 81;
const SAVED_UNDO_LIMIT = 40;
const LOG_SIZED = new Set<Technique>([S.NAKED_SUBSET, S.HIDDEN_SUBSET, S.POINTING]);
export type PlayMode = 'coach' | 'free';
export type MarkMode = 'corner' | 'center';
export type PlayUse = [name: string, technique: Technique, steps: number];
export interface PlayReason {
  cell: number;
  text: string;
  /** the coach put this number in, and had just said why */
  told?: true;
}
export interface PlayData {
  b: Board;
  notes: Notes;
  corner: Notes;
  center: Notes;
  removed: Notes;
  proven: Notes;
  mistakes: number;
  log: (Technique | [Technique, number])[];
  /** the coach's help, step by step; n: a pair's, triple's or pointing move's size (for its name) */
  hints: { t: Technique; tier: number; n?: number }[];
  last: PlayReason | null;
  reasons: Record<number, PlayReason>;
  seen?: string[];
  finished?: number;
  /** the level's best time (seconds) before this puzzle was solved: null with none yet (P3) */
  was?: number | null;
}
export interface PlayGame {
  /** the level, 0 to 3; -1 for any other puzzle */
  L: number;
  /** a puzzle from elsewhere (typed in, sent, the day's): its name in the save (save/extraPuzzles.ts) */
  extra?: string;
  /** the skill this puzzle is for, when it's not a level's */
  skill?: Technique;
  /** its number meant this puzzle when a level had 40, and means another now (playPuzzle). Not saved. */
  held?: true;
  s: number;
  key: string;
  given: Board;
  solution: Board;
  hardest: Technique;
  data: PlayData;
  undo: PlayData[];
  redo: PlayData[];
  selected: number;
  noteMode: boolean;
  markMode: MarkMode | null;
  lastMark: MarkMode;
  mode: PlayMode;
  paused: boolean;
  elapsed: number;
  uses: PlayUse[] | null;
  hint: number;
  shown: Move | null;
  message: string;
  marks: FeedbackMarks;
  placed: number;
  hi?: { cell: number; d: number } | null;
  toast?: string;
  msgKind?: 'hint';
  /** Show mistakes off: the coach is asking before it checks your numbers (A4). Not saved. */
  ask?: 'check';
  /** the numbers the coach has checked (or put in), by square: one that differs since gets asked about. Not saved. */
  checked?: Board;
  /**
   * the second each square's right number went in, -1 for none: the order it was solved in, for the picture that goes
   * with a dare. Not there for a puzzle that already had numbers in before this was kept.
   */
  fills?: number[];
}
export type SavedPlay = Pick<
  PlayGame,
  | 'data'
  | 'undo'
  | 'redo'
  | 'noteMode'
  | 'elapsed'
  | 'uses'
  | 'mode'
  | 'paused'
  | 'markMode'
  | 'lastMark'
  | 'hint'
  | 'fills'
>;
export interface PlayPreferences {
  auto: boolean;
  marks: boolean;
  /** the skills whose names the coach may use (their Watch is done); left out, it names every one (C2) */
  learned?: readonly Technique[];
}
const keeps = (b: readonly number[], given: Board) => given.every((d, i) => !d || b[i] === d);
/**
 * Puzzle number s of level L: the first 40, then the ones in level-puzzles.ts (their own download, fetched only past 40),
 * then all of them again, turned and renumbered. `board`, a saved game's, settles which puzzle a game left open is on:
 * a level used to have only the 40, which came round from number 40, so one that doesn't keep this number's givens is
 * on the puzzle the number meant then (`held`). The first 40 never change their number.
 */
export async function playPuzzle(L: number, s: number, board?: readonly number[]) {
  const key = PLAY_KEYS[L];
  if (!key || !Number.isInteger(L) || !Number.isSafeInteger(s) || s < 0) throw new RangeError('Invalid puzzle');
  const first = (await loadPlayLibrary())[key];
  const read = (puzzle: Readonly<PlayPuzzle> | undefined, asMade = false) => {
    if (!puzzle) throw new RangeError('Missing puzzle');
    const [p, hardest, uses] = puzzle,
      b = readBoard(p);
    return { given: asMade ? b : symBoard(symmetry(spotSeed(L + 1, s + 1, 4099)), b, []).b, hardest, uses };
  };
  const before = () => read(first[s % first.length]);
  if (s < first.length) return before();
  const more = (await import('./level-puzzles')).morePuzzles[key];
  const all = first.length + more.length,
    k = s % all;
  // a new one is already turned and renumbered as it was made: it shows as written the first time round
  const now = k < first.length ? read(first[k]) : read(more[k - first.length], s < all);
  return !board || keeps(board, now.given) ? now : { ...before(), held: true as const };
}
/* eslint-disable @typescript-eslint/no-non-null-assertion, @typescript-eslint/restrict-plus-operands -- Below, Play uses validated puzzle indices and legacy messages. */
/* eslint-disable @typescript-eslint/no-unnecessary-condition -- Older saved games may omit fields added later. */
export async function startPlay(
  L: number,
  s: number,
  mode: PlayMode = 'coach',
  prefs: PlayPreferences = { auto: false, marks: false },
  saved?: SavedPlay,
): Promise<PlayGame> {
  const { given, hardest, ...was } = await playPuzzle(L, s, saved?.data.b);
  const held = 'held' in was ? { held: was.held } : {};
  return openGame({ L, s, key: 'play:' + L + ':' + s, given, hardest, ...held }, mode, prefs, saved);
}
/**
 * Start over: what the save should keep. null drops the game, and its number opens this same puzzle again; a held one is
 * kept, blank, or its number would open the other.
 */
export const startedOver = ({ L, s, key, given, hardest, held }: PlayGame, mode: PlayMode): SavedPlay | null =>
  held ? savePlay(openGame({ L, s, key, given, hardest, held }, mode, { auto: false, marks: false })) : null;
/** A skill's own puzzle (skill-play.ts): the coach tries the skills taught up to it first. */
export const startSkillPlay = (
  skill: Technique,
  given: Board,
  mode: PlayMode = 'coach',
  prefs: PlayPreferences = { auto: false, marks: false },
  saved?: SavedPlay,
): PlayGame => openGame({ L: -1, s: 0, key: 'play:skill', given, hardest: skill, skill }, mode, prefs, saved);
/** A puzzle from elsewhere, checked already (extra-play.ts). */
export const startExtraPlay = (
  extra: string,
  { given, solution }: { given: Board; solution: Board },
  mode: PlayMode = 'coach',
  prefs: PlayPreferences = { auto: false, marks: false },
  saved?: SavedPlay,
): PlayGame =>
  openGame({ L: -1, s: 0, key: 'play:' + extra, given, hardest: S.NAKED_SINGLE, extra }, mode, prefs, saved, solution);
/** The skills the coach tries on this puzzle, in order. */
const orderOf = (g: Pick<PlayGame, 'skill'>) => (g.skill === undefined ? logicOrder : skillOrder(g.skill));

function openGame(
  puzzle: Pick<PlayGame, 'L' | 's' | 'key' | 'given' | 'hardest' | 'skill' | 'extra' | 'held'>,
  mode: PlayMode,
  prefs: PlayPreferences,
  saved?: SavedPlay,
  solution?: Board,
): PlayGame {
  const { given } = puzzle;
  const g: PlayGame = {
    ...puzzle,
    solution: solution ? [...solution] : solutions(given, 1)[0]!,
    data: {
      b: [...given],
      notes: emptyNotes(),
      corner: emptyNotes(),
      center: emptyNotes(),
      removed: emptyNotes(),
      proven: emptyNotes(),
      mistakes: 0,
      log: [],
      hints: [],
      last: null,
      reasons: {},
    },
    undo: [],
    redo: [],
    selected: -1,
    noteMode: false,
    markMode: null,
    lastMark: 'center',
    mode,
    paused: false,
    elapsed: 0,
    uses: null,
    hint: 0,
    shown: null,
    message: '',
    marks: {},
    placed: -1,
  };
  if (saved) {
    const copy = structuredClone(saved),
      data = repairPlayData(copy.data, given, g.solution);
    if (data) {
      Object.assign(g, copy, {
        data,
        undo: (copy.undo ?? []).flatMap((d) => repairPlayData(d, given, g.solution) ?? []),
        redo: (copy.redo ?? []).flatMap((d) => repairPlayData(d, given, g.solution) ?? []),
        mode: copy.mode ?? (data.hints.length ? 'coach' : mode),
      });
      if (!data.finished && Number.isInteger(g.hint) && g.hint > 0 && g.hint < 4) {
        g.shown = available(g)[0] ?? null;
        if (g.shown) showPlayHint(g, prefs);
        else g.hint = 0;
      } else g.hint = 0;
    }
  }
  keepFills(g);
  return g;
}
/** The fill times follow the board: a right number keeps its own, one that's gone loses it, and a new one gets now. */
function keepFills(g: PlayGame) {
  const { given, solution, fills } = g,
    { b } = g.data;
  if (!fills) {
    // numbers from before this was kept have no time, so this puzzle has none at all
    if (b.every((n, i) => n === given[i])) g.fills = b.map(() => -1);
    return;
  }
  const now = Math.max(0, Math.floor(g.elapsed / 1000));
  g.fills = b.map((n, i) => (given[i] || n !== solution[i] ? -1 : fills[i]! < 0 ? now : fills[i]!));
}
/**
 * What the coach has ruled out, less any mark on a right number: a damaged save can have one, and the coach would build
 * on it and put in a wrong number. The same array when there's none.
 */
export const soundMarks = (marks: Notes, solution: Board): Notes =>
  marks.some((m, i) => m & bit(solution[i]!)) ? marks.map((m, i) => m & ~bit(solution[i]!)) : marks;
function repairPlayData(d: PlayData, given: Board, solution: Board): PlayData | null {
  if (
    !d ||
    !Array.isArray(d.b) ||
    d.b.length !== 81 ||
    !d.b.every((n, i) => Number.isInteger(n) && n >= 0 && n <= 9 && (!given[i] || n === given[i]))
  )
    return null;
  for (const k of ['notes', 'corner', 'center', 'removed', 'proven'] as const) {
    const a = d[k];
    if (!Array.isArray(a) || a.length !== 81 || !a.every((n) => Number.isInteger(n) && n >= 0 && n < 1024))
      d[k] = emptyNotes();
  }
  d.removed = soundMarks(d.removed, solution);
  d.proven = soundMarks(d.proven, solution);
  d.mistakes = Number.isInteger(d.mistakes) && d.mistakes >= 0 ? d.mistakes : 0;
  d.log = Array.isArray(d.log)
    ? d.log.filter((e) => Number.isInteger(e) || (Array.isArray(e) && Number.isInteger(e[0])))
    : [];
  d.hints = Array.isArray(d.hints) ? d.hints.filter((h) => h && Number.isInteger(h.tier)) : [];
  if (d.seen !== undefined && !Array.isArray(d.seen)) delete d.seen;
  if (d.was !== undefined && d.was !== null && !(Number.isInteger(d.was) && d.was > 0)) delete d.was;
  const why = (r: PlayReason | null) => r && Number.isInteger(r.cell) && typeof r.text === 'string';
  d.reasons =
    d.reasons && typeof d.reasons === 'object' && !Array.isArray(d.reasons)
      ? Object.fromEntries(Object.entries(d.reasons).filter(([, r]) => why(r)))
      : {};
  if (!why(d.last)) d.last = null;
  return d;
}
/* eslint-enable @typescript-eslint/no-unnecessary-condition */
export function savePlay(g: PlayGame): SavedPlay {
  const { data, undo, redo, noteMode, markMode, lastMark, elapsed, uses, mode, paused, hint, fills } = g;
  return {
    data,
    undo: undo.slice(-SAVED_UNDO_LIMIT),
    redo: redo.slice(-SAVED_UNDO_LIMIT),
    noteMode,
    markMode,
    lastMark,
    elapsed,
    uses,
    mode,
    paused,
    hint,
    ...(fills ? { fills } : {}),
  };
}
export const validBoard = (b: Board) => !b.some((n, i) => n && peers[i]!.some((j) => b[j] === n));
export const logicalNotes = (g: Pick<PlayGame, 'data'>, b = g.data.b) =>
  candidates(b).map((m, i) => m & ~g.data.removed[i]!);
export function available(g: PlayGame): Move[] {
  const b = g.data.b,
    m = logicalNotes(g);
  if (!validBoard(b) || b.some((n, i) => !n && !m[i])) return [];
  for (const t of orderOf(g)) {
    const mv = movesFor(b, m, t)[0];
    if (mv) return [mv];
  }
  return [];
}
export function wrongEntries(g: PlayGame) {
  return cells.filter((i) => g.data.b[i] && !g.given[i] && g.data.b[i] !== g.solution[i]);
}
/**
 * Your numbers the coach hasn't checked yet: put in since the last check, whether right or wrong (A4). It looks at
 * what you did, never at the answer, so asking about them gives nothing away.
 */
export const uncheckedEntries = (g: PlayGame) =>
  cells.filter((i) => g.data.b[i] && !g.given[i] && g.data.b[i] !== g.checked?.[i]);
export const playHintCount = (g: { data: Pick<PlayGame['data'], 'hints'> }) =>
  g.data.hints.filter((h) => h.tier === 1).length;
/**
 * The coach's reason for the selected number (a right one you put in), worked out from the board as it is now with
 * the player's skills as they are now. A reason kept in the save (from when the number went in, or from an older
 * version, or brought back by Undo) is never shown: it may lean on a number since changed (A7), name a pattern not
 * yet learned (C2), or be an older version's long or wrong line (Codex #3).
 */
export function playWhy(g: PlayGame, prefs: PlayPreferences = { auto: false, marks: false }): PlayReason | null {
  const i = g.selected,
    n = g.data.b[i];
  if (g.mode !== 'coach' || g.data.finished || g.paused || i < 0 || g.given[i] || !n || n !== g.solution[i])
    return null;
  return { cell: i, text: rationale(g, i, n, prefs)?.text ?? NOT_FORCED };
}
const NOT_FORCED =
  'This one wasn’t forced by any skill from the position before it. It may still be right, but you couldn’t have proved it yet.';
export function playUses(given: Board): PlayUse[] | null {
  const tr = trace(given);
  if (!tr.done) return null;
  const out = new Map<string, PlayUse>();
  for (const mv of tr.steps) {
    const k = skillName(mv.t, 'play', mv.key.length)!,
      e = out.get(k) ?? [k, mv.t, 0];
    e[2]++;
    out.set(k, e);
  }
  return [...out.values()].sort((a, b) => techRank[b[1]]! - techRank[a[1]]! || b[2] - a[2]);
}
/** A hint's technique as the Solved card names it: "scanning", "pointing pair", "naked pair", "X-Wing". */
export const hintName = (t: Technique, n?: number): string =>
  t === S.SCAN ? 'scanning' : (skillName(t, 'move', n) ?? T[t]?.name ?? '');
/** The coach's hints in a game (each Hint pressed), named, each name once, in the order they came (P2). */
export function playHintsGiven(g: PlayGame): { t: Technique; name: string }[] {
  const out = new Map<string, Technique>();
  for (const h of g.data.hints) if (h.tier === 1) out.set(hintName(h.t, h.n), h.t);
  return [...out].map(([name, t]) => ({ t, name }));
}
function logMove(s: PlayData, mv: Pick<Move, 't'> & Partial<Move>) {
  if (mv.key && !mv.put) {
    const sig = mv.t + ':' + mv.key.join(',') + ':' + mv.cut!.map((c) => c.join('.')).join(',');
    s.seen ??= [];
    if (s.seen.includes(sig)) return;
    s.seen.push(sig);
  }
  s.log.push(LOG_SIZED.has(mv.t) && mv.key ? [mv.t, mv.key.length] : mv.t);
}
/** Patterns whose reasons use their own words (pivot, wing, roof, strong link): plain words until they're learned. */
const OWN_WORDS = new Set<Technique>([S.SKYSCRAPER, S.KITE, S.ER, S.COLORING, S.XYWING, S.WWING, S.XYZWING]);
const knows = (t: Technique, prefs: PlayPreferences) => !prefs.learned || prefs.learned.includes(t);
function coachWhy(g: PlayGame, mv: Move, f: Facts, prefs: PlayPreferences, b = g.data.b) {
  // a pattern from a later lesson: what it does, on the board, without words the player hasn't met (C2)
  if (OWN_WORDS.has(mv.t) && !knows(mv.t, prefs)) {
    const ns = [...new Set(mv.cut.map((c) => c[1]))];
    return (
      'The marked squares rule out the crossed-out ' + list(ns.map((n) => n + 's')) + '. A later lesson shows why.'
    );
  }
  if (mv.t === S.COLORING) f = { ...f, why: setWords(f.why) };
  if (!prefs.marks && prefs.auto) return f.why;
  const m = logicalNotes(g, b),
    own = g.data.notes,
    area = new Set([...mv.key, ...mv.cut.map((c) => c[0]), ...(mv.put ? [mv.put[0]] : [])]);
  f.focus.forEach((u) => units[u]?.forEach((i) => area.add(i)));
  const full = !prefs.marks && [...area].every((i) => b[i] || (own[i]! & m[i]!) === m[i]);
  if (full) return f.why;
  const n = f.digit;
  if (mv.t === S.NAKED_SINGLE)
    return f.whyDigits ?? 'This square’s row, column and box already use every number except ' + n + '.';
  if (mv.t === S.HIDDEN_SINGLE)
    return (
      cap(unitName(f.focus[0]!)) +
      ' needs ' +
      aN(n) +
      ', and this is the only square in it that can still take one. So the ' +
      n +
      ' goes here.'
    );
  return f.why
    .replace(/any other notes in them can be erased/, 'no other number can go in them')
    .replace(/\bnotes\b/g, 'possible numbers')
    .replace(/\bnote\b/g, 'possible number');
}
/** When proving n at i takes more than one step first, the coach says so instead of reading out a chain (B3). */
export const longWhy = (n: number) =>
  'There’s no short reason for this ' + n + ' yet: proving it from here takes several steps.';
/** A pattern's name in the coach's words once its lesson's Watch is done, else plain words (C2). */
export const namedMove = (mv: Move, prefs: PlayPreferences) =>
  knows(mv.t, prefs) ? aN(techLabel(mv)) : 'a pattern in the notes';
/**
 * "First, one move: then a single", in words alone (Codex #4). The Why marks nothing on the board, so it names the
 * pattern's area instead of pointing at "these squares", and the move is one the coach worked out, not one played,
 * so the single says what the move leaves, never "an earlier move erased".
 */
function oneStepWhy(cut: Move, place: Move, i: number, n: number, b: Board, m: Notes, prefs: PlayPreferences) {
  // a naked or hidden group can be in a box and a line at once: the one it's a group in, that has what goes here
  const goes = cut.cut.filter(([j, d]) =>
    place.t === S.NAKED_SINGLE ? j === i : d === n && units[facts(place, b, m).focus[0]!]!.includes(j),
  );
  const shared = SUBSET_SKILLS.has(cut.t)
    ? (facts(cut, b, m).focus.find((u) => goes.every(([j]) => units[u]!.includes(j))) ?? -1)
    : units.findIndex((u) => cut.key.every((k) => u.includes(k)));
  const pattern = (U: number) => namedMove(cut, prefs) + (shared < 0 || shared === U ? '' : ' in ' + unitName(shared));
  // a single by area: the move took n from the other squares of the area where this one is now its only place
  if (place.t !== S.NAKED_SINGLE) {
    const U = facts(place, b, m).focus[0]!;
    return (
      'First, ' +
      pattern(U) +
      ' rules out ' +
      n +
      ' from other squares in ' +
      unitName(U) +
      '. That leaves this as the only square there that can take ' +
      aN(n) +
      '.'
    );
  }
  // a single in the square: the move took this square's other numbers
  const here = [...new Set(cut.cut.filter(([j]) => j === i).map(([, d]) => d))].sort((x, y) => x - y);
  return (
    'First, ' +
    pattern(-1) +
    ' rules out ' +
    list(here) +
    ' in this square. That leaves ' +
    n +
    ' as the only number that fits here.'
  );
}
/**
 * Why n goes at i: from the board as it is now, with that square empty and any wrong numbers lifted (a proof never
 * leans on a mistake, A7). One short reason or none (B3): the single itself, or one move that makes it a single.
 * Longer than that, it says there's no short reason (the moves are still found, for the game's log).
 */
function rationale(g: PlayGame, i: number, n: number, prefs: PlayPreferences) {
  const b = g.data.b.map((d, j) => (j === i || (d && !g.given[j] && d !== g.solution[j]) ? 0 : d)),
    m0 = logicalNotes(g, b);
  if (!validBoard(b)) return null;
  const single = (bb: Board, mm: Notes) =>
    [...movesFor(bb, mm, S.NAKED_SINGLE), ...movesFor(bb, mm, S.HIDDEN_SINGLE)].find(
      (x) => x.put![0] === i && x.put![1] === n,
    );
  const why = (x: Move, mm: Notes) => coachWhy(g, x, facts(x, b, mm), prefs, b);
  const direct = single(b, m0);
  if (direct) return { t: direct.t, text: why(direct, m0), cuts: [] as Move[] };
  // one move first: one that takes a note from this square, or this number from one of its rows, columns or boxes
  const near = new Set(unitsOfCell(i).flatMap((u) => units[u]!));
  for (const t of orderOf(g).slice(2))
    for (const cut of movesFor(b, m0, t)) {
      if (!cut.cut.some(([j, d]) => j === i || (d === n && near.has(j)))) continue;
      const m = [...m0];
      apply([...b], m, cut);
      const place = single(b, m);
      if (place) return { t: place.t, text: oneStepWhy(cut, place, i, n, b, m, prefs), cuts: [cut] };
    }
  // longer: the moves in order, as far as it takes
  const m = [...m0],
    bb = [...b],
    cuts: Move[] = [];
  for (let k = 0; k < 40; k++) {
    const place = single(bb, m);
    if (place) return { t: place.t, text: longWhy(n), cuts };
    const cut = orderOf(g)
      .slice(2)
      .map((t) => movesFor(bb, m, t)[0])
      .find(Boolean);
    if (!cut) break;
    cuts.push(cut);
    apply(bb, m, cut);
  }
  return null;
}
// History entries are immutable snapshots. Copy the stacks, and clone only the live state.
function copyForMove({ undo, redo, ...live }: PlayGame): PlayGame {
  return { ...structuredClone(live), undo: [...undo], redo: [...redo] };
}

function editGame(g: PlayGame, now: number, change: (s: PlayData) => void) {
  g.undo.push(structuredClone(g.data));
  if (g.undo.length > UNDO_LIMIT) g.undo.shift();
  g.redo = [];
  g.placed = -1;
  change(g.data);
  keepFills(g);
  g.hint = 0;
  g.shown = null;
  g.message = '';
  g.marks = {};
  delete g.ask;
  if (g.data.b.every((n, i) => n === g.solution[i]) && !g.data.finished) {
    g.data.finished = now;
    g.selected = -1;
    g.uses = playUses(g.given);
  }
}
/**
 * `hideMistakes` (Show mistakes off): it doesn't work out why the number is right. That's quick for a right one and
 * slow for a wrong one, so the wait would tell; playWhy works it out when asked.
 */
export function playEnter(
  game: PlayGame,
  n: number,
  prefs: PlayPreferences,
  now: number,
  hideMistakes = false,
): PlayGame {
  const g = copyForMove(game),
    i = g.selected,
    auto = prefs.auto && !prefs.marks,
    marks = prefs.marks;
  delete g.toast;
  // nothing placed yet: a key that does nothing (on a given, say) mustn't replay the last number's "9 placed" (B14)
  g.placed = -1;
  if (i < 0 || g.given[i] || g.data.finished || g.paused) return g;
  const b = g.data.b;
  if (n && marks && g.markMode) {
    if (b[i]) return g;
    const k = g.markMode;
    editGame(g, now, (s) => {
      s[k][i]! ^= bit(n);
    });
    g.hi = { cell: i, d: n };
    return g;
  }
  if (n && g.noteMode && !marks) {
    if (b[i]) return g;
    const present = Boolean((auto ? logicalNotes(g) : g.data.notes)[i]! & bit(n));
    if (auto) {
      const proof: Move[] = [];
      const logical =
        present &&
        (!!(g.data.proven[i]! & bit(n)) ||
          (available(g).length > 0 && canProveErase(b, logicalNotes(g), i, n, (mv) => proof.push(mv))));
      g.hi = { cell: i, d: n };
      if (!logical) {
        g.toast = 'No pattern rules that note out yet.';
        return g;
      }
      editGame(g, now, (s) => {
        s.removed[i]! |= bit(n);
        for (const [j, e] of proof[0]?.cut ?? []) s.proven[j]! |= bit(e);
        s.proven[i]! &= ~bit(n);
      });
      return g;
    }
    editGame(g, now, (s) => {
      if (present) s.notes[i]! &= ~bit(n);
      else s.notes[i]! |= bit(n);
    });
    g.hi = { cell: i, d: n };
    return g;
  }
  if (n && b[i] === n) n = 0;
  if ((n && b[i] === n) || (!n && !b[i] && (auto || !(marks ? g.data.corner[i] || g.data.center[i] : g.data.notes[i]))))
    return g;
  const prior = b[i]!;
  let why: ReturnType<typeof rationale> = null;
  if (n && !hideMistakes) {
    b[i] = 0;
    why = rationale(g, i, n, prefs);
    b[i] = prior;
  }
  editGame(g, now, (s) => {
    if (prior) {
      s.removed.fill(0);
      s.proven.fill(0);
      // a number taken out or changed: any other number's reason may have leant on it, so those are worked out
      // again when asked (A7)
      s.reasons = {};
    }
    s.b[i] = n;
    s.notes[i] = 0;
    if (n || marks) {
      s.corner[i] = 0;
      s.center[i] = 0;
    }
    if (n) {
      for (const j of peers[i]!) {
        s.notes[j]! &= ~bit(n);
        s.corner[j]! &= ~bit(n);
        s.center[j]! &= ~bit(n);
      }
      if (why) {
        why.cuts.forEach((c) => {
          logMove(s, c);
        });
        logMove(s, { t: why.t });
      }
      if (n !== g.solution[i]) s.mistakes++;
    }
    s.last = n
      ? {
          cell: i,
          text: why?.text || NOT_FORCED,
        }
      : null;
    if (s.last) s.reasons[i] = s.last;
    else Reflect.deleteProperty(s.reasons, i);
  });
  g.placed = n ? i : -1;
  g.hi = null;
  return g;
}
// The coach's first rung is in plain words; the second names the technique (audit C17: "Look for a naked single." was
// the first thing a player who just wants to play heard).
export const coachLook = (mv: Move) =>
  mv.t === S.NAKED_SINGLE
    ? 'One square here can only be one number. Find it?'
    : mv.put
      ? 'One number has only one place left in a row, column or box. Find it?'
      : 'Some notes here can go. A pattern in the notes shows which. Find it?';
/**
 * The second rung: the move's name once its lesson's Watch is done, else what it does in plain words (C2), and
 * where (outlined on the board).
 */
function coachWhere(mv: Move, f: Facts, prefs: PlayPreferences) {
  const where = 'Look in ' + areaList(f.focus);
  if (knows(mv.t, prefs))
    return (
      'It’s ' +
      aN(techLabel(mv)) +
      '. ' +
      (mv.t === S.COLORING
        ? 'Try the ' + f.digit + 's. Follow their strong links through the outlined areas.'
        : where + '.')
    );
  if (mv.t === S.NAKED_SINGLE) return where + '. One square there has only one number left that fits.';
  if (mv.put) return where + '. One number has only one square left there.';
  if (mv.t === S.COLORING)
    return 'Try the ' + f.digit + 's in the outlined areas. How their notes link up rules some out.';
  return where + '. A pattern in the notes there rules some notes out.';
}
function showPlayHint(g: PlayGame, prefs: PlayPreferences) {
  const mv = g.shown!,
    f = facts(mv, g.data.b, logicalNotes(g));
  g.msgKind = 'hint';
  g.message = g.hint === 1 ? coachLook(mv) : g.hint === 2 ? coachWhere(mv, f, prefs) : coachWhy(g, mv, f, prefs);
  // the first hint lights where to look (C6: "here" points at something); Where? outlines it and names it
  g.marks =
    g.hint === 1
      ? { tint: f.focus }
      : g.hint === 2
        ? { outline: f.focus }
        : g.hint === 3
          ? {
              key: mv.key,
              red: mv.cut.map((c) => c.join(':')),
              answer: mv.put && !mv.key.includes(mv.put[0]) ? [mv.put[0]] : [],
              outline: f.focus,
            }
          : {};
}
export const CHECK_ASK = 'Check your numbers? This shows which ones are wrong.';
const CHECK_HELP = { t: S.SCAN, tier: 0 } as const;
/** What a board says about the `n` numbers it shows as wrong. */
export const notRight = (n: number) =>
  cap(n === 1 ? 'one of your numbers isn’t right.' : numWord(n) + ' of your numbers aren’t right.');
function wrongLine(g: PlayGame, wrong: number[]) {
  g.message = `${notRight(wrong.length)} Fix ${wrong.length === 1 ? 'it' : 'them'} and the coach can help again.`;
  g.marks = { bad: wrong };
}
/**
 * The next rung of the coach's ladder. With Show mistakes off (hideMistakes) and numbers in that the coach hasn't
 * checked, it asks first ("Check your numbers?") and checks nothing: a right number and a wrong one get the same
 * question (A4). playCheck is the Yes.
 */
export function playHint(game: PlayGame, prefs: PlayPreferences, now: number, hideMistakes = false) {
  if (game.mode !== 'coach' || game.data.finished || game.paused) return game;
  if (game.ask) return playCheck(game, prefs, now);
  const g = copyForMove(game);
  g.msgKind = 'hint';
  if (hideMistakes && g.hint === 0 && uncheckedEntries(g).length) {
    g.ask = 'check';
    g.message = CHECK_ASK;
    g.marks = {};
    return g;
  }
  const wrong = wrongEntries(g);
  if (wrong.length) {
    wrongLine(g, wrong);
    return g;
  }
  return nextRung(g, prefs, now);
}
/**
 * Yes to "Check your numbers?": wrong ones show and the coach waits for them; all right, and the hint goes on.
 * Either way the check is help, so the solve sets no best (tier 0, as the Show mistakes warning).
 */
export function playCheck(game: PlayGame, prefs: PlayPreferences, now: number) {
  if (game.ask !== 'check' || game.data.finished || game.paused) return game;
  const g = copyForMove(game);
  delete g.ask;
  g.msgKind = 'hint';
  if (!g.data.hints.some((h) => h.tier === 0)) g.data.hints.push({ ...CHECK_HELP });
  const wrong = wrongEntries(g);
  g.checked = g.data.b.map((n, i) => (wrong.includes(i) ? 0 : n));
  if (wrong.length) {
    wrongLine(g, wrong);
    return g;
  }
  const next = nextRung(g, prefs, now);
  next.message = 'All your numbers are right. ' + next.message;
  return next;
}
/** No to "Check your numbers?": nothing checked, nothing said. */
export function playNoCheck(game: PlayGame) {
  if (game.ask !== 'check') return game;
  const g = copyForMove(game);
  delete g.ask;
  delete g.msgKind;
  g.message = '';
  g.marks = {};
  return g;
}
export const NO_STEP = 'The coach can’t explain the next step. “Do it” puts in a number.';
/** No skill the coach has finds a step (a puzzle typed in or sent can be like that): it says so, then puts a number in. */
function unexplained(g: PlayGame, now: number) {
  if (g.hint !== 3) {
    g.hint = 3;
    g.data.hints.push({ t: S.SCAN, tier: 1 });
    g.message = NO_STEP;
    g.marks = {};
    return g;
  }
  const m = logicalNotes(g);
  const i = cells.filter((j) => !g.data.b[j]).sort((a, b) => values(m[a]!).length - values(m[b]!).length)[0];
  if (i === undefined) return g;
  const n = g.solution[i]!;
  editGame(g, now, (s) => {
    writeIn(s, i, n);
    s.hints.push({ t: S.SCAN, tier: 4 });
  });
  landed(g, i, n);
  return g;
}
/** The coach's number goes in, and its notes go from the squares that see it. */
function writeIn(s: PlayData, i: number, n: number) {
  s.b[i] = n;
  s.notes[i] = s.corner[i] = s.center[i] = 0;
  for (const j of peers[i]!) {
    s.notes[j]! &= ~bit(n);
    s.corner[j]! &= ~bit(n);
    s.center[j]! &= ~bit(n);
  }
}
/** Its square is the one picked, and it needs no check. */
function landed(g: PlayGame, i: number, n: number) {
  if (!g.data.finished) g.selected = i;
  g.placed = i;
  (g.checked ??= emptyNotes())[i] = n;
}
function nextRung(g: PlayGame, prefs: PlayPreferences, now: number) {
  g.shown ??= available(g)[0] ?? null;
  if (!g.shown) return unexplained(g, now);
  const mv = g.shown;
  if (g.hint === 3) {
    const why = coachWhy(g, mv, facts(mv, g.data.b, logicalNotes(g)), prefs);
    editGame(g, now, (s) => {
      if (mv.put) {
        const [i, n] = mv.put;
        writeIn(s, i, n);
        s.reasons[i] = { cell: i, text: why, told: true };
      }
      // the ruled-out number goes from every kind of note: full notes, and corner and center notes (A8)
      for (const [i, n] of mv.cut) {
        s.removed[i]! |= bit(n);
        s.notes[i]! &= ~bit(n);
        s.corner[i]! &= ~bit(n);
        s.center[i]! &= ~bit(n);
      }
      logMove(s, mv);
      s.hints.push({ t: mv.t, tier: 4 });
    });
    if (mv.put) landed(g, ...mv.put);
    return g;
  }
  g.hint++;
  g.data.hints.push(LOG_SIZED.has(mv.t) ? { t: mv.t, tier: g.hint, n: mv.key.length } : { t: mv.t, tier: g.hint });
  showPlayHint(g, prefs);
  return g;
}
export function playHistory(game: PlayGame, direction: 'undo' | 'redo') {
  if (game.data.finished || game.paused || !game[direction].length) return game;
  const g = copyForMove(game);
  g[direction === 'undo' ? 'redo' : 'undo'].push(g.data);
  const { mistakes, hints } = g.data;
  g.data = structuredClone(g[direction].pop()!);
  Object.assign(g.data, { mistakes, hints });
  keepFills(g);
  g.hint = 0;
  g.shown = null;
  g.message = '';
  g.marks = {};
  g.placed = -1;
  g.hi = null;
  delete g.ask;
  return g;
}
