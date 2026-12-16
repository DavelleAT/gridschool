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
import { freshSave, fromLegacy, parseSave, toLegacy } from './model';
import type { StorageAdapter } from './storage';
import type { SaveV1 } from './types';

export const PREVIEW_ASIDE_KEY = 'gsnext.save.preview';
/** the old app's save as it was at a merge (the raw text), before the merged save replaced it */
export const OLD_APP_ASIDE_KEY = 'gsnext.save.old-app';
export const SWITCH_RECORD_KEY = 'gsnext.switch';
/**
 * gsnext.live-sync while a Start over or a restore is being written: this prefix, then the fingerprint of what the old
 * app's key held before it. Written first, so if the old app's key then refuses the replacement, that key is known to
 * hold progress the player replaced: recovery doesn't merge it in, and a later start doesn't take it for the old app's
 * own play; it is written again instead (Codex R1 #6).
 */
export const REPLACED_MARK = 'replaced:';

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
    // player sees their progress and it counts as progress to protect (review 4, B5)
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
    const old = fromLegacy(oldRaw ? sanitizeLegacy(oldRaw) : live.progress, { now });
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
      ...(extras ? { numbersLeft: extras.settings.numbersLeft, stats: extras.stats } : {}),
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
 * Numbers left, the intro) and the save's history come from `current`.
 * Null when the live key holds this save (or is as this app left it, or empty). If this app's save went further than
 * the live key (a write to it was refused, or a cached preview saved), the caller writes the live key again.
 */
export function reconcileFromLive(adapter: StorageAdapter, current: SaveV1, now: number): SaveV1 | null {
  const live = readLiveSave(adapter, true);
  if (live.source !== 'stillgrid-training') return null;
  if (live.fingerprint === fingerprint(JSON.stringify(toLegacy(current)))) return null;
  const synced = adapter.get(NEXT_KEYS.liveSync);
  // as this app left it, or as it was before a replacement this app made (the caller writes it again)
  if (live.fingerprint === synced || REPLACED_MARK + live.fingerprint === synced) return null;
  const old = fromLegacy(live.progress, { now });
  if (!live.whole) {
    // damaged (`{}`, a record missing sections): not a save the old app made, so never the side used last. The healthy
    // save's open puzzles, settings and place stay; progress only the damaged copy holds is kept. With nothing to add:
    // null, so nothing is written over the spare and the caller writes the old app's key again from the healthy save
    // (Codex re-review #1)
    const save = mergeSaves(current, old, 'app', now);
    const same = (s: SaveV1): string => JSON.stringify({ ...s, rev: 0, updatedAt: 0 });
    return same(save) === same(current) ? null : save;
  }
  const recent = synced === null && !liveIsMoreRecent(current, old) ? 'app' : 'live';
  const save = mergeSaves(current, old, recent, now);
  save.meta = { ...current.meta, liveFingerprint: live.fingerprint };
  return save;
}

/**
 * gsnext.live-sync.rev's text: the old app's key holds the copy of the save at `rev`, whose text has fingerprint `f`.
 * `fromLive`: that save took what the old app's key held before (a reconciliation), which the spare doesn't hold and
 * which nothing checked was whole (R1 fix pass 3).
 */
export const mirroredText = (f: string, rev: number, fromLive = false): string =>
  JSON.stringify(fromLive ? { f, rev, fromLive } : { f, rev });

export interface MirroredCopy {
  rev: number;
  fromLive: boolean;
}

/** Which save the old app's key holds, if gsnext.live-sync.rev names that copy; else null. */
export function mirroredCopy(adapter: StorageAdapter, f: string): MirroredCopy | null {
  const r = decodeJSON(adapter.get(NEXT_KEYS.liveSyncRev));
  if (typeof r !== 'object' || r === null) return null;
  const { f: at, rev, fromLive } = r as { f?: unknown; rev?: unknown; fromLive?: unknown };
  return at === f && Number.isInteger(rev) ? { rev: rev as number, fromLive: fromLive === true } : null;
}

/**
 * gsnext.save can't be used (broken, gone, not a save): the newest copy left wins (review 4, A1). After the switch every
 * save also goes to the old app's key, then gsnext.live-sync names what went there; when the two agree, that key holds
 * the latest save whose copy went through. The last-good copy holds the latest save too, unless its write (the spare,
 * which gives way first when storage is full) was refused, when it is older. Which of the two is newer is known from
 * gsnext.live-sync.rev (the rev of the save the old app's key holds):
 *  - the last-good copy is as new or newer (the old app's key refused the later writes, or it was written again from
 *    the same save read back damaged): null, the last-good copy as it is (Codex re-review #5: a stale copy must never
 *    undo a move the spare has; R1 fix pass 3: nor a copy of a save with the spare's rev that lost a game or a setting);
 *  - the old app's key is proven newer: gsnext.live-sync.rev names exactly this copy, with a higher rev, and it is this
 *    app's own save, not a reconciliation with what the old app's key held before (`fromLive`). The two are merged
 *    (merge.ts) so nothing either holds is lost: progress from both, settings, the open puzzles and the place in the
 *    app from the old app's key (it holds the move the spare's refused write missed: C4), the new app's own extras
 *    (stats, Numbers left, the intro, the history) from last-good;
 *  - anything else: which is newer isn't proven (no record, a record refused or lost, a stale record for another copy,
 *    or a `fromLive` copy, which may hold damage nothing checked). A copy only wins on proof (R1 fix pass 4, principle
 *    2): the spare's settings, open puzzles and place stay, and only progress the old app's key adds is merged in, read
 *    so that damage counts as missing (legacy.ts). Never less than the spare main keeps. `fromLive` is then true: the
 *    save took data nothing proved, so it never becomes the spare (store.ts) and a later recovery doesn't trust it.
 * Null as well: the old app's key isn't this app's own copy (empty, or the old app saved since: reconcileFromLive's
 * case), it is from before a Start over or a restore (gsnext.live-sync then starts with REPLACED_MARK), or it holds the
 * same save as last-good.
 */
export function recoverWithMirror(
  adapter: StorageAdapter,
  lastGood: SaveV1,
  now: number,
): { save: SaveV1; fromLive: boolean } | null {
  const live = readLiveSave(adapter, true);
  if (live.source !== 'stillgrid-training' || live.fingerprint !== adapter.get(NEXT_KEYS.liveSync)) return null;
  if (live.fingerprint === fingerprint(JSON.stringify(toLegacy(lastGood)))) return null;
  const at = mirroredCopy(adapter, live.fingerprint);
  if (at !== null && lastGood.rev >= at.rev) return null;
  const proven = at !== null && !at.fromLive;
  const save = mergeSaves(lastGood, fromLegacy(live.progress, { now }), proven ? 'live' : 'app', now);
  return { save, fromLive: !proven };
}

/** What only the new app keeps beyond stats and Numbers left (the old app drops it): the beginner intro's state. */
function withOwnExtras(save: SaveV1, from: SaveV1 | null): SaveV1 {
  const intro = from?.app.intro;
  return intro && !save.app.intro ? { ...save, app: { ...save.app, intro } } : save;
}
