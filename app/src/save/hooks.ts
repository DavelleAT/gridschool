// React access to the save. One store per page, made on first use with localStorage; tests swap it.
import { useCallback, useSyncExternalStore } from 'react';
import { OWN_LIVE_KEYS } from './config';
import { localStorageAdapter } from './storage';
import { SaveStore } from './store';
import type { SaveV1, Settings } from './types';

let store: SaveStore | null = null;
let detach: (() => void) | null = null;

function attachLifecycle(s: SaveStore): () => void {
  if (typeof window === 'undefined') return () => undefined;
  // leaving or hiding the page writes what's waiting (phones may never come back to finish a timer)
  const flush = (): void => {
    s.flush();
  };
  const onVisibility = (): void => {
    if (document.visibilityState === 'hidden') s.flush();
  };
  window.addEventListener('pagehide', flush);
  document.addEventListener('visibilitychange', onVisibility);
  return () => {
    window.removeEventListener('pagehide', flush);
    document.removeEventListener('visibilitychange', onVisibility);
  };
}

/** The page's save store. */
export function getSaveStore(): SaveStore {
  if (!store) {
    store = new SaveStore({ adapter: localStorageAdapter({ allowLiveKeys: OWN_LIVE_KEYS }) });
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

/** The store's changes and backup tools, for event handlers. */
export function useSaveActions(): Pick<
  SaveStore,
  'update' | 'setSettings' | 'flush' | 'makeBackupCode' | 'checkRestore' | 'applyRestore'
> {
  return getSaveStore();
}
