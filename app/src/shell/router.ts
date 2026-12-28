// Hash routing: #/today, #/learn, #/play, #/settings, with optional extra parts (#/learn/skill-3 gives
// rest = ['skill-3']). Hash URLs need no server rewrite, which GitHub Pages can't do.
// To add a screen: add its id to SCREENS, a component in src/screens/, and a row in src/shell/screens.ts.
import { useSyncExternalStore } from 'react';

export const SCREENS = [
  'today',
  'learn',
  'play',
  'settings',
  'keep',
  'see',
  'welcome',
  'intro',
  'type',
  'from',
] as const;
export type ScreenId = (typeof SCREENS)[number];
export const DEFAULT_SCREEN: ScreenId = 'today';

export interface Route {
  screen: ScreenId;
  rest: string[];
}

const isScreen = (s: string | undefined): s is ScreenId => SCREENS.includes(s as ScreenId);

export function parseHash(hash: string): Route {
  const raw = hash.replace(/^#\/?/, '').split('/').filter(Boolean);
  let parts: string[];
  try {
    parts = raw.map((p) => decodeURIComponent(p));
  } catch {
    // a broken escape ('#%', from an old bookmark: the old app's addresses could carry any fragment): unknown. A
    // puzzle's link needs none, so its parts are taken as they are, and a broken end leaves the puzzle before it whole
    if (raw[0] !== 'from') return { screen: DEFAULT_SCREEN, rest: [] };
    parts = raw;
  }
  const [first, ...rest] = parts;
  return isScreen(first) ? { screen: first, rest } : { screen: DEFAULT_SCREEN, rest: [] };
}

export function hrefFor(screen: ScreenId, ...rest: string[]): string {
  return '#/' + [screen, ...rest].map((p) => encodeURIComponent(p)).join('/');
}

export function navigate(screen: ScreenId, ...rest: string[]): void {
  window.location.hash = hrefFor(screen, ...rest);
}

// ---- the trail: each history entry this tab makes gets a depth in history.state, and the trail remembers which
// address sits at each depth, so Close can step back to where a lesson was opened from instead of piling another
// entry on top (hunt B10: Today, Learn, a lesson, Close, then Back went to the lesson again).
const trail = new Map<number, string>();
let depth = 0;
// Who made the last move. A step back or forward the app didn't ask for is the browser's: its buttons, or a phone's edge
// swipe, which draws its own slide. Nothing of ours plays over that one (src/motion).
let asked = false;
let mover: 'app' | 'browser' = 'app';
export const movedBy = (): 'app' | 'browser' => mover;
function step(by: number): void {
  asked = true;
  window.history.go(by);
}
function stamp(): void {
  const st: unknown = window.history.state;
  const known = typeof st === 'object' && st !== null && typeof (st as { gsDepth?: unknown }).gsDepth === 'number';
  mover = known && !asked ? 'browser' : 'app';
  asked = false;
  if (known) {
    depth = (st as { gsDepth: number }).gsDepth;
  } else {
    depth = trail.size ? depth + 1 : 0;
    for (const d of [...trail.keys()]) if (d >= depth) trail.delete(d); // a new entry drops the ones ahead
    window.history.replaceState({ ...(st as object | null), gsDepth: depth }, '');
  }
  trail.set(depth, window.location.hash || '#/');
}
if (typeof window !== 'undefined') {
  stamp();
  window.addEventListener('hashchange', stamp);
}

/**
 * Leave a lesson for the screen it was opened from: step back over the lesson's own entries (its steps) when the
 * entry before them is that screen; otherwise go there as a new entry (a lesson opened from its address).
 */
export function closeTo(screen: ScreenId): void {
  for (let d = depth - 1; trail.has(d); d--) {
    const r = parseHash(trail.get(d) ?? '');
    if (r.screen === 'learn' && r.rest.length) continue; // still in a lesson
    if (r.screen === screen && !r.rest.length) {
      step(d - depth);
      return;
    }
    break;
  }
  navigate(screen);
}

/** Close a lesson: to Learn, or to the mix's ending when it was opened from there. */
export function closeLesson(): void {
  for (let d = depth - 1; trail.has(d); d--) {
    const r = parseHash(trail.get(d) ?? '');
    if (r.screen === 'learn' && r.rest.length) continue;
    if (r.screen === 'keep') {
      closeTo('keep');
      return;
    }
    break;
  }
  closeTo('learn');
}

/** Leave the screen you're on (all of its own steps) for wherever it was opened from; opened from its address, for
 *  `otherwise`. */
export function closeBack(otherwise: ScreenId): void {
  const here = getRoute().screen;
  for (let d = depth - 1; trail.has(d); d--) {
    if (parseHash(trail.get(d) ?? '').screen === here) continue;
    step(d - depth);
    return;
  }
  navigate(otherwise);
}

let cachedHash: string | null = null;
let cachedRoute: Route = { screen: DEFAULT_SCREEN, rest: [] };
export function getRoute(): Route {
  const h = window.location.hash;
  if (h !== cachedHash) {
    cachedHash = h;
    cachedRoute = parseHash(h);
  }
  return cachedRoute;
}

function subscribe(cb: () => void): () => void {
  window.addEventListener('hashchange', cb);
  return () => {
    window.removeEventListener('hashchange', cb);
  };
}

export function useRoute(): Route {
  return useSyncExternalStore(subscribe, getRoute, getRoute);
}
