// Backup codes, in the live app's format both ways: 'GS1.' + base64url(deflate-raw(JSON)), or 'GS0.' + base64url(JSON)
// where the browser can't compress. The JSON is the live app's stored save minus unfinished games and sessions
// (see makeBackupCode / readBackupCode in the live app's js/app.js). A code from the live app restores here, and a
// code from here restores in the live app. Extras ride along that the live app ignores: stats,
// games (every unfinished Play puzzle, one per difficulty, without its undo steps: T3) and learnSessions (the unfinished
// lessons and the Practice and checkpoint bests, review 4 A3; not under 'sessions', which the live app would read).
import { LESSON_IDS, PLAY_LEVELS } from './ids';
import { LEGACY_VERSION, kindStreakOf, sanitizeLegacyOrThrow } from './legacy';
import { carriedExtras, extrasSolved, importedExtras, openExtras, readTyped } from './extraPuzzles';
import {
  LESSON_COUNT,
  fromLegacy,
  hasNoProgress,
  importedPlayGame,
  masteredCount,
  playGameKey,
  readPlayGame,
  sanitizeStats,
  startedCount,
  toLegacy,
} from './model';
import { carriedDares, importedDares, mergedDares } from './dares';
import { importedSee } from './see';
import { SKILL_KEY, carriedSkill, importedSkill, readSkillPuzzle, skillCounts } from './skillPuzzle';
import type { LegacyStored, PlayMode, SaveV1, Stats } from './types';

/** What a player reads, word for word as the live app says it. */
export const RESTORE_MESSAGES = {
  empty: 'Paste a backup code first.',
  newer: 'This code is from a newer Gridschool. Close and reopen the app to update it, then try again.',
  bad: 'That code doesn’t work. Check that you copied all of it.',
  cantSave: 'Couldn’t save on this device. Your progress wasn’t changed.',
  /** the live app's tab cover line: another tab saves, this one is read-only */
  otherTab: 'Gridschool is open in another tab.',
  /** new: progress changed between the preview and Yes, replace (draft copy, for the owner to check) */
  changed: 'Your progress just changed. Tap Restore again.',
  restored: (learned: number): string => 'Restored. ' + String(learned) + ' of ' + String(LESSON_COUNT) + ' mastered.',
} as const;

const b64 = (u8: Uint8Array): string => {
  let t = '';
  for (let k = 0; k < u8.length; k += 8192) t += String.fromCharCode(...u8.subarray(k, k + 8192));
  return btoa(t).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};
const unb64 = (t: string): Uint8Array =>
  Uint8Array.from(atob(t.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));

/** Past `max` bytes out, it stops reading and throws (a code that unpacks to something huge: B10). */
async function pipe(
  u8: Uint8Array,
  stream: CompressionStream | DecompressionStream,
  max = Infinity,
): Promise<Uint8Array> {
  const source = new ReadableStream<Uint8Array>({
    start(c) {
      c.enqueue(u8);
      c.close();
    },
  });
  const reader = source.pipeThrough(stream as unknown as ReadableWritablePair<Uint8Array, Uint8Array>).getReader();
  const parts: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > max) {
      await reader.cancel().catch(() => undefined);
      throw new BackupCodeError('size');
    }
    parts.push(value);
  }
  const out = new Uint8Array(size);
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}

/** The fields a code carries (the live app's list), in the live app's stored shape. */
export function backupPayload(s: SaveV1): Record<string, unknown> {
  const { v, theme, prefs, play, lessons, days, last, welcomed, keep, how, streak } = toLegacy(s);
  const skill = carriedSkill(s);
  return {
    v,
    theme,
    prefs,
    play,
    lessons,
    days,
    last,
    welcomed,
    keep,
    how,
    streak,
    stats: s.stats,
    ...(s.app.soundMet ? { soundMet: true } : {}),
    ...(s.app.intro === 'done' ? { introDone: true } : {}),
    games: openGames(s),
    learnSessions: {
      ...carriedSessions(s.learn.sessions),
      ...(skill ? { [SKILL_KEY]: skill } : {}),
      ...carriedExtras(s),
      ...importedSee(s.learn.sessions),
      ...carriedDares(s),
    },
  };
}

