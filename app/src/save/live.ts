// Reading the live app's save, READ-ONLY. Nothing here writes; the store copies what it reads into gsnext.save.
import { LESSON_IDS, LIVE_KEYS, NEXT_KEYS } from './ids';
import { decodeJSON, LEGACY_VERSION, sanitizeLegacy } from './legacy';
import { fromLegacy, parseThemePref } from './model';
import type { StorageAdapter } from './storage';
import type { ImportSource, LegacyStored, SaveV1 } from './types';

export interface LiveSave {
  progress: LegacyStored;
  source: ImportSource;
  /** the raw text read ('' when there was none) */
  text: string;
  fingerprint: string;
  /** the raw record has every section the old app (version 7) and this app's copy always write (isWholeLegacy) */
  whole: boolean;
}

const isPlain = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);
const isRecord = (L: unknown): boolean => isPlain(L) && typeof L.mastered === 'boolean' && Array.isArray(L.attempts);

/**
 * Is this raw 'stillgrid-training' record whole: every section the old app's save (toStored, version 7) and this app's
 * copy of it (toLegacy) always write, with every skill a record? Both rewrite the whole key on every save, so a record
 * missing any of it (`{}`, `{"v":7,"lessons":{}}`) is damaged, not a save the old app made: it must never stand in
 * for the healthy save's open puzzles, settings or place (Codex re-review #1).
 */
export function isWholeLegacy(raw: unknown): boolean {
  if (!isPlain(raw) || raw.v !== LEGACY_VERSION) return false;
  const lessons = raw.lessons;
  return (
    typeof raw.theme === 'string' &&
    typeof raw.where === 'string' &&
    typeof raw.welcomed === 'boolean' &&
    (raw.last === null || isPlain(raw.last)) &&
    Array.isArray(raw.days) &&
    Array.isArray(raw.folded) &&
    ['prefs', 'play', 'sessions', 'keep', 'how', 'streak'].every((k) => isPlain(raw[k])) &&
    isPlain(lessons) &&
    LESSON_IDS.every((id) => isRecord(lessons[id]))
  );
}

/** the last few texts fingerprinted: a load takes the same texts' fingerprints several times */
const printed = new Map<string, string>();

/** A short fingerprint of a saved text (FNV-1a + length): equal texts give equal fingerprints. */
export function fingerprint(text: string): string {
  if (!text) return '';
  const known = printed.get(text);
  if (known !== undefined) return known;
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  const f = (h >>> 0).toString(36) + '.' + text.length.toString(36);
  if (printed.size >= 8) printed.delete(printed.keys().next().value as string);
  printed.set(text, f);
  return f;
}

/**
 * The live app's save as the live app itself loads it (readProgress in js/progress.js): 'stillgrid-training', else
 * the older 'stillgrid-training-v1', each only if it holds JSON that isn't empty (null, 0, false, ''). `current`: after
 * the switch, when that key holds a copy this app's version wrote (or the live app, which writes every section too),
 * so a section it lacks is damage (sanitizeLegacy).
 */
export function readLiveSave(adapter: StorageAdapter, current = false): LiveSave {
  for (const [key, source] of [
    [LIVE_KEYS.store, 'stillgrid-training'],
    [LIVE_KEYS.oldStore, 'stillgrid-training-v1'],
  ] as const) {
    const text = adapter.get(key);
    const raw = decodeJSON(text);
    if (raw && text !== null)
      return {
        progress: sanitizeLegacy(raw, current),
        source,
        text,
        fingerprint: fingerprint(text),
        whole: isWholeLegacy(raw),
      };
  }
  return { progress: sanitizeLegacy(null), source: 'none', text: '', fingerprint: '', whole: false };
}

/**
 * The first run's save: the live app's progress and settings, plus the theme chosen in the preview before this module
 * existed (step 1's gsnext.theme), which is newer than the live app's.
 */
export function importFromLive(adapter: StorageAdapter, now: number): SaveV1 {
  const live = readLiveSave(adapter);
  const save = fromLegacy(live.progress, {
    now,
    meta: { createdAt: now, importedFrom: live.source, liveFingerprint: live.fingerprint },
  });
  const t = adapter.get(NEXT_KEYS.theme);
  if (t === 'light' || t === 'dark' || t === 'auto') save.settings.theme = parseThemePref(t);
  return save;
}
