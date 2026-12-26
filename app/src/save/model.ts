// The new app's save (SaveV1): defaults, reading a stored one safely, and converting to and from the live app's
// shape (LegacyStored), which backup codes carry and which the live key holds.
import { LESSON_IDS, PLAY_LEVELS } from './ids';
import { freshLegacy, sanitizeLegacy } from './legacy';
import type {
  ImportSource,
  LegacyPrefs,
  LegacyStored,
  PlayBoardSave,
  PlayGameSave,
  PlayMode,
  SaveMeta,
  SaveV1,
  Settings,
  Stats,
  ThemePref,
} from './types';

export const SCHEMA = 1;

export const DEFAULT_SETTINGS: Readonly<Settings> = Object.freeze({
  theme: 'auto',
  sound: false,
  haptics: true,
  motion: true,
  showMistakes: true,
  colorBlindShapes: false,
  autoNotes: false,
  showTimer: true,
  highlightMatching: true,
  highlightPeers: true,
  noteStyle: 'full',
  textSize: 'default',
});

type Obj = Record<string, unknown>;
export const isPlain = (x: unknown): x is Obj => typeof x === 'object' && x !== null && !Array.isArray(x);

export const parseThemePref = (value: unknown): ThemePref =>
  value === 'light' || value === 'dark' || value === 'auto' ? value : 'auto';

/** Settings from anything: each one that isn't the right kind falls back to its default. */
export function sanitizeSettings(raw: unknown): Settings {
  const s: Settings = { ...DEFAULT_SETTINGS };
  if (!isPlain(raw)) return s;
  s.theme = parseThemePref(raw.theme);
  for (const k of [
    'sound',
    'haptics',
    'motion',
    'showMistakes',
    'colorBlindShapes',
    'autoNotes',
    'showTimer',
    'highlightMatching',
    'highlightPeers',
  ] as const) {
    const v = raw[k];
    if (typeof v === 'boolean') s[k] = v;
  }
  if (raw.noteStyle === 'marks') s.noteStyle = 'marks';
  if (raw.textSize === 'bigger') s.textSize = 'bigger';
  if (raw.dimFinished === true) s.dimFinished = true;
  return s;
}

export function settingsFromLegacy(theme: ThemePref, prefs: LegacyPrefs): Settings {
  return {
    theme,
    sound: prefs.sound,
    haptics: prefs.haptics,
    motion: prefs.motion,
    showMistakes: prefs.mistakes,
    colorBlindShapes: prefs.shapes,
    autoNotes: prefs.auto,
    showTimer: prefs.timer,
    highlightMatching: prefs.match,
    highlightPeers: prefs.peers,
    noteStyle: prefs.marks ? 'marks' : 'full',
    textSize: prefs.bigText ? 'bigger' : 'default',
    ...(prefs.dimFinished ? { dimFinished: true } : {}),
  };
}

export function legacyPrefsOf(s: Settings): LegacyPrefs {
  return {
    timer: s.showTimer,
    mistakes: s.showMistakes,
    haptics: s.haptics,
    auto: s.autoNotes,
    match: s.highlightMatching,
    peers: s.highlightPeers,
    marks: s.noteStyle === 'marks',
    motion: s.motion,
    sound: s.sound,
    bigText: s.textSize === 'bigger',
    shapes: s.colorBlindShapes,
    ...(s.dimFinished ? { dimFinished: true as const } : {}),
  };
}

export const freshStats = (): Stats => ({
  solved: Array.from({ length: PLAY_LEVELS }, () => 0),
  best: Array.from({ length: PLAY_LEVELS }, () => null),
});
export function sanitizeStats(raw: unknown): Stats {
  const s = freshStats();
  if (!isPlain(raw)) return s;
  const { solved, best } = raw;
  if (Array.isArray(solved))
    s.solved = s.solved.map((_, l) => {
      const v: unknown = solved[l];
      return Number.isInteger(v) && (v as number) >= 0 ? Math.min(v as number, 1e6) : 0;
    });
  if (Array.isArray(best))
    s.best = s.best.map((_, l) => {
      const v: unknown = best[l];
      return Number.isInteger(v) && (v as number) > 0 ? Math.min(v as number, 359999) : null;
    });
  return s;
}

