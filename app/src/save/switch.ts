// The switch (plan step 8): the new app takes over /gridschool/ and with it the live app's keys. Runs only when
// OWN_LIVE_KEYS is on (config.ts; OFF until step 8), only in the tab that saves (the store calls it as the writer,
// after the writer has taken the live app's tab claim, so a live-app tab still open can't save; see writer.ts).
//
// 1. Recovery first: an unreadable preview save is kept aside (or nothing happens) and its last-good copy stands in.
// 2. The choice is made once and recorded (gsnext.switch), so a retry after a failure finishes the same switch:
//    - the preview save, if the live save hasn't changed since the preview imported it, or there is no live save;
//    - otherwise the live save (the player kept playing the live app). The preview save is kept aside in
//      gsnext.save.preview before anything replaces it, exactly once; if that fails, nothing happens.
// 3. Writes gsnext.save, then 'stillgrid-training' in the live format (so a rollback to the old app keeps
//    everything), then gsnext.switched. Only then 'stillgrid-training-v1' goes. If any write fails, the switch runs
//    again next load from the record, and the store doesn't write in the meantime.
import { LIVE_KEYS, NEXT_KEYS } from './ids';
import { fingerprint, importFromLive, readLiveSave } from './live';
import { freshSave, fromLegacy, parseSave, toLegacy } from './model';
import type { StorageAdapter } from './storage';
import type { SaveV1 } from './types';

export const PREVIEW_ASIDE_KEY = 'gsnext.save.preview';
export const SWITCH_RECORD_KEY = 'gsnext.switch';

type Source = 'preview' | 'live' | 'fresh';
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
      (r.source === 'preview' || r.source === 'live' || r.source === 'fresh') &&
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
    const source: Source =
      preview && (live.source === 'none' || live.fingerprint === preview.meta.liveFingerprint)
        ? 'preview'
        : live.source !== 'none'
          ? 'live'
          : 'fresh';
    const stop = (): SwitchResult => ({ save: preview ?? freshSave(now), source, done: false });
    // keep the preview save before anything replaces it (once: an earlier attempt may have kept it already)
    if (source !== 'preview' && preview && !aside && !adapter.set(PREVIEW_ASIDE_KEY, JSON.stringify(preview)))
      return stop();
    record = { source, liveFingerprint: live.fingerprint };
    if (!adapter.set(SWITCH_RECORD_KEY, JSON.stringify(record))) return stop();
  }

  // the destination, the same on every attempt
  let save: SaveV1;
  if (record.source === 'live' && live.source !== 'none') {
    // the new app's own extras come from the preview save that was kept aside, if there was one
    const extras = aside ?? (preview && preview.meta.liveFingerprint !== record.liveFingerprint ? preview : null);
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
 * After the switch, each time this app starts saving: if 'stillgrid-training' isn't what this app last wrote there
 * (gsnext.live-sync), the live app has saved since (a rollback, then this app back again). Its save comes first for
 * everything it keeps; the new app's own extras (stats, Numbers left, the intro) and the save's history come from
 * `current`.
 * Null when the live key is as this app left it (or empty).
 */
export function reconcileFromLive(adapter: StorageAdapter, current: SaveV1, now: number): SaveV1 | null {
  const live = readLiveSave(adapter);
  if (live.source !== 'stillgrid-training') return null;
  const synced = adapter.get(NEXT_KEYS.liveSync) ?? fingerprint(JSON.stringify(toLegacy(current)));
  if (live.fingerprint === synced) return null;
  return withOwnExtras(
    fromLegacy(live.progress, {
      now,
      numbersLeft: current.settings.numbersLeft,
      stats: current.stats,
      meta: { ...current.meta, liveFingerprint: live.fingerprint },
      rev: current.rev + 1,
    }),
    current,
  );
}

/** What only the new app keeps beyond stats and Numbers left (the old app drops it): the beginner intro's state. */
function withOwnExtras(save: SaveV1, from: SaveV1 | null): SaveV1 {
  const intro = from?.app.intro;
  return intro && !save.app.intro ? { ...save, app: { ...save.app, intro } } : save;
}
