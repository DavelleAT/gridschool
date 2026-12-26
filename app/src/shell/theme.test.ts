import { renderHook } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  FIELD_COLOR,
  OPEN_COLOR,
  THEME_COLOR,
  THEME_KEY,
  getThemeState,
  parsePref,
  resetThemeForTests,
  resolveTheme,
  setThemePref,
  useFieldTop,
} from './theme';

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
    expect(document.querySelector('meta')?.getAttribute('content')).toBe('#02352a');
    phone.flip(false);
    expect(getThemeState()).toEqual({ pref: 'auto', theme: 'light' });
    expect(document.documentElement.dataset.theme).toBe('light');
    expect(document.querySelector('meta')?.getAttribute('content')).toBe('#ffffff');
  });

  it('the browser bar is the page’s color, and the green top’s while a screen has one', () => {
    fakeMatchMedia(false);
    const bar = () => document.querySelector('meta')?.getAttribute('content');
    getThemeState();
    expect(bar()).toBe(THEME_COLOR.light);
    const { unmount } = renderHook(() => {
      useFieldTop();
    });
    expect(bar()).toBe(FIELD_COLOR.light);
    setThemePref('dark');
    expect(bar()).toBe(FIELD_COLOR.dark);
    unmount();
    expect(bar()).toBe(THEME_COLOR.dark);
  });

  it('the strip behind the iPhone’s clock follows the screen’s top, and a pull past it', () => {
    fakeMatchMedia(false);
    const root = document.documentElement;
    document.body.innerHTML = '<div id="app-top"></div>';
    const strip = () => document.getElementById('app-top');
    const scrollTo = (y: number) => {
      vi.stubGlobal('scrollY', y);
      window.dispatchEvent(new Event('scroll'));
    };
    getThemeState();
    expect(root.dataset.top).toBe('paper');
    let last = strip();
    const { unmount } = renderHook(() => {
      useFieldTop();
    });
    expect(root.dataset.top).toBe('field');
    // iOS reads each strip's color once, so a new color needs a new element
    expect(strip()).not.toBe(last);
    last = strip();
    setThemePref('dark');
    expect(strip()).not.toBe(last);
    last = strip();
    setThemePref('dark');
    expect(strip()).toBe(last);
    scrollTo(-20);
    expect(root.hasAttribute('data-pulled')).toBe(true);
    scrollTo(0);
    expect(root.hasAttribute('data-pulled')).toBe(false);
    unmount();
    expect(root.dataset.top).toBe('paper');
  });

  it('iOS only takes the strip’s color from an element of its own, 6px tall or more', () => {
    expect(readFileSync('index.html', 'utf8')).toContain('<div id="app-top" aria-hidden="true"></div>');
    const css = readFileSync('src/styles/base.css', 'utf8');
    const rule = /#app-top \{([^}]*)\}/.exec(css)?.[1] ?? '';
    expect(rule).toContain('position: fixed');
    expect(Number(/height: (\d+)px/.exec(rule)?.[1])).toBeGreaterThanOrEqual(6);
  });

  it('the colors written outside tokens.css match it (theme.ts, index.html)', () => {
    const css = readFileSync('src/styles/tokens.css', 'utf8');
    const [light = '', dark = ''] = css.split("[data-theme='dark'] {");
    for (const [name, colors] of [
      ['paper', THEME_COLOR],
      ['field', FIELD_COLOR],
      ['open', OPEN_COLOR],
    ] as const) {
      expect(light).toContain(`--${name}: ${colors.light};`);
      expect(dark).toContain(`--${name}: ${colors.dark};`);
    }
    expect(readFileSync('index.html', 'utf8')).toContain(`dark ? '${THEME_COLOR.dark}' : '${THEME_COLOR.light}'`);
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