/** Every unfinished Play puzzle, keyed as the save keys it. Undo and redo stay behind: they'd make a code long. */
function openGames(s: SaveV1): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const L of [0, 1, 2, 3]) {
    const g = readPlayGame(s, L);
    const n = s.play.cur[L] ?? -1;
    if (g && !g.data.finished && n >= 0) out[playGameKey(L, n)] = { ...g, undo: [], redo: [] };
  }
  return out;
}

export interface CodeOptions {
  /** tests: make the uncompressed GS0 form, as a browser without CompressionStream does */
  compress?: boolean;
}

export async function makeBackupCode(s: SaveV1, opts: CodeOptions = {}): Promise<string> {
  const u8 = new TextEncoder().encode(JSON.stringify(backupPayload(s)));
  if (opts.compress !== false && typeof CompressionStream === 'function') {
    try {
      return 'GS1.' + b64(await pipe(u8, new CompressionStream('deflate-raw')));
    } catch {
      /* the uncompressed format, as the live app falls back */
    }
  }
  return 'GS0.' + b64(u8);
}

export type CodeError = 'format' | 'shape' | 'newer' | 'size';
export class BackupCodeError extends Error {
  readonly code: CodeError | 'unreadable';
  constructor(code: CodeError | 'unreadable') {
    super(code);
    this.code = code;
    this.name = 'BackupCodeError';
  }
}

export interface DecodedCode {
  progress: LegacyStored;
  /** the new app's extras, when the code came from the new app */
  stats: Stats | null;
  /** the Sound switch was used, or shown on Solved */
  soundMet: boolean;
  /** How sudoku works was finished: its day is in the streak, and finishing it again isn't another day's work (F1) */
  introDone: boolean;
  /** unfinished Play puzzles, when the code carries them ('play:<level>:<n>' -> the saved game) */
  games: Record<string, unknown>;
  /**
   * unfinished Practice rounds, warm-ups and Use it boards, and the Practice and checkpoint bests (learn.sessions),
   * when the code carries them (codes from before review 4 don't: A3)
   */
  sessions: Record<string, unknown>;
}

/**
 * How big a code may be (B10). The biggest real save, every field at its limit, is a few hundred kB as JSON; these
 * leave plenty of room and still stop a pasted code that would unpack to more than a phone can hold.
 */
export interface CodeLimits {
  /** characters pasted, before spaces are taken out */
  chars: number;
  /** bytes of JSON, after unpacking */
  bytes: number;
}
export const CODE_LIMITS: Readonly<CodeLimits> = Object.freeze({ chars: 3_000_000, bytes: 2_000_000 });

/**
 * A code read with the live app's guard: never read a code it can't understand as empty progress (that would replace
 * the save with nothing). A code from a newer Gridschool throws 'newer'; a made-up version, lessons kept by id with
 * none this version knows, junk, or a broken code throws. Stricter than the live app (review 4): a code whose progress
 * can't be read whole throws instead of reading as a fresh start (A9), an unfinished Play puzzle Play couldn't open
 * throws (A10), and a code too big to be real throws before it is unpacked in full (B10).
 */