const IMPORT_SOURCES: readonly ImportSource[] = ['none', 'stillgrid-training', 'stillgrid-training-v1'];
function sanitizeMeta(raw: unknown, now: number): SaveMeta {
  const m: SaveMeta = { createdAt: now, importedFrom: 'none', liveFingerprint: '' };
  if (!isPlain(raw)) return m;
  if (typeof raw.createdAt === 'number' && Number.isFinite(raw.createdAt)) m.createdAt = raw.createdAt;
  if ((IMPORT_SOURCES as readonly unknown[]).includes(raw.importedFrom))
    m.importedFrom = raw.importedFrom as ImportSource;
  if (typeof raw.liveFingerprint === 'string' && raw.liveFingerprint.length < 64)
    m.liveFingerprint = raw.liveFingerprint;
  return m;
}

const PLAY_GAME_KEY = /^play:\d+:\d+$/;
export const playGameKey = (level: number, n: number): string => 'play:' + String(level) + ':' + String(n);

export interface FromLegacyExtras {
  stats?: Stats;
  meta?: Partial<SaveMeta>;
  rev?: number;
  now?: number;
}

/** The live app's save (already sanitized) as the new app's save. Play games move to play.games. */
export function fromLegacy(L: LegacyStored, extras: FromLegacyExtras = {}): SaveV1 {
  const now = extras.now ?? Date.now();
  const games: Record<string, unknown> = {},
    sessions: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(L.sessions)) (PLAY_GAME_KEY.test(k) ? games : sessions)[k] = v;
  return {
    schema: SCHEMA,
    rev: extras.rev ?? 0,
    updatedAt: now,
    settings: settingsFromLegacy(L.theme, L.prefs),
    learn: { lessons: L.lessons, last: L.last, folded: L.folded, keep: L.keep, how: L.how, sessions },
    today: { streak: L.streak, days: L.days },
    play: { ...L.play, games },
    stats: extras.stats ?? freshStats(),
    app: { welcomed: L.welcomed, where: L.where },
    meta: { createdAt: now, importedFrom: 'none', liveFingerprint: '', ...extras.meta },
  };
}

/** The new app's save in the live app's stored shape (version 7). */
export function toLegacy(s: SaveV1): LegacyStored {
  const { games, ...play } = s.play;
  return {
    v: 7,
    theme: s.settings.theme,
    prefs: legacyPrefsOf(s.settings),
    play,
    lessons: s.learn.lessons,
    days: s.today.days,
    last: s.learn.last,
    sessions: { ...s.learn.sessions, ...games },
    welcomed: s.app.welcomed,
    folded: s.learn.folded,
    keep: s.learn.keep,
    how: s.learn.how,
    where: s.app.where,
    streak: s.today.streak,
  };
}

export const freshSave = (now = Date.now()): SaveV1 => fromLegacy(freshLegacy(), { now });

export type ParseResult =
  | { kind: 'ok'; save: SaveV1 }
  | { kind: 'missing' }
  /** bad JSON, not a save, or a save from a newer version of the new app: never write over it unread */
  | { kind: 'unreadable'; reason: 'json' | 'shape' | 'newer' };

const isList = (x: unknown): boolean => Array.isArray(x);
/** The parts of a save the live app's copy holds too, each after the one it's in, and their kind. */
const PARTS: [string[], (x: unknown) => boolean][] = [
  ...[
    'settings learn learn.lessons learn.sessions learn.keep learn.how today today.streak today.streak.did',
    'play play.games app',
    ...LESSON_IDS.map((id) => 'learn.lessons.' + id),
  ]
    .join(' ')
    .split(' ')
    .map((p): [string[], typeof isPlain] => [p.split('.'), isPlain]),
  ...'learn.folded today.days today.streak.days play.n play.cur'
    .split(' ')
    .map((p): [string[], typeof isList] => [p.split('.'), isList]),
];
const partOf = (x: unknown, path: readonly string[]): unknown =>
  path.reduce((o: unknown, k) => (isPlain(o) && Object.hasOwn(o, k) ? o[k] : undefined), x);

