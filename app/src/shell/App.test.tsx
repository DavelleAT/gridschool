import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ANNOUNCE_GAP_MS, announce } from '../ui/announce';
import { App } from './App';
import { resetThemeForTests } from './theme';

beforeEach(() => {
  vi.stubGlobal(
    'matchMedia',
    vi.fn(() => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() })),
  );
  resetThemeForTests();
  window.location.hash = '';
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

async function go(hash: string) {
  await act(async () => {
    window.location.hash = hash;
    window.dispatchEvent(new HashChangeEvent('hashchange'));
    await Promise.resolve();
  });
}

describe('App shell', () => {
  it('sends a first visit to Welcome, with no tab bar', async () => {
    render(<App />);
    expect(await screen.findByRole('heading', { level: 1, name: 'Sudoku, one pattern at a time.' })).toBeTruthy();
    expect(window.location.hash).toBe('#/welcome');
    expect(document.querySelector('.tabbar')).toBeNull();
  });

  it('opens on Today with the tab marked', async () => {
    window.location.hash = '#/today';
    render(<App />);
    expect(
      await screen.findByRole('heading', {
        level: 1,
        name: /^(Mon|Tues|Wednes|Thurs|Fri|Satur|Sun)day, [A-Z][a-z]+ \d+$/,
      }),
    ).toBeTruthy();
    const current = document.querySelectorAll('.tabbar [aria-current="page"]');
    expect(current).toHaveLength(1);
    expect(current[0]?.textContent).toBe('Today');
  });

  it('switches screens from the hash', async () => {
    window.location.hash = '#/today';
    render(<App />);
    await screen.findByRole('heading', {
      level: 1,
      name: /^(Mon|Tues|Wednes|Thurs|Fri|Satur|Sun)day, [A-Z][a-z]+ \d+$/,
    });
    await go('#/learn');
    expect(await screen.findByRole('heading', { level: 1, name: 'Learn' })).toBeTruthy();
    expect(document.querySelector('.tabbar [aria-current="page"]')?.textContent).toBe('Learn');
    expect(document.title).toBe('Learn · Gridschool');
    await go('#/play');
    expect(await screen.findByRole('heading', { level: 1, name: 'Play' })).toBeTruthy();
    await go('#/settings');
    expect(await screen.findByRole('heading', { level: 1, name: 'Settings' })).toBeTruthy();
    expect(document.querySelector('.tabbar [aria-current="page"]')).toBeNull();
    expect(document.querySelector('.rail-gear')?.getAttribute('aria-current')).toBe('page');
  });

  it('a new page leaves the last page’s spoken line behind (B14)', async () => {
    window.location.hash = '#/today';
    render(<App />);
    await screen.findByRole('heading', { level: 1, name: /day, / });
    announce('Checkpoint done. 9 placed.');
    await new Promise((r) => setTimeout(r, ANNOUNCE_GAP_MS + 20));
    expect(document.getElementById('app-live')?.textContent).toBe('Checkpoint done. 9 placed.');
    await go('#/learn');
    await screen.findByRole('heading', { level: 1, name: 'Learn' });
    expect(document.getElementById('app-live')?.textContent).toBe('');
  });
});
