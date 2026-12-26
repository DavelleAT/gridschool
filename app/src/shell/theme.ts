// Theme: light, dark or auto (follows the phone, live). The choice lives in the save (settings.theme, src/save); the
// save also mirrors it to THEME_KEY, which index.html reads before first paint (no flash; keep the two in step).
// The resolved theme is set as data-theme on <html> (tokens.css keys every color off it) and the browser bar color
// follows it. Another tab's change arrives through the save. A Home Screen app on an iPhone ignores that color and takes
// the page's top from #app-top, which base.css colors by data-top and data-pulled.
import { useLayoutEffect, useSyncExternalStore } from 'react';
import { getSaveStore, setSaveStoreForTests } from '../save/hooks';
import type { ThemePref } from '../save/types';
import { parseThemePref } from '../save/model';

export type { ThemePref };
export type Theme = 'light' | 'dark';

/** Namespaced so the preview never touches the live app's keys (stillgrid-training, gridschool-tab...). */
export const THEME_KEY = 'gsnext.theme';
export const THEME_PREFS: readonly ThemePref[] = ['light', 'dark', 'auto'];
/** The browser bar's color (meta theme-color): the page's, --paper, or on a screen with a green top, --field. Same
 *  values as tokens.css (theme.test.ts holds them together); index.html has the page's for the first paint. */
export const THEME_COLOR: Record<Theme, string> = { light: '#ffffff', dark: '#02352a' };
export const FIELD_COLOR: Record<Theme, string> = { light: '#22cb90', dark: '#08805e' };
/** A dare's top is pink: --open. */
export const OPEN_COLOR: Record<Theme, string> = { light: '#e0116b', dark: '#ff7db2' };
type Top = 'paper' | 'field' | 'open';
const TOP_COLOR: Record<Top, Record<Theme, string>> = { paper: THEME_COLOR, field: FIELD_COLOR, open: OPEN_COLOR };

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
/** The colored tops on screen (two for a moment, while one screen replaces another). */
const tops: Exclude<Top, 'paper'>[] = [];
/** The theme and top #app-top was last made for. */
let topColor = '';

function apply(next: ThemeState): void {
  const root = document.documentElement;
  root.dataset.theme = next.theme;
  root.dataset.themePref = next.pref;
  const top: Top = tops.at(-1) ?? 'paper';
  const color = `${next.theme} ${top}`;
  root.dataset.top = top;
  if (color !== topColor) {
    topColor = color;
    // iOS reads this strip's color once and keeps it: only a new element is read again
    const strip = document.getElementById('app-top');
    strip?.replaceWith(strip.cloneNode());
  }
  for (const meta of document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')) {
    meta.content = TOP_COLOR[top][next.theme];
  }
}

function update(pref: ThemePref): void {
  const theme = resolveTheme(pref, darkQuery()?.matches ?? false);
  if (pref !== state.pref || theme !== state.theme) state = { pref, theme };
  apply(state);
  for (const l of listeners) l();
}

/** Pulled down past its top, as only Safari's engine allows: the gap that opens there takes the top's color. */
function markPulled(): void {
  document.documentElement.toggleAttribute('data-pulled', window.scrollY < 0);
}

function start(): void {
  if (started) return;
  started = true;
  // the phone switched light/dark: only matters for auto, but re-resolving is cheap
  darkQuery()?.addEventListener('change', () => {
    update(state.pref);
  });
  window.addEventListener('scroll', markPulled, { passive: true });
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

/** For a screen whose top is green (--field): the browser bar and the strip behind the iPhone's clock turn green with
 *  it, and back when it goes. */
export function useFieldTop(on = true, color: Exclude<Top, 'paper'> = 'field'): void {
  useLayoutEffect(() => {
    if (!on) return;
    tops.push(color);
    apply(getThemeState());
    return () => {
      tops.splice(tops.lastIndexOf(color), 1);
      apply(getThemeState());
    };
  }, [on, color]);
}

/** Tests only: forget everything (the save store too) so each test starts fresh. */
export function resetThemeForTests(): void {
  unsubscribeSave?.();
  unsubscribeSave = null;
  setSaveStoreForTests(null);
  window.removeEventListener('scroll', markPulled);
  started = false;
  tops.length = 0;
  topColor = '';
  listeners.clear();
  state = { pref: 'auto', theme: 'light' };
}
