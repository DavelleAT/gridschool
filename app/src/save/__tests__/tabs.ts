// Test helpers: several tabs on one origin's storage, and a Web Locks stand-in.
import type { MemoryAdapter } from '../storage';
import { LiveKeyError } from '../storage';
import { OWN_LIVE_KEYS } from '../config';
import { NEXT_PREFIX } from '../ids';

export interface Tabs {
  data: Map<string, string>;
  /** a new tab: its own adapter; another tab's writes reach it as storage events, a moment later (as in browsers) */
  tab(opts?: { allowLiveKeys?: boolean }): MemoryAdapter;
  /** runs after every successful write by any tab (to interleave another tab's write mid-commit) */
  onSet: ((key: string) => void) | null;
}

export function memoryTabs(init: Record<string, string> = {}): Tabs {
  const data = new Map(Object.entries(init));
  const listeners = new Map<MemoryAdapter, Set<(key: string | null) => void>>();
  const tell = (from: MemoryAdapter | null, key: string): void => {
    queueMicrotask(() => {
      for (const [tab, ls] of listeners) if (tab !== from) for (const l of ls) l(key);
    });
  };
  const tabs: Tabs = {
    data,
    onSet: null,
    tab(opts = {}) {
      const guard = (key: string): void => {
        if (!(opts.allowLiveKeys ?? OWN_LIVE_KEYS) && !key.startsWith(NEXT_PREFIX)) throw new LiveKeyError(key);
      };
      const mine = new Set<(key: string | null) => void>();
      const a: MemoryAdapter = {
        data,
        fail: false,
        writes: [],
        get: (key) => data.get(key) ?? null,
        set(key, value) {
          guard(key);
          if (a.fail) return false;
          const changed = data.get(key) !== value;
          data.set(key, value);
          a.writes.push(key);
          if (changed) tell(a, key);
          tabs.onSet?.(key);
          return true;
        },
        remove(key) {
          guard(key);
          const had = data.has(key);
          data.delete(key);
          a.writes.push(key);
          if (had) tell(a, key);
        },
        watch(listener) {
          mine.add(listener);
          return () => mine.delete(listener);
        },
        external(key, value) {
          if (value === null) data.delete(key);
          else data.set(key, value);
          tell(null, key);
        },
      };
      listeners.set(a, mine);
      return a;
    },
  };
  return tabs;
}

/** Let storage events and timers of `ms` run. */
export const settle = (ms = 0): Promise<void> => new Promise((r) => setTimeout(r, ms));

/** Web Locks (navigator.locks) for one lock name at a time: queued requests, steal. */
export function fakeLocks(): {
  request(name: string, options: { steal?: boolean }, cb: () => Promise<void>): Promise<unknown>;
} {
  let holder: { reject: (e: Error) => void } | null = null;
  const queue: (() => void)[] = [];
  const next = (): void => {
    if (!holder) queue.shift()?.();
  };
  return {
    request(_name, options, cb) {
      return new Promise((resolve, reject) => {
        const grant = (): void => {
          let done = false;
          const entry = {
            reject: (e: Error) => {
              if (!done) {
                done = true;
                reject(e);
              }
            },
          };
          holder = entry;
          void cb().then(() => {
            if (holder === entry) {
              holder = null;
              done = true;
              resolve(undefined);
              next();
            }
          });
        };
        if (options.steal) {
          const h = holder;
          holder = null;
          h?.reject(new DOMException('stolen', 'AbortError'));
          grant();
        } else if (!holder)
          // granted a moment later, as in browsers (unless someone got it first)
          queueMicrotask(() => {
            if (holder) queue.push(grant);
            else grant();
          });
        else queue.push(grant);
      });
    },
  };
}
