// Hash routing: #/today, #/learn, #/play, #/settings, with optional extra parts (#/learn/skill-3 gives
// rest = ['skill-3']). Hash URLs need no server rewrite, which GitHub Pages can't do.
// To add a screen: add its id to SCREENS, a component in src/screens/, and a row in src/shell/screens.ts.
import { useSyncExternalStore } from 'react';

export const SCREENS = ['today', 'learn', 'play', 'settings', 'keep', 'welcome', 'intro'] as const;
export type ScreenId = (typeof SCREENS)[number];
export const DEFAULT_SCREEN: ScreenId = 'today';

export interface Route {
  screen: ScreenId;
  rest: string[];
}

const isScreen = (s: string | undefined): s is ScreenId => SCREENS.includes(s as ScreenId);

export function parseHash(hash: string): Route {
  const parts = hash
    .replace(/^#\/?/, '')
    .split('/')
    .filter(Boolean)
    .map((p) => decodeURIComponent(p));
  const [first, ...rest] = parts;
  return isScreen(first) ? { screen: first, rest } : { screen: DEFAULT_SCREEN, rest: [] };
}

export function hrefFor(screen: ScreenId, ...rest: string[]): string {
  return '#/' + [screen, ...rest].map((p) => encodeURIComponent(p)).join('/');
}

export function navigate(screen: ScreenId, ...rest: string[]): void {
  window.location.hash = hrefFor(screen, ...rest);
}

let cachedHash: string | null = null;
let cachedRoute: Route = { screen: DEFAULT_SCREEN, rest: [] };
function getRoute(): Route {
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
