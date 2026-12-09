// Theme: light, dark or auto (follows the phone, live). The choice is saved under THEME_KEY; the resolved theme is
// set as data-theme on <html> (tokens.css keys every color off it) and the browser bar color follows it.
// index.html runs the same rules before first paint (no flash); keep the two in step.
// Step 3 (the save module) may move the saved choice into the app's save; the store's API stays the same.
import { useSyncExternalStore } from 'react';

export type ThemePref = 'light' | 'dark' | 'auto';
export type Theme = 'light' | 'dark';

/** Namespaced so the preview never touches the live app's keys (stillgrid-training, gridschool-tab...). */
export const THEME_KEY = 'gsnext.theme';
export const THEME_PREFS: readonly ThemePref[] = ['light', 'dark', 'auto'];
/** The page background per theme, for the browser bar (meta theme-color). Same as --bg in tokens.css. */
export const THEME_COLOR: Record<Theme, string> = { light: '#f5f3fb', dark: '#0e0c1d' };

export function parsePref(value: unknown): ThemePref {
  return value === 'light' || value === 'dark' || value === 'auto' ? value : 'auto';
}

export function resolveTheme(pref: ThemePref, systemDark: boolean): Theme {
  if (pref === 'auto') return systemDark ? 'dark' : 'light';
  return pref;
}

function readStoredPref(): ThemePref {
  try {
    return parsePref(localStorage.getItem(THEME_KEY));
  } catch {
    return 'auto';
  }
}

export interface ThemeState {
  pref: ThemePref;
  theme: Theme;
}

const darkQuery = (): MediaQueryList | null =>
  typeof window !== 'undefined' && typeof window.matchMedia === 'function'
    ? window.matchMedia('(prefers-color-scheme: dark)')
    : null;

const listeners = new Set<() => void>();
let state: ThemeState = { pref: 'auto', theme: 'light' };
let started = false;

function apply(next: ThemeState): void {
  const root = document.documentElement;
  root.dataset.theme = next.theme;
  root.dataset.themePref = next.pref;
  for (const meta of document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')) {
    meta.content = THEME_COLOR[next.theme];
  }
}

function update(pref: ThemePref): void {
  const theme = resolveTheme(pref, darkQuery()?.matches ?? false);
  if (pref !== state.pref || theme !== state.theme) state = { pref, theme };
  apply(state);
  for (const l of listeners) l();
}

function start(): void {
  if (started) return;
  started = true;
  // the phone switched light/dark: only matters for auto, but re-resolving is cheap
  darkQuery()?.addEventListener('change', () => {
    update(state.pref);
  });
  // another tab changed the choice
  window.addEventListener('storage', (e) => {
    if (e.key === THEME_KEY) update(parsePref(e.newValue));
  });
  update(readStoredPref());
}

export function setThemePref(pref: ThemePref): void {
  start();
  try {
    localStorage.setItem(THEME_KEY, pref);
  } catch {
    /* private mode: the choice holds for this visit */
  }
  update(pref);
}

export function getThemeState(): ThemeState {
  start();
  return state;
}

function subscribe(listener: () => void): () => void {
  start();
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** The current choice and the theme it resolves to; re-renders when either changes. */
export function useTheme(): ThemeState & { setPref: (pref: ThemePref) => void } {
  const s = useSyncExternalStore(subscribe, getThemeState, getThemeState);
  return { ...s, setPref: setThemePref };
}

/** Tests only: forget everything so each test starts fresh. */
export function resetThemeForTests(): void {
  started = false;
  listeners.clear();
  state = { pref: 'auto', theme: 'light' };
}