/**
 * A stored save with each part that's missing or the wrong kind taken from `copy`, whole. Null when no part is, or when
 * the parts that are fine don't all agree with the copy: then it isn't this save's copy, and nothing is taken from it.
 */
export function mended(text: string, copy: SaveV1, now = Date.now()): SaveV1 | null {
  const raw = JSON.parse(text) as Obj;
  let damaged = false;
  for (const [path, is] of PARTS) {
    const into = partOf(raw, path.slice(0, -1));
    const k = path[path.length - 1] ?? '';
    if (!isPlain(into) || is(into[k])) continue;
    into[k] = partOf(copy, path);
    damaged = true;
  }
  const p = damaged ? parseSave(JSON.stringify(raw), now) : null;
  // the copy goes by its history for this one (parseSave)
  const said = (s: SaveV1) => JSON.stringify({ ...toLegacy(s), welcomed: true });
  return p?.kind === 'ok' && said(p.save) === said(copy) ? p.save : null;
}

/**
 * A stored gsnext.save, checked. Progress parts go through the same sanitizer as old saves (idempotent on its own
 * output), so a hand-edited or half-broken field falls back to its default without losing the rest.
 */
export function parseSave(text: string | null, now = Date.now()): ParseResult {
  if (text === null) return { kind: 'missing' };
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return { kind: 'unreadable', reason: 'json' };
  }
  if (!isPlain(raw) || !Number.isInteger(raw.schema)) return { kind: 'unreadable', reason: 'shape' };
  if ((raw.schema as number) > SCHEMA) return { kind: 'unreadable', reason: 'newer' };
  if (raw.schema !== SCHEMA) return { kind: 'unreadable', reason: 'shape' };
  const sec = (k: string): Obj => (isPlain(raw[k]) ? raw[k] : {});
  const learn = sec('learn'),
    today = sec('today'),
    play = sec('play'),
    app = sec('app');
  const settings = sanitizeSettings(raw.settings);
  const games = isPlain(play.games) ? play.games : {};
  const sessions = isPlain(learn.sessions) ? learn.sessions : {};
  const playPlace = { ...play };
  delete playPlace.games;
  const legacy = sanitizeLegacy({
    v: 7,
    theme: settings.theme,
    prefs: legacyPrefsOf(settings),
    play: playPlace,
    lessons: isPlain(learn.lessons) ? learn.lessons : {},
    days: today.days,
    last: learn.last,
    sessions: { ...sessions, ...games },
    welcomed: app.welcomed,
    folded: learn.folded,
    keep: learn.keep,
    how: learn.how,
    where: app.where,
    streak: today.streak,
  });
  const rev = Number.isSafeInteger(raw.rev) && (raw.rev as number) >= 0 ? (raw.rev as number) : 0;
  const save = fromLegacy(legacy, {
    stats: sanitizeStats(raw.stats),
    meta: sanitizeMeta(raw.meta, now),
    rev,
    now: typeof raw.updatedAt === 'number' && Number.isFinite(raw.updatedAt) ? raw.updatedAt : now,
  });
  save.settings = settings;
  if (app.intro === 'done' || app.intro === 'skipped') save.app.intro = app.intro;
  // a day done says nothing by itself: a friend's puzzle can be solved before coming in by Welcome (screens/visit.ts)
  if (app.welcomed === false && !Object.values(save.learn.lessons).some((L) => L.seen || L.attempts.length))
    save.app.welcomed = false;
  if (app.shapesTip === true) save.app.shapesTip = true;
  if (app.soundMet === true) save.app.soundMet = true;
  return { kind: 'ok', save };
}

// ---------------------------------------------------------------- Play games

const isMasks = (a: unknown): a is number[] =>
  Array.isArray(a) &&
  a.length === 81 &&
  a.every((v) => Number.isInteger(v) && (v as number) >= 0 && (v as number) < 1024);
const isWhy = (r: unknown): r is { cell: number; text: string } =>
  isPlain(r) && Number.isInteger(r.cell) && typeof r.text === 'string';
/** The fill times as they're saved, or nothing: they only color a picture, so a broken list never costs the game. */
const fillsOf = (a: unknown): { fills?: number[] } =>
  Array.isArray(a) &&
  a.length === 81 &&
  a.every((t) => Number.isSafeInteger(t) && (t as number) >= -1 && (t as number) < 1e8)
    ? { fills: a as number[] }
    : {};