export async function readBackupCode(code: string, limits: CodeLimits = CODE_LIMITS): Promise<DecodedCode> {
  if (code.length > limits.chars) throw new BackupCodeError('size');
  const m = /^GS([01])\.([A-Za-z0-9_-]+)$/.exec(code.replace(/\s+/g, ''));
  if (!m) throw new BackupCodeError('format');
  let raw: unknown;
  try {
    let u8 = unb64(m[2] ?? '');
    if (m[1] === '1') u8 = await pipe(u8, new DecompressionStream('deflate-raw'), limits.bytes);
    else if (u8.length > limits.bytes) throw new BackupCodeError('size');
    raw = JSON.parse(new TextDecoder().decode(u8));
  } catch (e) {
    throw e instanceof BackupCodeError ? e : new BackupCodeError('unreadable');
  }
  if (typeof raw !== 'object' || raw === null) throw new BackupCodeError('shape');
  const r = raw as Record<string, unknown>;
  const lessons = r.lessons;
  if (!lessons || typeof lessons !== 'object') throw new BackupCodeError('shape');
  const v = r.v;
  if (v !== undefined && !(Number.isInteger(v) && (v as number) >= 1)) throw new BackupCodeError('shape');
  if (typeof v === 'number' && v > LEGACY_VERSION) throw new BackupCodeError('newer');
  if (
    !Array.isArray(lessons) &&
    !(
      typeof v === 'number' &&
      v >= 4 &&
      (!Object.keys(lessons).length || LESSON_IDS.some((id) => Object.hasOwn(lessons, id)))
    )
  )
    throw new BackupCodeError('shape');
  // a skill that isn't a record (null, a number, text, a list), or a record with a field of the wrong kind, is damage,
  // not "not started": the live app's codes always hold a record per skill, by id or (old codes) by position, with
  // each field it keeps of its own kind. Fields an old code never had are fine (Codex R1 #8, R1-lite #4).
  const skills = Array.isArray(lessons)
    ? (lessons as unknown[])
    : LESSON_IDS.filter((id) => Object.hasOwn(lessons, id)).map((id) => (lessons as Record<string, unknown>)[id]);
  if (!skills.every(isSkillRecord)) throw new BackupCodeError('shape');
  let progress: LegacyStored;
  try {
    progress = sanitizeLegacyOrThrow(raw);
  } catch {
    throw new BackupCodeError('shape');
  }
  return {
    progress,
    stats: typeof r.stats === 'object' && r.stats !== null ? sanitizeStats(r.stats) : null,
    soundMet: r.soundMet === true,
    introDone: r.introDone === true,
    games: codeGames(r.games, progress),
    sessions: codeSessions(r.learnSessions, progress.play.mode),
  };
}

const isObj = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);
const isCount = (x: unknown): boolean => Number.isInteger(x) && (x as number) >= 0;
const isTexts = (x: unknown): boolean => Array.isArray(x) && x.every((y) => typeof y === 'string');
/** each field the live app keeps on a skill, and its kind (a field left out is fine: older codes never had it) */
const SKILL_FIELDS: Record<string, (x: unknown) => boolean> = {
  ...Object.fromEntries(
    ['mastered', 'applied', 'passed', 'seen', 'visited', 'learned', 'drilled', 'warm', 'cheer'].map((k) => [
      k,
      (x: unknown) => typeof x === 'boolean',
    ]),
  ),
  stage: (x) => typeof x === 'string',
  step: (x) => Number.isInteger(x),
  attempts: (x) =>
    Array.isArray(x) &&
    x.every((a) => isObj(a) && typeof a.time === 'number' && (a.ok === undefined || typeof a.ok === 'boolean')),
  recent: isTexts,
  applyDone: isTexts,
  applyIdx: (x) => Number.isInteger(x),
  spot: isObj,
  watchFrame: (x) => typeof x === 'number',
  watchStep: (x) => typeof x === 'string',
};
/** A skill as a code holds it: a record whose known fields are each of their kind (Codex R1-lite #4). */
const isSkillRecord = (x: unknown): boolean =>
  isObj(x) && Object.entries(SKILL_FIELDS).every(([k, ok]) => x[k] === undefined || ok(x[k]));
const LESSON = '(' + LESSON_IDS.join('|') + ')';
/** A Notes Use it board's notes: square (0-80) -> a 9-bit mask, as Use it saves them (Codex R1 #7). */
const isNoteMasks = (x: unknown): boolean =>
  isObj(x) &&
  Object.entries(x).every(
    ([k, m]) =>
      /^\d{1,2}$/.test(k) && Number(k) < 81 && Number.isInteger(m) && (m as number) >= 0 && (m as number) < 512,
  );
/**
 * An answer as the lessons save it (saveAnswer; the live app's too): the picked squares, notes and cuts are lists the
 * lesson turns back into sets, so anything else there would break it (Codex R1-lite #3). Left out is fine (older saves).
 */
