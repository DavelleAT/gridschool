// The switch (plan step 8): the new app takes over /gridschool/ and with it the live app's keys. Runs only when
// OWN_LIVE_KEYS is on (config.ts; on since step 8), only in the tab that saves (the store calls it as the writer,
// after the writer has taken the live app's tab claim, so a live-app tab still open can't save; see writer.ts).
//
// 1. Recovery first: an unreadable preview save is kept aside (or nothing happens) and its last-good copy stands in.
// 2. The choice is made once and recorded (gsnext.switch), so a retry after a failure finishes the same switch:
//    - 'preview': the preview save, if the live save hasn't changed since the preview imported it, or there is none;
//    - 'merge': both changed (the player used the preview and the old app after it): the two are merged so nothing
//      either side made disappears (merge.ts, review B3). Both originals are parked first, exactly once
//      (gsnext.save.preview, gsnext.save.old-app); if that fails, nothing happens;
//    - 'live': only the live save (no preview save);  'fresh': nothing saved anywhere.
// 3. Writes gsnext.save, then 'stillgrid-training' in the live format (so a rollback to the old app keeps
//    everything), then gsnext.live-sync, then gsnext.switched. Only then 'stillgrid-training-v1' goes. If any write
//    fails, the switch runs again next load from the record and the parked copies, and the store doesn't write in the
//    meantime.
import { LIVE_KEYS, NEXT_KEYS } from './ids';
import { fingerprint, importFromLive, readLiveSave } from './live';
import { decodeJSON, sanitizeLegacy } from './legacy';
import { liveIsMoreRecent, mergeSaves } from './merge';
import { freshSave, fromLegacy, mended, parseSave, toLegacy } from './model';
import type { ParseResult } from './model';
import { withoutQuits } from './quit';
import type { StorageAdapter } from './storage';
import type { SaveV1 } from './types';

export const PREVIEW_ASIDE_KEY = 'gsnext.save.preview';
/** the old app's save as it was at a merge (the raw text), before the merged save replaced it */
export const OLD_APP_ASIDE_KEY = 'gsnext.save.old-app';
export const SWITCH_RECORD_KEY = 'gsnext.switch';

type Source = 'preview' | 'merge' | 'live' | 'fresh';
interface SwitchRecord {
  source: Source;
  liveFingerprint: string;
}

export interface SwitchResult {
  save: SaveV1;
  source: Source;
  /** false: it stopped (a write failed, or the preview save couldn't be kept); it runs again next load */
  done: boolean;
  /** why it couldn't start: the preview save is from a newer app, or unreadable and couldn't be kept aside */
  blocked?: 'newer' | 'unreadable';
}

function readRecord(text: string | null): SwitchRecord | null {
  if (!text) return null;
  try {
    const r = JSON.parse(text) as Partial<SwitchRecord>;
    if (
      (r.source === 'preview' || r.source === 'merge' || r.source === 'live' || r.source === 'fresh') &&
      typeof r.liveFingerprint === 'string'
    )
      return { source: r.source, liveFingerprint: r.liveFingerprint };
  } catch {
    /* not a record */
  }
  return null;
}

