// React access to the save. One store per page, made on first use with localStorage; tests swap it.
import { useCallback, useSyncExternalStore } from 'react';
import { OWN_LIVE_KEYS } from './config';
import { localStorageAdapter } from './storage';
import { SaveStore } from './store';
import { browserLocks, tabWriter } from './writer';
import type { SaveStatus } from './store';
import type { SaveV1, Settings } from './types';

let store: SaveStore | null = null;
let detach: (() => void) | null = null;

function attachLifecycle(s: SaveStore): () => void {
  if (typeof window === 'undefined') return () => undefined;
  // leaving or hiding the page writes what's waiting (phones may never come back to finish a timer)
  // leaving the page also gives the claim back, so another tab can save at once; back from the cache, ask again
  const flush = (): void => {
    s.pause();
  };
  const onShow = (e: PageTransitionEvent): void => {
    if (e.persisted) s.takeOver();
  };
  const onVisibility = (): void => {
    if (document.visibilityState === 'hidden') s.leaving();
  };
  window.addEventListener('pagehide', flush);
  window.addEventListener('pageshow', onShow);
  document.addEventListener('visibilitychange', onVisibility);
  return () => {
    window.removeEventListener('pagehide', flush);
    window.removeEventListener('pageshow', onShow);
    document.removeEventListener('visibilitychange', onVisibility);
  };
}

/** The page's save store. */
export function getSaveStore(): SaveStore {
  if (!store) {
    const adapter = localStorageAdapter({ allowLiveKeys: OWN_LIVE_KEYS });
    // one tab saves at a time: Web Locks where the browser has them, the storage claim always
    const writer = tabWriter(adapter, { locks: browserLocks(), liveTabKeys: OWN_LIVE_KEYS });
    store = new SaveStore({ adapter, writer });
    detach = attachLifecycle(store);
  }
  return store;
}

/** Tests only: use this store (or, with none, forget the current one so the next use loads fresh). */
export function setSaveStoreForTests(next: SaveStore | null): void {
  detach?.();
  detach = null;
  store?.dispose(false);
  store = next;
}

const subscribe = (l: () => void): (() => void) => getSaveStore().subscribe(l);
const snapshot = (): SaveV1 => getSaveStore().get();

/**
 * Part of the save; re-renders when it changes. Pick a section or a value (s => s.learn.lessons, s => s.stats):
 * untouched sections keep their identity between changes, so selecting one is cheap.
 */
export function useSave<T>(select: (s: SaveV1) => T): T {
  return useSyncExternalStore(
    subscribe,
    () => select(snapshot()),
    () => select(snapshot()),
  );
}

/** The settings, and a setter for any of them. */
export function useSettings(): [Settings, (patch: Partial<Settings>) => void] {
  const settings = useSave((s) => s.settings);
  const set = useCallback((patch: Partial<Settings>) => {
    getSaveStore().setSettings(patch);
  }, []);
  return [settings, set];
}

const statusSnapshot = (): SaveStatus => getSaveStore().getStatus();

/**
 * Whether this tab saves, and what to do if not:
 *  - writer 'starting': this tab is still finding out if it saves (a moment; longer while another tab hands over).
 *    Changes are ignored until it is 'active', so keep editing (boards, answers, settings) disabled until then
 *  - canSave false with writer 'elsewhere': Gridschool is open in another tab; show the cover, takeOver() = Use this tab
 *  - saveFailed: storage refused the latest changes (full, or blocked); they're only in memory
 *  - blocked 'newer' / 'unreadable': the stored save can't be read by this version; replaceUnreadable() only when the
 *    player chooses to replace it
 *  - blocked 'unreadable' / 'switch' / 'storage': storage refuses; retry() tries again, and with nothing to lose
 *    playWithoutSaving() lets the player play on (status.temporary) without saving
 */
export function useSaveStatus(): SaveStatus & {
  takeOver: () => void;
  replaceUnreadable: () => boolean;
  /** storage refused: try the claim, the switch and any kept changes again (B5) */
  retry: () => void;
  /** nothing can be saved and there's nothing to lose: play on, clearly without saving (B5) */
  playWithoutSaving: () => boolean;
} {
  const status = useSyncExternalStore(subscribe, statusSnapshot, statusSnapshot);
  const store = getSaveStore();
  return {
    ...status,
    takeOver: store.takeOver,
    replaceUnreadable: store.replaceUnreadable,
    retry: store.retry,
    playWithoutSaving: store.playWithoutSaving,
  };
}

/** The store's changes and backup tools, for event handlers. */
export function useSaveActions(): Pick<
  SaveStore,
  | 'update'
  | 'setSettings'
  | 'flush'
  | 'makeBackupCode'
  | 'checkRestore'
  | 'applyRestore'
  | 'takeOver'
  | 'startOver'
  | 'getStatus'
> {
  return getSaveStore();
}
