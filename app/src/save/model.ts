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

/** The same JSON value (a save's parts are plain JSON; an undefined field counts as absent). */
export function sameValue(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return false;
  if (Array.isArray(a) || Array.isArray(b)) {
    if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false;
    return a.every((x, i) => sameValue(x, b[i]));
  }
  const A = a as Record<string, unknown>,
    B = b as Record<string, unknown>;
  const ka = Object.keys(A).filter((k) => A[k] !== undefined),
    kb = Object.keys(B).filter((k) => B[k] !== undefined);
  return ka.length === kb.length && ka.every((k) => sameValue(A[k], B[k]));
}

export const DEFAULT_SETTINGS: Readonly<Settings> = Object.freeze({
  theme: 'auto',
  sound: false,
  haptics: true,
  motion: true,
  showMistakes: true,
  colorBlindShapes: false,
  autoNotes: false,
  numbersLeft: true,
  showTimer: true,
  highlightMatching: true,
  highlightPeers: true,
  noteStyle: 'full',
  textSize: 'default',
});

type Obj = Record<string, unknown>;
const isPlain = (x: unknown): x is Obj => typeof x === 'object' && x !== null && !Array.isArray(x);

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
    'numbersLeft',
    'showTimer',
    'highlightMatching',
    'highlightPeers',
  ] as const) {
    const v = raw[k];
    if (typeof v === 'boolean') s[k] = v;
  }
  if (raw.noteStyle === 'marks') s.noteStyle = 'marks';
  if (raw.textSize === 'bigger') s.textSize = 'bigger';
  return s;
}

export function settingsFromLegacy(theme: ThemePref, prefs: LegacyPrefs, numbersLeft: boolean): Settings {
  return {
    theme,
    sound: prefs.sound,
    haptics: prefs.haptics,
    motion: prefs.motion,
    showMistakes: prefs.mistakes,
    colorBlindShapes: prefs.shapes,
    autoNotes: prefs.auto,
    numbersLeft,
    showTimer: prefs.timer,
    highlightMatching: prefs.match,
    highlightPeers: prefs.peers,
    noteStyle: prefs.marks ? 'marks' : 'full',
    textSize: prefs.bigText ? 'bigger' : 'default',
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
  if (Number.isSafeInteger(raw.replaced) && (raw.replaced as number) > 0) m.replaced = raw.replaced as number;
  return m;
}

const PLAY_GAME_KEY = /^play:\d+:\d+$/;
export const playGameKey = (level: number, n: number): string => 'play:' + String(level) + ':' + String(n);

export interface FromLegacyExtras {
  numbersLeft?: boolean;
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
    settings: settingsFromLegacy(L.theme, L.prefs, extras.numbersLeft ?? DEFAULT_SETTINGS.numbersLeft),
    learn: { lessons: L.lessons, last: L.last, folded: L.folded, keep: L.keep, how: L.how, sessions },
    today: { streak: L.streak, days: L.days },
    play: { ...L.play, games },
    stats: extras.stats ?? freshStats(),
    app: { welcomed: L.welcomed, where: L.where },
    meta: { createdAt: now, importedFrom: 'none', liveFingerprint: '', ...extras.meta },
  };
}

/** How many times a save's progress was replaced on purpose (SaveMeta.replaced). */
export const replacedCount = (s: SaveV1): number => s.meta.replaced ?? 0;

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

/** A skill's record as every save since schema 1 began has written it (sanitizeLesson's output). */
const isLessonRecord = (L: unknown): boolean =>
  isPlain(L) && typeof L.stage === 'string' && typeof L.mastered === 'boolean' && Array.isArray(L.attempts);

/**
 * The structure every stored save has had since schema 1 began (the shape has only gained optional fields since):
 * every section, every skill's record, the lists and maps inside. A save missing any of them, or with a skill that isn't
 * a record (`scan: null`), is damaged, and reading it with defaults would show missing progress as no progress (A1,
 * Codex R1 #1). Field values inside are still checked one by one as they are read.
 */
function isV1Shaped(raw: Obj): boolean {
  if (!['settings', 'learn', 'today', 'play', 'app', 'stats'].every((k) => isPlain(raw[k]))) return false;
  const learn = raw.learn as Obj,
    today = raw.today as Obj,
    play = raw.play as Obj,
    app = raw.app as Obj;
  const lessons = learn.lessons;
  return (
    isPlain(lessons) &&
    LESSON_IDS.every((id) => isLessonRecord(lessons[id])) &&
    isPlain(learn.sessions) &&
    isPlain(learn.keep) &&
    isPlain(learn.how) &&
    Array.isArray(learn.folded) &&
    (learn.last === null || isPlain(learn.last)) &&
    Array.isArray(today.days) &&
    isPlain(today.streak) &&
    Array.isArray(play.n) &&
    Array.isArray(play.cur) &&
    isPlain(play.games) &&
    typeof app.welcomed === 'boolean'
  );
}

/**
 * Parts of a stored gsnext.save the reader took as missing (R1 fix pass 4, principle 1): per skill, the fields that
 * didn't read back as they are stored (a flag that isn't true or false, an answer without one, ...); and the sessions
 * and games that aren't objects. The store fills them in from the spare (merge.ts repairFrom).
 */
export interface Damaged {
  lessons: Record<string, string[]>;
  sessions: string[];
}

export type ParseResult =
  | { kind: 'ok'; save: SaveV1; damaged?: Damaged }
  | { kind: 'missing' }
  /**
   * bad JSON, not a save, or a save from a newer version of the new app: never write over it unread. `salvage`: a
   * damaged schema 1 save read field by field with defaults, for recovery to merge in (never used on its own)
   */
  | { kind: 'unreadable'; reason: 'json' | 'shape' | 'newer'; salvage?: SaveV1 };

