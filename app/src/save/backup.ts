// Backup codes, in the live app's format both ways: 'GS1.' + base64url(deflate-raw(JSON)), or 'GS0.' + base64url(JSON)
// where the browser can't compress. The JSON is the live app's stored save minus unfinished games and sessions
// (see makeBackupCode / readBackupCode in the live app's js/app.js). A code from the live app restores here, and a
// code from here restores in the live app. Three extras ride along that the live app ignores: prefs.numbersLeft,
// stats and games (every unfinished Play puzzle, one per difficulty, without its undo steps: T3).
import { LESSON_IDS } from './ids';
import { LEGACY_VERSION, sanitizeLegacy } from './legacy';
import { LESSON_COUNT, fromLegacy, masteredCount, playGameKey, readPlayGame, sanitizeStats, toLegacy } from './model';
import type { LegacyStored, SaveV1, Stats } from './types';

/** What a player reads, word for word as the live app says it. */
export const RESTORE_MESSAGES = {
  empty: 'Paste a backup code first.',
  newer: 'This code is from a newer Gridschool. Close and reopen the app to update it, then try again.',
  bad: 'That code didn’t work. Copy the whole thing, starting with GS.',
  cantSave: 'Couldn’t save on this device. Your progress wasn’t changed.',
  /** the live app's tab cover line: another tab saves, this one is read-only */
  otherTab: 'Gridschool is open in another tab.',
  /** new: progress changed between the preview and Yes, replace (draft copy, for the owner to check) */
  changed: 'Your progress just changed. Tap Restore again.',
  restored: (mastered: number): string =>
    'Restored ✓ ' + String(mastered) + ' / ' + String(LESSON_COUNT) + ' mastered.',
} as const;

const b64 = (u8: Uint8Array): string => {
  let t = '';
  for (let k = 0; k < u8.length; k += 8192) t += String.fromCharCode(...u8.subarray(k, k + 8192));
  return btoa(t).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};
const unb64 = (t: string): Uint8Array =>
  Uint8Array.from(atob(t.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));

async function pipe(u8: Uint8Array, stream: CompressionStream | DecompressionStream): Promise<Uint8Array> {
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
    parts.push(value);
    size += value.length;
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
  return {
    v,
    theme,
    prefs: { ...prefs, numbersLeft: s.settings.numbersLeft },
    play,
    lessons,
    days,
    last,
    welcomed,
    keep,
    how,
    streak,
    stats: s.stats,
    games: openGames(s),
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
const GAME_KEY = /^play:[0-3]:\d+$/;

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

export type CodeError = 'format' | 'shape' | 'newer';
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
  numbersLeft: boolean | null;
  stats: Stats | null;
  /** unfinished Play puzzles, when the code carries them ('play:<level>:<n>' -> the saved game) */
  games: Record<string, unknown>;
}

/**
 * A code read with the live app's guard: never read a code it can't understand as empty progress (that would replace
 * the save with nothing). A code from a newer Gridschool throws 'newer'; a made-up version, lessons kept by id with
 * none this version knows, junk, or a broken code throws.
 */
export async function readBackupCode(code: string): Promise<DecodedCode> {
  const m = /^GS([01])\.([A-Za-z0-9_-]+)$/.exec(code.replace(/\s+/g, ''));
  if (!m) throw new BackupCodeError('format');
  let raw: unknown;
  try {
    let u8 = unb64(m[2] ?? '');
    if (m[1] === '1') u8 = await pipe(u8, new DecompressionStream('deflate-raw'));
    raw = JSON.parse(new TextDecoder().decode(u8));
  } catch {
    throw new BackupCodeError('unreadable');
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
  const prefs = r.prefs;
  const numbersLeft =
    typeof prefs === 'object' && prefs !== null && typeof (prefs as Record<string, unknown>).numbersLeft === 'boolean'
      ? ((prefs as Record<string, unknown>).numbersLeft as boolean)
      : null;
  return {
    progress: sanitizeLegacy(raw),
    numbersLeft,
    stats: typeof r.stats === 'object' && r.stats !== null ? sanitizeStats(r.stats) : null,
    games:
      typeof r.games === 'object' && r.games !== null && !Array.isArray(r.games)
        ? Object.fromEntries(
            Object.entries(r.games).filter(([k, g]) => GAME_KEY.test(k) && typeof g === 'object' && g !== null),
          )
        : {},
  };
}

/** The player-facing message for a code that failed. */
export const restoreErrorMessage = (e: unknown): string =>
  e instanceof BackupCodeError && e.code === 'newer' ? RESTORE_MESSAGES.newer : RESTORE_MESSAGES.bad;

/**
 * The save a restore would leave, from a decoded code and this device's save. Like the live app: the code replaces
 * progress and settings, Practice and lesson sessions go (codes don't carry them), Welcome counts as done. The code's
 * unfinished Play puzzles come back (a code from the live app has none). This
 * device keeps its own numbersLeft when the code has none (a live-app code), and its history of where the save came
 * from.
 */
export function restoredSave(current: SaveV1, d: DecodedCode, where: 'home' | 'play' = 'home'): SaveV1 {
  const next = fromLegacy(
    { ...d.progress, welcomed: true, where, sessions: { ...d.games } },
    {
      numbersLeft: d.numbersLeft ?? current.settings.numbersLeft,
      stats: d.stats ?? current.stats,
      meta: current.meta,
      rev: current.rev,
    },
  );
  if (current.app.intro) next.app.intro = current.app.intro;
  return next;
}

export interface RestorePreview {
  /** the save the restore would write */
  pending: SaveV1;
  masteredHere: number;
  masteredInCode: number;
  /** false: this device has nothing to lose, so the live app restores without asking */
  askFirst: boolean;
  /** what the preview saw (the store's change count): a restore after anything changed asks again */
  basis: number;
}
export const masteredIn = (s: SaveV1): number => masteredCount(s.learn.lessons);
