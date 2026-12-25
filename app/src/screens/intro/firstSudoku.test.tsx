// The first sudoku counts as its day's work: once, on the day it's finished, also after a reload and near midnight, and
// not again when How sudoku works is opened later (F1).
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { SaveStore, memoryAdapter } from '../../save';
import { setSaveStoreForTests } from '../../save/hooks';
import type { MemoryAdapter } from '../../save/storage';
import { ToastProvider } from '../../ui/Toast';
import { dayRun } from '../today/todayModel';
import IntroScreen from './IntroScreen';

const LAST = [43, 6] as const;
const GAPS = [[2, 9], [13, 4], [37, 5], LAST] as const;
let adapter: MemoryAdapter;
let store: SaveStore;
const open = async () => {
  cleanup();
  store = new SaveStore({ adapter });
  setSaveStoreForTests(store);
  await act(() => vi.advanceTimersByTimeAsync(0));
  render(
    <ToastProvider>
      <IntroScreen />
    </ToastProvider>,
  );
};
const put = ([i, n]: readonly [number, number]) => {
  const square = document.querySelector(`.board-cell[data-i="${String(i)}"]`);
  if (!square) throw new Error('no square');
  fireEvent.click(square);
  fireEvent.click(screen.getByRole('button', { name: String(n) }));
};
const day = () => dayRun(store.get(), new Date());

beforeEach(async () => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date(2026, 11, 9, 23, 58));
  vi.stubGlobal(
    'matchMedia',
    vi.fn(() => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() })),
  );
  sessionStorage.clear();
  window.location.hash = '#/intro/10';
  adapter = memoryAdapter();
  await open();
});
afterEach(() => {
  cleanup();
  setSaveStoreForTests(null);
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

it('Day 1 is done once it’s solved, and still is after a reload', async () => {
  for (const gap of GAPS.slice(0, 3)) put(gap);
  expect(day()).toMatchObject({ day: 1, done: false });
  put(LAST);
  expect(day()).toMatchObject({ day: 1, done: true });
  store.flush();
  await open();
  expect(day()).toMatchObject({ day: 1, done: true });
  expect(store.get().today.days).toEqual(['2026-12-09']);
});
it('begun before midnight and finished after it: the day it was finished', () => {
  for (const gap of GAPS.slice(0, 3)) put(gap);
  vi.setSystemTime(new Date(2026, 11, 10, 0, 1));
  put(LAST);
  expect(store.get().today.days).toEqual(['2026-12-10']);
});
it('solved again on a later day, that day is still open', async () => {
  GAPS.forEach(put);
  store.flush();
  vi.setSystemTime(new Date(2026, 11, 10, 9));
  await open();
  GAPS.forEach(put);
  expect(screen.getByRole('heading', { name: 'Solved' })).toBeTruthy();
  expect(day()).toMatchObject({ day: 2, done: false });
  expect(store.get().today.days).toEqual(['2026-12-09']);
});
it('someone who skipped it at first and comes back to finish it gets the day too', () => {
  store.update((s) => ({ ...s, app: { ...s.app, intro: 'skipped' } }));
  GAPS.forEach(put);
  expect(day()).toMatchObject({ day: 1, done: true });
});
it('the way on is Start Scanning (T6)', () => {
  GAPS.forEach(put);
  expect(screen.getByRole('link', { name: 'Start Scanning' }).getAttribute('href')).toBe('#/learn/scan');
});