const isAnswer = (x: unknown): x is Record<string, unknown> =>
  isObj(x) && ['sel', 'notes', 'cuts'].every((k) => x[k] === undefined || Array.isArray(x[k]));
/** a Practice question: an answer, and which board it was (the engine checks the board itself) */
const isDrillQuestion = (x: unknown): boolean => isAnswer(x) && isObj(x.src) && typeof x.src.id === 'string';
/** what each kind of lesson session must look like for the screens to read it without breaking */
const SESSION_KINDS: [RegExp, (v: Record<string, unknown>) => boolean][] = [
  // a Practice round (the engine checks the rest before Restore offers it: restoreCheck)
  [
    new RegExp('^drill:' + LESSON + ':drill$'),
    (v) =>
      Array.isArray(v.plan) &&
      Array.isArray(v.hist) &&
      isCount(v.i) &&
      (v.used === undefined || Array.isArray(v.used)) &&
      v.hist.every(isDrillQuestion) &&
      (v.cur === undefined || v.cur === null || isDrillQuestion(v.cur)),
  ],
  // the warm-up's answered steps, by step (the engine checks each against its board before Restore offers it)
  [
    new RegExp('^warm:' + LESSON + '$'),
    (v) =>
      v.steps === undefined ||
      (isObj(v.steps) &&
        Object.entries(v.steps).every(
          ([k, q]) => isAnswer(q) && Number.isInteger(q.step) && String(q.step) === k && typeof q.h === 'string',
        )),
  ],
  // a Use it board: the board as 81 numbers in text, counts as numbers; or a Notes board's notes, square by square
  [
    new RegExp('^apply:' + LESSON + ':[0-9a-z]{1,15}$'),
    (v) =>
      (v.b === undefined || (typeof v.b === 'string' && /^[0-9]{81}$/.test(v.b))) &&
      ['mistakes', 'hints', 'hint', 'cell'].every((k) => v[k] === undefined || Number.isFinite(v[k])) &&
      ['m', 'order'].every((k) => v[k] === undefined || Array.isArray(v[k])) &&
      (v.notesBy === undefined || isNoteMasks(v.notesBy)),
  ],
  // the round that first passed a skill, and each checkpoint's best score
  [
    new RegExp('^(pass:' + LESSON + '|checkpoint:(basics|intermediate|advanced|expert))$'),
    (v) => isCount(v.best) && isCount(v.of) && (v.best as number) <= (v.of as number),
  ],
];

/**
 * The code's lesson sessions (A3). Kinds this version doesn't know are left out; a known one that the screens couldn't
 * read refuses the code, as a broken Play puzzle does (A10).
 */
function codeSessions(raw: unknown, mode: PlayMode): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  if (!isObj(raw)) return out;
  // the puzzle for a skill: a broken one is left out, and the rest still comes back
  const skill = importedSkill(raw[SKILL_KEY], mode);
  if (skill) out[SKILL_KEY] = skill;
  Object.assign(out, importedExtras(raw, mode), importedSee(raw), importedDares(raw));
  for (const [k, v] of Object.entries(raw)) {
    const kind = SESSION_KINDS.find(([re]) => re.test(k));
    if (!kind) continue;
    if (!isObj(v) || !kind[1](v)) throw new BackupCodeError('shape');
    out[k] = v;
  }
  return out;
}

/**
 * The lesson sessions a code carries: only ones a code reader takes (codeSessions). A save can hold an old or odd one
 * the lessons simply ignore (the live app's, from before a format change); carried, it would make this device's own
 * code one Restore refuses, so it stays behind, as the lesson would drop it anyway (Codex R1-lite #3).
 */
function carriedSessions(sessions: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(sessions)) {
    const kind = SESSION_KINDS.find(([re]) => re.test(k));
    if (kind && isObj(v) && kind[1](v)) out[k] = v;
  }
  return out;
}

/**
 * The code's unfinished Play puzzles: only the open one per difficulty (at most four), each rebuilt field by field
 * (importedPlayGame). An open puzzle that is there but isn't a game Play can open throws: better no restore than one
 * that breaks Play (A10). Anything else under games is left out.
 */
