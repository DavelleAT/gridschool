// The switch (plan step 8): the new app takes over /gridschool/ and with it the live app's keys. Runs once, only when
// OWN_LIVE_KEYS is on (config.ts; OFF until step 8). Tested in switch.test.ts.
//
// Which progress wins:
//  - the preview's save (gsnext.save), if the live save hasn't changed since the preview imported it (a preview
//    tester kept going in the preview), or there is no live save;
//  - otherwise the live save (the player kept playing the live app). A preview save that loses is kept aside in
//    gsnext.save.preview so nothing is thrown away.
// Then: gsnext.save is written; 'stillgrid-training' is rewritten in the live format (so a rollback to the old app
// keeps everything); only after that succeeds the old 'stillgrid-training-v1' and the old tab-claim keys go, and
// gsnext.switched is set. If writing gsnext.save fails, nothing else is touched and it runs again next time.
import { LIVE_KEYS, NEXT_KEYS } from './ids';
import { readLiveSave } from './live';
import { freshSave, fromLegacy, parseSave, toLegacy } from './model';
import type { StorageAdapter } from './storage';
import type { SaveV1 } from './types';

export const PREVIEW_ASIDE_KEY = 'gsnext.save.preview';

export interface SwitchResult {
  save: SaveV1;
  source: 'preview' | 'live' | 'fresh';
  /** false: a write failed; the live keys were left as they were and the migration runs again next load */
  done: boolean;
}

export function runSwitchMigration(adapter: StorageAdapter, now: number): SwitchResult {
  const live = readLiveSave(adapter);
  const parsed = parseSave(adapter.get(NEXT_KEYS.save), now);
  const preview = parsed.kind === 'ok' ? parsed.save : null;
  let save: SaveV1, source: SwitchResult['source'];
  if (preview && (live.source === 'none' || live.fingerprint === preview.meta.liveFingerprint)) {
    save = preview;
    source = 'preview';
  } else if (live.source !== 'none') {
    if (preview) adapter.set(PREVIEW_ASIDE_KEY, JSON.stringify(preview));
    save = fromLegacy(live.progress, {
      now,
      // the new app's own extras survive from the preview save, if there was one
      ...(preview ? { numbersLeft: preview.settings.numbersLeft, stats: preview.stats } : {}),
      meta: {
        createdAt: preview?.meta.createdAt ?? now,
        importedFrom: live.source,
        liveFingerprint: live.fingerprint,
      },
      rev: (preview?.rev ?? 0) + 1,
    });
    source = 'live';
  } else {
    save = freshSave(now);
    source = 'fresh';
  }
  const done =
    adapter.set(NEXT_KEYS.save, JSON.stringify(save)) &&
    adapter.set(LIVE_KEYS.store, JSON.stringify(toLegacy(save))) &&
    adapter.set(NEXT_KEYS.switched, '1');
  if (done) {
    adapter.remove(LIVE_KEYS.oldStore);
    adapter.remove(LIVE_KEYS.tab);
    adapter.remove(LIVE_KEYS.tabRequest);
  }
  return { save, source, done };
}
