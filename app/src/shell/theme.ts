// Theme: light, dark or auto (follows the phone, live). The choice lives in the save (settings.theme, src/save); the
// save also mirrors it to THEME_KEY, which index.html reads before first paint (no flash; keep the two in step).
// The resolved theme is set as data-theme on <html> (tokens.css keys every color off it) and the browser bar color
// follows it. Another tab's change arrives through the save.
import { useSyncExternalStore } from 'react';
import { getSaveStore, setSaveStoreForTests } from '../save/hooks';
import type { ThemePref } from '../save/types';
import { parseThemePref } from '../save/model';

export type { ThemePref };
export type Theme = 'light' | 'dark';

/** Namespaced so the preview never touches the live app's keys (stillgrid-training, gridschool-tab...). */
export const THEME_KEY = 'gsnext.theme';
export const THEME_PREFS: readonly ThemePref[] = ['light', 'dark', 'auto'];
/** The page background per theme, for the browser bar (meta theme-color). Same as --bg in tokens.css. */
export const THEME_COLOR: Record<Theme, string> = { light: '#f5f3fb', dark: '#0e0c1d' };

export const parsePref = parseThemePref;

export function resolveTheme(pref: ThemePref, systemDark: boolean): Theme {
  if (pref === 'auto') return systemDark ? 'dark' : 'light';
  return pref;
}

const savedPref = (): ThemePref => getSaveStore().get().settings.theme;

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
let unsubscribeSave: (() => void) | null = null;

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
  // the save changed (this tab, another tab, a restore)
  unsubscribeSave = getSaveStore().subscribe(() => {
    const pref = savedPref();
    if (pref !== state.pref) update(pref);
  });
  update(savedPref());
}

export function setThemePref(pref: ThemePref): void {
  start();
  // saved with everything else (and mirrored to THEME_KEY at once); in private mode it holds for this visit
  getSaveStore().setSettings({ theme: pref });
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

/** Tests only: forget everything (the save store too) so each test starts fresh. */
export function resetThemeForTests(): void {
  unsubscribeSave?.();
  unsubscribeSave = null;
  setSaveStoreForTests(null);
  started = false;
  listeners.clear();
  state = { pref: 'auto', theme: 'light' };
}