export function runSwitchMigration(adapter: StorageAdapter, now: number): SwitchResult {
  // 1. the preview save, recovered as a normal load would
  const text = adapter.get(NEXT_KEYS.save);
  const main = parseSave(text, now);
  let preview: SaveV1 | null = main.kind === 'ok' ? main.save : null;
  if (main.kind === 'unreadable' && text !== null) {
    const fallback = parseSave(adapter.get(NEXT_KEYS.lastGood), now);
    const stand = fallback.kind === 'ok' ? fallback.save : freshSave(now);
    if (main.reason === 'newer') return { save: stand, source: 'preview', done: false, blocked: 'newer' };
    const kept = adapter.get(NEXT_KEYS.corrupt) === text || adapter.set(NEXT_KEYS.corrupt, text);
    if (!kept) return { save: stand, source: 'preview', done: false, blocked: 'unreadable' };
    preview = fallback.kind === 'ok' ? fallback.save : null;
  }
  const live = readLiveSave(adapter);
  const parked = parseSave(adapter.get(PREVIEW_ASIDE_KEY), now);
  const aside = parked.kind === 'ok' ? parked.save : null;

  // 2. the choice, made once
  let record = readRecord(adapter.get(SWITCH_RECORD_KEY));
  if (!record) {
    const source: Source = preview
      ? live.source === 'none' || live.fingerprint === preview.meta.liveFingerprint
        ? 'preview'
        : 'merge'
      : live.source !== 'none'
        ? 'live'
        : 'fresh';
    // stopped before anything was written: show the progress that is there (the old app's, if no preview save), so the
    // player sees their progress and it counts as progress to protect (review 4, B5). Nothing is written from it.
    const stop = (): SwitchResult => ({ save: preview ?? importFromLive(adapter, now), source, done: false });
    // keep both originals before anything replaces them (once: an earlier attempt may have kept them already)
    if (source === 'merge') {
      if (!aside && !adapter.set(PREVIEW_ASIDE_KEY, JSON.stringify(preview))) return stop();
      if (adapter.get(OLD_APP_ASIDE_KEY) === null && !adapter.set(OLD_APP_ASIDE_KEY, live.text)) return stop();
    }
    record = { source, liveFingerprint: live.fingerprint };
    if (!adapter.set(SWITCH_RECORD_KEY, JSON.stringify(record))) return stop();
  }

  // the destination, the same on every attempt (from the parked copies, once there are any)
  let save: SaveV1;
  const app = aside ?? preview;
  if (record.source === 'merge' && app) {
    const parkedOld = adapter.get(OLD_APP_ASIDE_KEY);
    const oldRaw = parkedOld !== null ? decodeJSON(parkedOld) : null;
    const old = withoutQuits(fromLegacy(oldRaw ? sanitizeLegacy(oldRaw) : live.progress, { now }), app);
    save = mergeSaves(app, old, liveIsMoreRecent(app, old) ? 'live' : 'app', now);
    save.meta = {
      createdAt: app.meta.createdAt,
      importedFrom: live.source === 'none' ? app.meta.importedFrom : live.source,
      liveFingerprint: record.liveFingerprint,
    };
  } else if ((record.source === 'live' || record.source === 'merge') && live.source !== 'none') {
    // the new app's own extras come from a preview save that was kept aside, if there was one
    const extras = aside;
    save = fromLegacy(live.progress, {
      now,
      ...(extras ? { stats: extras.stats } : {}),
      meta: {
        createdAt: extras?.meta.createdAt ?? now,
        importedFrom: live.source,
        liveFingerprint: record.liveFingerprint,
      },
      rev: (extras?.rev ?? 0) + 1,
    });
    save = withOwnExtras(save, extras);
  } else save = preview ?? importFromLive(adapter, now); // nothing saved: a fresh save (a theme picked in step 1 kept)

  // 3. the writes; the completion mark last
  const liveText = JSON.stringify(toLegacy(save));
  const done =
    adapter.set(NEXT_KEYS.save, JSON.stringify(save)) &&
    adapter.set(LIVE_KEYS.store, liveText) &&
    adapter.set(NEXT_KEYS.liveSync, fingerprint(liveText)) &&
    adapter.set(NEXT_KEYS.switched, '1');
  if (done) adapter.remove(LIVE_KEYS.oldStore);
  return { save, source: record.source, done };
}

/**
 * After the switch, each time this app starts saving: has the live app saved since this app last wrote
 * 'stillgrid-training' (a rollback, then this app back again)? gsnext.live-sync names what this app last wrote there.
 * If the live key holds something else, the two saves are merged (merge.ts): nothing either side made is lost, and the
 * live app's side counts as the one used last (only one app saves at a time, and this app reconciles before it
 * writes again), unless that record is gone, when the saves' own dates decide. The new app's own extras (stats,
 * the intro) and the save's history come from `current`.
 * Null when the live key holds this save (or is as this app left it, or empty). If this app's save went further than
 * the live key (a write to it was refused, or a cached preview saved), the caller writes the live key again.
 */
export function reconcileFromLive(adapter: StorageAdapter, current: SaveV1, now: number): SaveV1 | null {
  const live = readLiveSave(adapter);
  if (live.source !== 'stillgrid-training') return null;
  if (live.fingerprint === fingerprint(JSON.stringify(toLegacy(current)))) return null;
  const synced = adapter.get(NEXT_KEYS.liveSync);
  if (live.fingerprint === synced) return null;
  // that copy can be from before a puzzle was quit here
  const old = withoutQuits(fromLegacy(live.progress, { now }), current);
  const recent = synced === null && !liveIsMoreRecent(current, old) ? 'app' : 'live';
  const save = mergeSaves(current, old, recent, now);
  save.meta = { ...current.meta, liveFingerprint: live.fingerprint };
  return save;
}

/**
 * Was the live key written from this very save, and by nobody since? Only then does it say what the save held: a copy
 * that's behind (a write to it was refused, a cached preview saved) may still have what the player has since erased.
 */
export const liveIsFrom = (adapter: StorageAdapter, save: SaveV1): boolean =>
  adapter.get(NEXT_KEYS.liveRev) === String(save.rev) &&
  adapter.get(NEXT_KEYS.liveSync) === fingerprint(adapter.get(LIVE_KEYS.store) ?? '');

/**
 * gsnext.save, read. A part that's missing or the wrong kind comes back from the live key, when that was written from
 * this very save. Never from the spare: that's an older save, and may have what the player has since erased.
 */
export function readSave(adapter: StorageAdapter, now: number): ParseResult & { mended?: true } {
  const text = adapter.get(NEXT_KEYS.save);
  const main = parseSave(text, now);
  if (main.kind !== 'ok' || text === null || !liveIsFrom(adapter, main.save)) return main;
  const save = mended(text, fromLegacy(readLiveSave(adapter).progress, { now }), now);
  return save ? { kind: 'ok', save, mended: true } : main;
}

/** What only the new app keeps beyond stats (the old app drops it): the beginner intro's state. */
function withOwnExtras(save: SaveV1, from: SaveV1 | null): SaveV1 {
  const intro = from?.app.intro;
  return intro && !save.app.intro ? { ...save, app: { ...save.app, intro } } : save;
}
