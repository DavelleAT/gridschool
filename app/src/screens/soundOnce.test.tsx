// The Sound switch on Solved: once ever, and never for anyone who has used it.
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { SaveStore, memoryAdapter } from '../save';
import { setSaveStoreForTests } from '../save/hooks';
import type { MemoryAdapter } from '../save/storage';
import { SoundOnce } from './SoundOnce';

const played: (number | undefined)[] = [];
vi.mock('../ui/sound', () => ({ playSolved: (n: number | undefined) => played.push(n) }));

let adapter: MemoryAdapter;
let store: SaveStore;
const flush = () => act(() => new Promise<void>((r) => setTimeout(r, 0)));
/** The app opened (again) on what's stored. */
const open = async () => {
  cleanup();
  store = new SaveStore({ adapter });
  setSaveStoreForTests(store);
  await flush();
};
beforeEach(async () => {
  played.length = 0;
  adapter = memoryAdapter();
  await open();
});
afterEach(() => {
  cleanup();
  setSaveStoreForTests(null);
});
const solved = () => render(<SoundOnce n={7} />);
const shown = () => screen.queryByRole('switch', { name: 'Sound' });

it('shows on Solved with Sound off: the word and the switch, nothing else', () => {
  const { container } = solved();
  expect(shown()?.getAttribute('aria-checked')).toBe('false');
  expect(container.textContent).toBe('Sound');
});
it('shows once: not on the next Solved', () => {
  solved();
  cleanup();
  solved();
  expect(shown()).toBeNull();
});
it('is written the moment it shows: a page that dies there doesn’t show it again', async () => {
  solved();
  store.dispose(false);
  await open();
  solved();
  expect(shown()).toBeNull();
});
it('turned on, it plays Solved with the last number, and stays to turn it off', () => {
  solved();
  const knob = screen.getByRole('switch');
  fireEvent.click(knob);
  expect(store.get().settings.sound).toBe(true);
  expect(played).toEqual([7]);
  fireEvent.click(knob);
  expect(store.get().settings.sound).toBe(false);
  expect(played).toEqual([7]);
  expect(shown()).not.toBeNull();
});
it('never shows with Sound on', () => {
  store.setSettings({ sound: true });
  solved();
  expect(shown()).toBeNull();
});
it('never shows to anyone who turned Sound on in Settings and off again', () => {
  store.setSettings({ sound: true });
  store.setSettings({ sound: false });
  solved();
  expect(shown()).toBeNull();
});
it('another setting isn’t the switch', () => {
  store.setSettings({ showTimer: false });
  solved();
  expect(shown()).not.toBeNull();
});
it('a tab that can’t save doesn’t show it, so it isn’t spent there', () => {
  vi.spyOn(store, 'getStatus').mockReturnValue({ ...store.getStatus(), canSave: false });
  solved();
  expect(shown()).toBeNull();
  expect(store.get().app.soundMet).toBeUndefined();
});
it('gives way to a replay, and is still there after it', () => {
  const { rerender } = solved();
  rerender(<SoundOnce n={7} hidden />);
  expect(shown()).toBeNull();
  rerender(<SoundOnce n={7} />);
  expect(shown()).not.toBeNull();
});
