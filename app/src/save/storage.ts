// Where a save lives. The store only talks to a StorageAdapter: localStorage today, a memory one in tests, and later
// an account adapter can sit behind the same interface (see STEP3-REPORT.md, "How accounts plug in").
import { OWN_LIVE_KEYS } from './config';
import { NEXT_PREFIX } from './ids';

export interface StorageAdapter {
  /** the stored text, or null when there is none or storage can't be read */
  get(key: string): string | null;
  /** false when it couldn't be saved (full, private mode, blocked) */
  set(key: string, value: string): boolean;
  remove(key: string): void;
  /** changes made somewhere else (another tab; later, another device). key null: everything was cleared. */
  watch(listener: (key: string | null) => void): () => void;
}

export class LiveKeyError extends Error {
  constructor(key: string) {
    super('gsnext: refusing to change "' + key + '": the live app owns it until the switch');
    this.name = 'LiveKeyError';
  }
}

export interface AdapterOptions {
  /**
   * Allow writing keys outside gsnext.* (the live app's). Defaults to OWN_LIVE_KEYS (on since the switch, plan step 8).
   * Off, any attempt to write, move or delete another key throws, so a bug can't touch the live app's save.
   */
  allowLiveKeys?: boolean;
}

function guard(key: string, opts: AdapterOptions): void {
  if (!(opts.allowLiveKeys ?? OWN_LIVE_KEYS) && !key.startsWith(NEXT_PREFIX)) throw new LiveKeyError(key);
}

/** localStorage, with cross-tab changes from the storage event. */
export function localStorageAdapter(opts: AdapterOptions = {}): StorageAdapter {
  return {
    get(key) {
      try {
        return localStorage.getItem(key);
      } catch {
        return null;
      }
    },
    set(key, value) {
      guard(key, opts);
      try {
        localStorage.setItem(key, value);
        return true;
      } catch {
        return false;
      }
    },
    remove(key) {
      guard(key, opts);
      try {
        localStorage.removeItem(key);
      } catch {
        /* nothing to do: it stays */
      }
    },
    watch(listener) {
      if (typeof window === 'undefined') return () => undefined;
      const on = (e: StorageEvent): void => {
        if (e.storageArea && e.storageArea !== localStorage) return;
        listener(e.key);
      };
      window.addEventListener('storage', on);
      return () => {
        window.removeEventListener('storage', on);
      };
    },
  };
}

/** In memory, for tests: `fail` makes writes fail, `external` simulates another tab writing. */
export interface MemoryAdapter extends StorageAdapter {
  data: Map<string, string>;
  fail: boolean;
  writes: string[];
  external(key: string, value: string | null): void;
}
export function memoryAdapter(init: Record<string, string> = {}, opts: AdapterOptions = {}): MemoryAdapter {
  const listeners = new Set<(key: string | null) => void>();
  const a: MemoryAdapter = {
    data: new Map(Object.entries(init)),
    fail: false,
    writes: [],
    get: (key) => a.data.get(key) ?? null,
    set(key, value) {
      guard(key, opts);
      if (a.fail) return false;
      a.data.set(key, value);
      a.writes.push(key);
      return true;
    },
    remove(key) {
      guard(key, opts);
      a.data.delete(key);
      a.writes.push(key);
    },
    watch(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    external(key, value) {
      if (value === null) a.data.delete(key);
      else a.data.set(key, value);
      for (const l of listeners) l(key);
    },
  };
  return a;
}
