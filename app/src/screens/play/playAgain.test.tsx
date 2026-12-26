// What a new puzzle starts from: Play opens on the level played last, a newly learned skill's puzzle is picked once (I2),
// and New puzzle after one from elsewhere starts one at that level at once (F5).
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import {
  S,
  ORDER,
  dayPuzzle,
  playEnter,
  puzzleCode,
  readExtraGiven,
  savePlay,
  startExtraPlay,
  startPlay,
  type Technique,
} from '../../engine';
import {
  SaveStore,
  extraName,
  markWelcomed,
  memoryAdapter,
  readPlayGame,
  setExtraGame,
  setPlayGame,
  startExtra,
  type SaveV1,
} from '../../save';
import { memoryTabs } from '../../save/__tests__/tabs';
import { setSaveStoreForTests } from '../../save/hooks';
import { ToastProvider } from '../../ui/Toast';
import PlayScreen from '../PlayScreen';
import { changeLesson } from '../learn/model';
import { startNewPuzzle, toSave } from './model';

let store: SaveStore;
const wait = () => act(() => new Promise((r) => setTimeout(r, 60)));
beforeEach(async () => {
  vi.stubGlobal(
    'matchMedia',
    vi.fn(() => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() })),
  );
  vi.stubGlobal('scrollTo', vi.fn());
  store = new SaveStore({ adapter: memoryAdapter({}) });
  setSaveStoreForTests(store);
  // someone new, here by a friend's link, has another ending (dare/DareEnd.tsx)
  store.update(markWelcomed);
  await wait();
});
afterEach(() => {
  cleanup();
  setSaveStoreForTests(null);
  vi.unstubAllGlobals();
  window.location.hash = '';
});
const show = async (hash: string) => {
  cleanup();
  window.location.hash = hash;
  await wait();
  render(
    <ToastProvider>
      <PlayScreen />
    </ToastProvider>,
  );
  await wait();
};
const learned = (t: Technique) => (s: SaveV1) =>
  ORDER.slice(0, ORDER.indexOf(t) + 1).reduce(
    (x, k) => changeLesson(k, (L) => ({ ...L, learned: true, seen: true }))(x),
    s,
  );
const picked = () =>
  screen
    .getAllByRole('radio')
    .find((r) => r.getAttribute('aria-checked') === 'true')
    ?.getAttribute('aria-label');

it('Play opens on the level played last; a newly learned skill’s puzzle is picked once', async () => {
  store.update(startNewPuzzle(1, 'coach'));
  store.update(learned(S.XWING));
  await show('#/play');
  expect(picked()).toBe('Uses X-Wing');
  await show('#/play');
  expect(picked()).toMatch(/^Medium/);
  // the next one learned has its turn too
  store.update(learned(S.SWORDFISH));
  await show('#/play');
  expect(picked()).toBe('Uses Swordfish');
  await show('#/play');
  expect(picked()).toMatch(/^Medium/);
});

it.each([false, true])(
  'opened in a tab that can’t save yet: Use this tab counts as picked once (another level chosen first: %s)',
  async (moved) => {
    const tabs = memoryTabs();
    store = new SaveStore({ adapter: tabs.tab() });
    setSaveStoreForTests(store);
    await wait();
    store.update(startNewPuzzle(1, 'coach'));
    store.update(learned(S.XWING));
    store.flush();
    // another tab has the claim
    const other = new SaveStore({ adapter: tabs.tab() });
    await act(() => new Promise((r) => setTimeout(r, 350)));
    expect(store.getStatus().canSave).toBe(false);
    await show('#/play');
    expect(picked()).toBe('Uses X-Wing');
    if (moved) fireEvent.click(screen.getByRole('radio', { name: /^Hard/ }));
    act(() => {
      store.takeOver();
    });
    await act(() => new Promise((r) => setTimeout(r, 350)));
    expect(store.getStatus().canSave).toBe(true);
    await show('#/play');
    expect(picked()).toMatch(/^Medium/);
    other.dispose(false);
  },
);

/** Today's puzzle, solved, on screen. */
async function solvedDay() {
  const today = '2026-12-25';
  const given = [...(await dayPuzzle(today))].map(Number);
  const puzzle = readExtraGiven(given.join(''));
  if (!puzzle) throw new Error('not a puzzle');
  const name = extraName(puzzleCode(given.join('')), today);
  let g = startExtraPlay(name, puzzle);
  for (const [i, n] of given.entries())
    if (!n) g = playEnter({ ...g, selected: i }, g.solution[i] ?? 0, { auto: false, marks: false }, 1);
  store.update(startExtra({ name, kind: 'day', mode: 'free', now: 1, today }));
  store.update(setExtraGame(name, savePlay(g), 2));
  await show('#/play/x/' + name);
}
const press = async (name: string) => {
  fireEvent.click(screen.getByRole('button', { name }));
  await wait();
};

it('New puzzle after the puzzle of the day starts one at the level played last', async () => {
  store.update((s) => ({ ...s, play: { ...s.play, level: 2 } }));
  await solvedDay();
  await press('New puzzle');
  expect(window.location.hash).toBe('#/play/game');
  expect(store.get().play.level).toBe(2);
  expect(store.get().play.cur[2]).toBe(0);
  expect(readPlayGame(store.get(), 2)).not.toBeNull();
});
it('with one left open at that level it asks first, and No goes back to the open one', async () => {
  store.update(startNewPuzzle(2, 'coach'));
  store.update(setPlayGame(2, 0, toSave(savePlay(await startPlay(2, 0)))));
  await solvedDay();
  await press('New puzzle');
  expect(screen.getByRole('dialog', { name: 'Start a new puzzle?' })).toBeTruthy();
  expect(store.get().play.cur[2]).toBe(0);
  await press('Keep playing');
  expect(window.location.hash).toBe('#/play/game');
  expect(store.get().play.cur[2]).toBe(0);
  await solvedDay();
  await press('New puzzle');
  await act(() => new Promise((r) => setTimeout(r, 700)));
  await press('Yes, new puzzle');
  expect(window.location.hash).toBe('#/play/game');
  expect(store.get().play.cur[2]).toBe(1);
});