const noNotes = (): number[] => Array.from({ length: 81 }, () => 0);

/**
 * A saved board, repaired as the live app's playRepair (js/play.js) does, minus the check against the puzzle's givens
 * (the engine's job): broken note arrays and lists get their empty defaults. null: not a board.
 */
export function repairBoard(d: unknown, now = Date.now()): PlayBoardSave | null {
  if (
    !isPlain(d) ||
    !Array.isArray(d.b) ||
    d.b.length !== 81 ||
    !d.b.every((n) => Number.isInteger(n) && (n as number) >= 0 && (n as number) <= 9)
  )
    return null;
  const out: Obj = { ...d };
  for (const k of ['notes', 'corner', 'center', 'removed', 'proven']) out[k] = isMasks(d[k]) ? d[k] : noNotes();
  out.mistakes = Number.isInteger(d.mistakes) && (d.mistakes as number) >= 0 ? d.mistakes : 0;
  out.log = Array.isArray(d.log)
    ? (d.log as unknown[]).filter((e) => Number.isInteger(e) || (Array.isArray(e) && Number.isInteger(e[0])))
    : [];
  out.hints = Array.isArray(d.hints)
    ? (d.hints as unknown[]).filter((h) => isPlain(h) && Number.isInteger(h.tier))
    : [];
  if (d.seen !== undefined && !Array.isArray(d.seen)) delete out.seen;
  out.reasons = isPlain(d.reasons) ? Object.fromEntries(Object.entries(d.reasons).filter(([, r]) => isWhy(r))) : {};
  if (!isWhy(d.last)) out.last = null;
  if (d.finished && typeof d.finished !== 'number') out.finished = now;
  if (d.was !== undefined && d.was !== null && !(Number.isInteger(d.was) && (d.was as number) > 0)) delete out.was;
  return out as unknown as PlayBoardSave;
}

/**
 * Play's clock, as Play saves it: milliseconds (Date.now() deltas, kept as they are by savePlay and the live app's
 * persistGame), never seconds. Any real length of game: a code with a long one still restores (Codex R1-lite #2: this
 * once read seconds under 360000, so six minutes of Play refused the code).
 */
const isPlayClock = (x: unknown): x is number =>
  typeof x === 'number' && Number.isFinite(x) && x >= 0 && x <= Number.MAX_SAFE_INTEGER;

/** The fields a saved board has (PlayBoardSave): an imported one keeps only these. */
const BOARD_FIELDS = [
  'b',
  'notes',
  'corner',
  'center',
  'removed',
  'proven',
  'mistakes',
  'log',
  'hints',
  'last',
  'reasons',
  'seen',
  'was',
] as const;

/**
 * An unfinished Play puzzle from a backup code, rebuilt from what a saved game may hold (review 4, A10): a board Play
 * can read, its clock (milliseconds), the modes; never the code's undo and redo steps or its Solved-card counts (Play
 * works those out again). Null: not a game Play could open (the restore then refuses the code). The engine still checks
 * the board against the puzzle's givens. Only for codes: a stored save's games are read as before (readPlayGame).
 */
export function importedPlayGame(q: unknown, mode: PlayMode, now = Date.now()): PlayGameSave | null {
  if (!isPlain(q) || !isPlayClock(q.elapsed)) return null;
  const board = repairBoard(q.data, now);
  if (!board || board.finished) return null;
  const data = Object.fromEntries(
    BOARD_FIELDS.filter((k) => board[k] !== undefined).map((k) => [k, board[k]]),
  ) as unknown as PlayBoardSave;
  return {
    data,
    undo: [],
    redo: [],
    noteMode: q.noteMode === true,
    markMode: q.markMode === 'corner' || q.markMode === 'center' ? q.markMode : null,
    lastMark: q.lastMark === 'corner' ? 'corner' : 'center',
    elapsed: q.elapsed,
    uses: null,
    mode: q.mode === 'free' || q.mode === 'coach' ? q.mode : data.hints.length ? 'coach' : mode,
    paused: q.paused === true,
    hint: Number.isInteger(q.hint) && (q.hint as number) > 0 && (q.hint as number) < 4 ? (q.hint as number) : 0,
    ...fillsOf(q.fills),
  };
}

