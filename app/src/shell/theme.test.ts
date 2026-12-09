import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { THEME_KEY, getThemeState, parsePref, resetThemeForTests, resolveTheme, setThemePref } from './theme';

function fakeMatchMedia(dark: boolean) {
  const listeners = new Set<() => void>();
  const mql = {
    matches: dark,
    addEventListener: (_: string, l: () => void) => listeners.add(l),
    removeEventListener: (_: string, l: () => void) => listeners.delete(l),
  };
  vi.stubGlobal(
    'matchMedia',
    vi.fn(() => mql),
  );
  return {
    flip(next: boolean) {
      mql.matches = next;
      for (const l of listeners) l();
    },
  };
}

describe('theme rules', () => {
  it('reads a saved choice, anything else is auto', () => {
    expect(parsePref('light')).toBe('light');
    expect(parsePref('dark')).toBe('dark');
    expect(parsePref('auto')).toBe('auto');
    expect(parsePref(null)).toBe('auto');
    expect(parsePref('match')).toBe('auto');
  });
  it('auto follows the phone', () => {
    expect(resolveTheme('auto', true)).toBe('dark');
    expect(resolveTheme('auto', false)).toBe('light');
    expect(resolveTheme('light', true)).toBe('light');
    expect(resolveTheme('dark', false)).toBe('dark');
  });
});

describe('theme store', () => {
  beforeEach(() => {
    localStorage.clear();
    resetThemeForTests();
    document.head.innerHTML = '<meta name="theme-color" content="">';
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('a new install is auto and follows a dark phone, live', () => {
    const phone = fakeMatchMedia(true);
    expect(getThemeState()).toEqual({ pref: 'auto', theme: 'dark' });
    expect(document.documentElement.dataset.theme).toBe('dark');
    expect(document.querySelector('meta')?.getAttribute('content')).toBe('#0e0c1d');
    phone.flip(false);
    expect(getThemeState()).toEqual({ pref: 'auto', theme: 'light' });
    expect(document.documentElement.dataset.theme).toBe('light');
    expect(document.querySelector('meta')?.getAttribute('content')).toBe('#f5f3fb');
  });

  it('a chosen theme is saved and ignores the phone', () => {
    const phone = fakeMatchMedia(false);
    setThemePref('dark');
    expect(localStorage.getItem(THEME_KEY)).toBe('dark');
    expect(document.documentElement.dataset.theme).toBe('dark');
    phone.flip(true);
    phone.flip(false);
    expect(getThemeState()).toEqual({ pref: 'dark', theme: 'dark' });
  });

  it('reads the saved choice on start', () => {
    fakeMatchMedia(true);
    localStorage.setItem(THEME_KEY, 'light');
    expect(getThemeState()).toEqual({ pref: 'light', theme: 'light' });
  });
});
