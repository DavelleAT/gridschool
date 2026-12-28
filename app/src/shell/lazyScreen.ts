// Lazily loaded screens that survive going offline. A screen's code arrives when it's first opened; offline, before
// the service worker has saved it, that load fails. React.lazy keeps a failed load failed for good (the error
// screen until a reload), and Vite throws "Unable to preload CSS". Instead:
// - offline, a failed load waits for the connection and tries again (the loading screen shows meanwhile);
// - online, a failed load is a real error, as before (the error screen);
// - once the first screen is up, every screen's code is fetched while idle, so opening one offline later works
//   even before the service worker controls the page.
import { lazy, useEffect, useSyncExternalStore, type ComponentType, type LazyExoticComponent } from 'react';

import { download } from './download';

type Load<T> = () => Promise<{ default: T }>;

const online = () =>
  new Promise<void>((resolve, reject) => {
    const resume = () => {
      clearTimeout(timer);
      resolve();
    };
    const timer = window.setTimeout(() => {
      window.removeEventListener('online', resume);
      reject(new Error('Failed to fetch while offline'));
    }, 20000);
    window.addEventListener('online', resume, { once: true });
  });

export function loadWhenOnline<T>(load: Load<T>): Load<T> {
  return async function attempt(): Promise<{ default: T }> {
    try {
      return await download(load());
    } catch (e) {
      if (navigator.onLine) throw e;
      await online();
      return attempt();
    }
  };
}

const loaders: Load<unknown>[] = [];
let warmed = false;
const idle = (fn: () => void) => {
  if ('requestIdleCallback' in window) window.requestIdleCallback(fn, { timeout: 3000 });
  else setTimeout(fn, 1500);
};

// The first screen gets the connection to itself. What's fetched for later (the other screens, and the worker's offline
// copy) waits until it's up, or ten seconds if it never comes: a browser waiting for a download counts as idle.
let up: () => void = () => undefined;
export const firstScreen = new Promise<void>((resolve) => {
  up = resolve;
  setTimeout(resolve, 10000);
});
/** Goes beside a screen, inside its Suspense: it's on the page once the screen is. */
export function ScreenUp(): null {
  useEffect(() => {
    up();
  }, []);
  return null;
}

/** For later: once the first screen is up and the browser is idle. */
export const warmLater = (fn: () => void) =>
  void firstScreen.then(() => {
    idle(fn);
  });

/** Code that's already here, given to React.lazy at once: a promise would show one empty frame first (D13: a blank page
 *  between the solve and Mastered). */
const now = <T>(value: T) =>
  ({
    then: (ok: (v: T) => void) => {
      ok(value);
    },
  }) as Promise<T>;

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- React.lazy's own bound: any props
export function lazyScreen<T extends ComponentType<any>>(load: Load<T>): LazyExoticComponent<T> {
  let got: { default: T } | null = null;
  const fetch = loadWhenOnline(load);
  const safe: Load<T> = async () => (got = await fetch());
  loaders.push(safe);
  // registered after the warm-up started (a lesson's steps, once Learn's code is in): warmed too
  if (warmed) warmLater(() => void safe().catch(() => undefined));
  return lazy(() => {
    if (got) return now(got);
    const load = safe();
    // after React's own listener, which it adds as soon as this returns
    queueMicrotask(() => void load.then(arrived, () => undefined));
    return load;
  });
}

// A screen someone is waiting for. Left to itself, React keeps a loading page up for 300 ms, even when the screen's
// code arrives in 20, and ours is empty for its first 250 (Waiting). Drawing the app again shows the screen at once.
let arrivals = 0;
const drawn = new Set<() => void>();
function arrived() {
  arrivals++;
  for (const draw of drawn) draw();
}
const onArrival = (draw: () => void) => {
  drawn.add(draw);
  return () => void drawn.delete(draw);
};
/**
 * Draws the component that uses it again when a screen someone was waiting for has arrived. Not before this tab knows
 * whether it saves (`ready`): until then a tap on Keep playing would do nothing.
 */
export const useArrivals = (ready: boolean): number => useSyncExternalStore(onArrival, () => (ready ? arrivals : 0));

/** Fetches every screen's code once the first is up and the browser is idle. Failures are left for the screen to meet. */
export function warmScreens(): void {
  if (warmed || typeof window === 'undefined') return;
  warmed = true;
  warmLater(() => {
    for (const l of loaders) l().catch(() => undefined);
  });
}