/** A board that still has its puzzle's first numbers (81 characters, 0 for empty). */
export const keeps = (given: string, b: readonly number[]): boolean =>
  b.every((v, i) => given[i] === '0' || String(v) === given[i]);

/** A saved game as Play reads it, whichever puzzle it's for; null when its board can't be read. */
export function readGame(q: unknown, playMode: PlayMode, now = Date.now()): PlayGameSave | null {
  if (!isPlain(q)) return null;
  const data = repairBoard(q.data, now);
  if (!data) return null;
  const steps = (a: unknown): PlayBoardSave[] =>
    Array.isArray(a) ? a.map((d) => repairBoard(d, now)).filter((d): d is PlayBoardSave => d !== null) : [];
  return {
    data,
    undo: steps(q.undo),
    redo: steps(q.redo),
    noteMode: !!q.noteMode,
    markMode: q.markMode === 'corner' || q.markMode === 'center' ? q.markMode : null,
    lastMark: q.lastMark === 'corner' ? 'corner' : 'center',
    elapsed: Number(q.elapsed) || 0,
    uses: Array.isArray(q.uses) ? (q.uses as unknown[]) : null,
    // a game saved before modes were kept per game: coached if it used a hint, otherwise the mode Play is on
    mode: q.mode === 'free' || q.mode === 'coach' ? q.mode : data.hints.length ? 'coach' : playMode,
    paused: q.paused === true && !data.finished,
    // the coach's ladder on the move it was explaining (not on a finished puzzle)
    hint:
      !data.finished && Number.isInteger(q.hint) && (q.hint as number) > 0 && (q.hint as number) < 4
        ? (q.hint as number)
        : 0,
    ...fillsOf(q.fills),
  };
}

/**
 * The puzzle in progress for a difficulty, read as the live app's startGame reads it (js/play.js). The engine still
 * checks the board against the puzzle's givens.
 */
export function readPlayGame(s: SaveV1, level: number, now = Date.now()): PlayGameSave | null {
  const n = s.play.cur[level];
  return n === undefined || n < 0 ? null : readGame(s.play.games[playGameKey(level, n)], s.play.mode, now);
}

// ---------------------------------------------------------------- counts the screens and restore use

// toward "all": the main path; Corner and Center marks are an optional side branch (audit E4) and don't count
const OPTIONAL_IDS: readonly string[] = ['corner', 'center'];
const MAIN_IDS = LESSON_IDS.filter((id) => !OPTIONAL_IDS.includes(id));
export const LESSON_COUNT = MAIN_IDS.length;
export const masteredCount = (lessons: SaveV1['learn']['lessons']): number =>
  MAIN_IDS.filter((id) => lessons[id]?.mastered).length;
/** Skills on the main path the player has opened or done anything in (mastered ones too). */
export const startedCount = (lessons: SaveV1['learn']['lessons']): number =>
  MAIN_IDS.filter((id) => {
    const L = lessons[id];
    return !!L && (L.mastered || L.seen || !!L.learned || L.attempts.length > 0 || L.stage !== 'learn' || L.step > 0);
  }).length;

/**
 * Nothing to lose on this device: a restore goes ahead without asking. The live app's noProgress, plus what only the
 * new app keeps (puzzles solved, practice streak days, a puzzle in progress).
 */
export function hasNoProgress(s: SaveV1): boolean {
  return (
    !s.today.days.length &&
    !s.today.streak.days.length &&
    s.stats.solved.every((n) => !n) &&
    !Object.keys(s.play.games).length &&
    s.play.n.every((n) => !n) &&
    // an unfinished round, a warm-up, a Use it board, a checkpoint score, Keep sharp: a restore would lose them (T6)
    // (a friend's time or a name for sending isn't progress, and a restore keeps it: dares.ts)
    Object.keys(s.learn.sessions).every((k) => k === 'dare') &&
    !s.learn.keep.n &&
    LESSON_IDS.every((id) => {
      const L = s.learn.lessons[id];
      return !L || (!L.seen && !L.attempts.length && !L.mastered && !L.learned && !L.passed);
    })
  );
}
