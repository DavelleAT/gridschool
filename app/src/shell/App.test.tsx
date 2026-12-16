import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SaveStore, markPractice, memoryAdapter } from '../save';
import { setSaveStoreForTests } from '../save/hooks';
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
    expect(document.querySelector('.tabbar-rail-gear')?.getAttribute('aria-current')).toBe('page');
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

// Codex R1-lite review #6: when storage refused from the start, the lasting "Can’t save" cover and the usual failed-save
// toast both showed, the toast over Try again in short landscape. The cover says it; the toast stays for a save that
// fails later (an ordinary failed write, Start over, a restore).
describe('R1L-C6: the can’t-save cover shows without the failed-save toast', () => {
  const TOAST = 'Couldn’t save on this device. Your progress is kept while this tab is open.';
  afterEach(() => {
    setSaveStoreForTests(null);
  });

  it('storage refusing from the first launch: the cover, no toast, also after Play without saving', async () => {
    const a = memoryAdapter();
    a.fail = true;
    const store = new SaveStore({ adapter: a });
    expect(store.status.saveFailed).toBe(true);
    setSaveStoreForTests(store);
    window.location.hash = '#/play';
    render(<App />);
    const cover = await screen.findByRole('dialog', { name: 'Can’t save on this device.' });
    await act(() => new Promise((r) => setTimeout(r, 50)));
    expect(screen.queryByText(TOAST)).toBeNull();
    act(() => {
      (cover.querySelector('button:last-of-type') as HTMLButtonElement).click();
    });
    expect(store.status.temporary).toBe(true);
    await act(() => new Promise((r) => setTimeout(r, 50)));
    expect(screen.queryByText(TOAST)).toBeNull();
  });

  it('a save that fails later still says so with the toast', async () => {
    const a = memoryAdapter({ 'gsnext.switched': '1' });
    const store = new SaveStore({ adapter: a, writeDelay: 0 });
    setSaveStoreForTests(store);
    window.location.hash = '#/play';
    render(<App />);
    await screen.findByRole('heading', { level: 1, name: 'Play' });
    a.fail = true;
    act(() => {
      store.update(markPractice('play'));
      store.flush();
    });
    expect(await screen.findByText(TOAST)).toBeTruthy();
    expect(screen.queryByRole('dialog', { name: 'Can’t save on this device.' })).toBeNull();
  });
});
