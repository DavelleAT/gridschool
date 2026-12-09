// Reading the live app's save, READ-ONLY. Nothing here writes; the store copies what it reads into gsnext.save.
import { LIVE_KEYS, NEXT_KEYS } from './ids';
import { decodeJSON, sanitizeLegacy } from './legacy';
import { fromLegacy, parseThemePref } from './model';
import type { StorageAdapter } from './storage';
import type { ImportSource, LegacyStored, SaveV1 } from './types';

export interface LiveSave {
  progress: LegacyStored;
  source: ImportSource;
  /** the raw text read ('' when there was none) */
  text: string;
  fingerprint: string;
}

/** A short fingerprint of a saved text (FNV-1a + length): equal texts give equal fingerprints. */
export function fingerprint(text: string): string {
  if (!text) return '';
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return (h >>> 0).toString(36) + '.' + text.length.toString(36);
}

/**
 * The live app's save as the live app itself loads it (readProgress in js/progress.js): 'stillgrid-training', else
 * the older 'stillgrid-training-v1', each only if it holds JSON that isn't empty (null, 0, false, '').
 */
export function readLiveSave(adapter: StorageAdapter): LiveSave {
  for (const [key, source] of [
    [LIVE_KEYS.store, 'stillgrid-training'],
    [LIVE_KEYS.oldStore, 'stillgrid-training-v1'],
  ] as const) {
    const text = adapter.get(key);
    const raw = decodeJSON(text);
    if (raw && text !== null) return { progress: sanitizeLegacy(raw), source, text, fingerprint: fingerprint(text) };
  }
  return { progress: sanitizeLegacy(null), source: 'none', text: '', fingerprint: '' };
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