function codeGames(raw: unknown, progress: LegacyStored): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return out;
  const games = raw as Record<string, unknown>;
  for (let L = 0; L < PLAY_LEVELS; L++) {
    const n = progress.play.cur[L] ?? -1;
    const k = playGameKey(L, n);
    if (n < 0 || !Object.hasOwn(games, k)) continue;
    const g = importedPlayGame(games[k], progress.play.mode);
    if (!g) throw new BackupCodeError('shape');
    out[k] = g;
  }
  return out;
}

/** The player-facing message for a code that failed. */
export const restoreErrorMessage = (e: unknown): string =>
  e instanceof BackupCodeError && e.code === 'newer' ? RESTORE_MESSAGES.newer : RESTORE_MESSAGES.bad;

/**
 * The save a restore would leave, from a decoded code and this device's save. Like the live app: the code replaces
 * progress and settings, Welcome counts as done. The code's unfinished Play puzzles and lessons come back, with its
 * Practice and checkpoint bests (A3); a code from the live app, or from before review 4, has none of those, and this
 * device's go, as they always did. The intro is finished if either side finished it, and otherwise as it is on this device,
 * which keeps its history of where the save came from too.
 */
export function restoredSave(current: SaveV1, d: DecodedCode, where: 'home' | 'play' = 'home'): SaveV1 {
  const next = fromLegacy(
    { ...d.progress, welcomed: true, where, sessions: { ...d.sessions, ...d.games } },
    {
      stats: d.stats ?? current.stats,
      meta: current.meta,
      rev: current.rev,
    },
  );
  // times friends sent, and what this phone sent, are still this phone's
  Object.assign(next.learn.sessions, mergedDares(next, current));
  const intro = d.introDone ? 'done' : current.app.intro;
  if (intro) next.app.intro = intro;
  if (current.app.shapesTip) next.app.shapesTip = true;
  if (d.soundMet || current.app.soundMet || current.settings.sound) next.app.soundMet = true;
  return next;
}

/** What a save holds, counted the way the player sees it (the restore asks with these, then says what came over). */
export interface ProgressSummary {
  /** skills mastered (the main path: "of 20 learned") */
  learned: number;
  /** skills opened or worked on, mastered ones too */
  started: number;
  /** Play puzzles solved */
  solved: number;
  /** the practice streak, in days */
  streak: number;
  /** unfinished things: open Play puzzles, Practice rounds, warm-ups and Use it boards (Codex R1 #9) */
  open: number;
  /** nothing to lose at all (hasNoProgress, the check every "no progress" decision uses) */
  empty: boolean;
}
const UNFINISHED_LESSON = /^(drill|warm|apply):/;
export function summaryOf(s: SaveV1, now = new Date()): ProgressSummary {
  const puzzles = [0, 1, 2, 3].filter((L) => {
    const g = readPlayGame(s, L);
    return !!g && !g.data.finished;
  }).length;
  const skill = readSkillPuzzle(s);
  return {
    learned: masteredCount(s.learn.lessons),
    started: startedCount(s.learn.lessons),
    solved: s.stats.solved.reduce((a, b) => a + b, 0) + skillCounts(s).solved + extrasSolved(s),
    streak: kindStreakOf(s.today, now),
    open:
      puzzles +
      (skill && !skill.game?.data.finished ? 1 : 0) +
      openExtras(s).length +
      (readTyped(s) ? 1 : 0) +
      Object.keys(s.learn.sessions).filter((k) => UNFINISHED_LESSON.test(k)).length,
    empty: hasNoProgress(s),
  };
}

export interface RestorePreview {
  /** the save the restore would write */
  pending: SaveV1;
  masteredHere: number;
  masteredInCode: number;
  /** this device's progress now, and the code's (A9: the player sees what changes before anything does) */
  here: ProgressSummary;
  inCode: ProgressSummary;
  /** false: this device has nothing to lose, so the live app restores without asking */
  askFirst: boolean;
  /** what the preview saw (the store's change count): a restore after anything changed asks again */
  basis: number;
}
export const masteredIn = (s: SaveV1): number => masteredCount(s.learn.lessons);