/**
 * A stored gsnext.save, checked. Its structure must be whole (isV1Shaped); the progress inside goes through the same
 * sanitizer as old saves (idempotent on its own output), so a hand-edited value falls back to its default.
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
  // anything less than a whole save (a bare {schema:1}, a half-written object, a skill that is null) is kept aside and
  // recovered, never read as empty progress; what it still holds is merged into the recovery (salvage)
  if (!isV1Shaped(raw)) return { kind: 'unreadable', reason: 'shape', salvage: readV1(raw, now) };
  const save = readV1(raw, now);
  const damaged = damageIn(raw, save);
  return damaged ? { kind: 'ok', save, damaged } : { kind: 'ok', save };
}

/** what a skill's record holds (LessonProgress): only these are compared */
const LESSON_FIELDS: ReadonlySet<string> = new Set([
  'stage',
  'step',
  'attempts',
  'mastered',
  'applied',
  'passed',
  'seen',
  'recent',
  'learned',
  'drilled',
  'warm',
  'spot',
  'watchFrame',
  'watchStep',
  'applyIdx',
  'applyDone',
  'cheer',
]);

/**
 * What of a whole stored save (isV1Shaped) didn't read back as it is stored: every save this app writes reads back
 * exactly (reading is idempotent), so a field that changed was damaged. A stored `false` the reader leaves out (an
 * optional flag) is the same.
 */
function damageIn(raw: Obj, save: SaveV1): Damaged | undefined {
  const learn = raw.learn as Obj,
    stored = learn.lessons as Obj;
  const out: Damaged = { lessons: {}, sessions: [] };
  for (const id of LESSON_IDS) {
    const r = stored[id] as Obj,
      L = save.learn.lessons[id] as unknown as Obj | undefined;
    if (!L) continue;
    const bad = Object.keys(r).filter(
      (k) => LESSON_FIELDS.has(k) && !sameValue(r[k], L[k]) && !(r[k] === false && L[k] === undefined),
    );
    if (bad.length) out.lessons[id] = bad;
  }
  for (const m of [learn.sessions, (raw.play as Obj).games] as Obj[])
    for (const [k, v] of Object.entries(m)) if (!isPlain(v)) out.sessions.push(k);
  return Object.keys(out.lessons).length || out.sessions.length ? out : undefined;
}

/** A schema 1 object read field by field: what isn't the right kind falls back to its default. */
function readV1(raw: Obj, now: number): SaveV1 {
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
  const legacy = sanitizeLegacy(
    {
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
    },
    true,
  );
  const rev = Number.isSafeInteger(raw.rev) && (raw.rev as number) >= 0 ? (raw.rev as number) : 0;
  const save = fromLegacy(legacy, {
    numbersLeft: settings.numbersLeft,
    stats: sanitizeStats(raw.stats),
    meta: sanitizeMeta(raw.meta, now),
    rev,
    now: typeof raw.updatedAt === 'number' && Number.isFinite(raw.updatedAt) ? raw.updatedAt : now,
  });
  save.settings = settings;
  if (app.intro === 'done' || app.intro === 'skipped') save.app.intro = app.intro;
  return save;
}

// ---------------------------------------------------------------- Play games

const isMasks = (a: unknown): a is number[] =>
  Array.isArray(a) &&
  a.length === 81 &&
  a.every((v) => Number.isInteger(v) && (v as number) >= 0 && (v as number) < 1024);
const isWhy = (r: unknown): r is { cell: number; text: string } =>
  isPlain(r) && Number.isInteger(r.cell) && typeof r.text === 'string';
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

const isSeconds = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x) && x >= 0 && x < 360000;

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
 * can read, a real number of seconds, the modes; never the code's undo and redo steps or its Solved-card counts (Play
 * works those out again). Null: not a game Play could open (the restore then refuses the code). The engine still checks
 * the board against the puzzle's givens.
 */
export function importedPlayGame(q: unknown, mode: PlayMode, now = Date.now()): PlayGameSave | null {
  if (!isPlain(q) || !isSeconds(q.elapsed)) return null;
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
  };
}

/**
 * The puzzle in progress for a difficulty, read as the live app's startGame reads it (js/play.js). The engine still
 * checks the board against the puzzle's givens.
 */
export function readPlayGame(s: SaveV1, level: number, now = Date.now()): PlayGameSave | null {
  const n = s.play.cur[level];
  if (n === undefined || n < 0) return null;
  const q = s.play.games[playGameKey(level, n)];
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
    // only a real number of seconds: anything else (text, an object) is 0, never thrown on (A10)
    elapsed: isSeconds(q.elapsed) ? q.elapsed : 0,
    uses: Array.isArray(q.uses) ? (q.uses as unknown[]) : null,
    // a game saved before modes were kept per game: coached if it used a hint, otherwise the mode Play is on
    mode: q.mode === 'free' || q.mode === 'coach' ? q.mode : data.hints.length ? 'coach' : s.play.mode,
    paused: q.paused === true && !data.finished,
    // the coach's ladder on the move it was explaining (not on a finished puzzle)
    hint:
      !data.finished && Number.isInteger(q.hint) && (q.hint as number) > 0 && (q.hint as number) < 4
        ? (q.hint as number)
        : 0,
  };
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
    !Object.keys(s.learn.sessions).length &&
    !s.learn.keep.n &&
    LESSON_IDS.every((id) => {
      const L = s.learn.lessons[id];
      return !L || (!L.seen && !L.attempts.length && !L.mastered && !L.learned && !L.passed);
    })
  );
}
