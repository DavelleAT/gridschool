import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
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
  it('opens on Today with the tab marked', async () => {
    render(<App />);
    expect(await screen.findByRole('heading', { level: 1, name: 'Today' })).toBeTruthy();
    const current = document.querySelectorAll('.tabbar [aria-current="page"]');
    expect(current).toHaveLength(1);
    expect(current[0]?.textContent).toBe('Today');
  });

  it('switches screens from the hash', async () => {
    render(<App />);
    await screen.findByRole('heading', { level: 1, name: 'Today' });
    await go('#/learn');
    expect(await screen.findByRole('heading', { level: 1, name: 'Your path' })).toBeTruthy();
    expect(document.querySelector('.tabbar [aria-current="page"]')?.textContent).toBe('Learn');
    expect(document.title).toBe('Learn · Gridschool');
    await go('#/play');
    expect(await screen.findByRole('heading', { level: 1, name: 'Play' })).toBeTruthy();
    await go('#/settings');
    expect(await screen.findByRole('heading', { level: 1, name: 'Settings' })).toBeTruthy();
    expect(document.querySelector('.tabbar [aria-current="page"]')).toBeNull();
    expect(document.querySelector('.rail-gear')?.getAttribute('aria-current')).toBe('page');
  });
});
