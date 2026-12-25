// The Coach key: a puzzle started On my own gets a coach halfway. Only who helps changes, and it's still there after
// leaving, on every kind of puzzle.
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { S, dayPuzzle, playHint, playPuzzle, puzzleCode, savePlay, solutions, startPlay } from '../../engine';
import {
  SaveStore,
  memoryAdapter,
  readExtra,
  readPlayGame,
  readSkillPuzzle,
  setPlayGame,
  type PlayGameSave,
  type Recipe,
  type SaveV1,
} from '../../save';
import { memoryTabs } from '../../save/__tests__/tabs';
import { extraName, startExtra } from '../../save/extraPuzzles';
import { setSaveStoreForTests } from '../../save/hooks';
import { ToastProvider } from '../../ui/Toast';
import { openPuzzle } from './intent';
import { fromSave, startNewPuzzle, toSave } from './model';
import { PlayGame } from './PlayGame';
import { newSkillPuzzle } from './skillPuzzle';
import type { Which } from './usePlayGame';

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'] });
  vi.stubGlobal(
    'matchMedia',
    vi.fn(() => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() })),
  );
});
afterEach(() => {
  cleanup();
  setSaveStoreForTests(null);
  document.getElementById('app-live')?.remove();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});
const flush = async (ms = 100) => {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
};
const press = async (name: string | RegExp) => {
  fireEvent.click(screen.getByRole('button', { name }));
  await flush();
};
const show = async (which: Which) => {
  openPuzzle('resume');
  render(
    <ToastProvider>
      <PlayGame which={which} />
    </ToastProvider>,
  );
  for (let k = 0; k < 50 && !document.querySelector('.board'); k++) await flush();
};

interface Kind {
  start: (s: SaveV1) => Promise<Recipe>;
  which: Which;
  read: (s: SaveV1) => PlayGameSave | null | undefined;
}
function extra(given: readonly number[], kind: 'own' | 'sent' | 'day', day: string | null = null): Kind {
  const name = extraName(puzzleCode(given.join('')), day);
  return {
    start: () => Promise.resolve(startExtra({ name, kind, mode: 'free', now: 5, today: '2026-12-09', end: null })),
    which: { extra: name },
    read: (s) => readExtra(s, name)?.game,
  };
}
const KINDS: Record<string, () => Promise<Kind>> = {
  'a level’s': () =>
    Promise.resolve({
      start: () => Promise.resolve(startNewPuzzle(0, 'free')),
      which: 'level',
      read: (s) => readPlayGame(s, 0),
    }),
  'one for a skill': () =>
    Promise.resolve({
      start: (s) => newSkillPuzzle(s, S.XWING, 'free'),
      which: 'skill',
      read: (s) => readSkillPuzzle(s)?.game,
    }),
  'the day’s': async () => extra(await dayPuzzle('2026-12-09'), 'day', '2026-12-09'),
  'typed in': async () => extra((await playPuzzle(0, 5)).given, 'own'),
  'from a link': async () => extra((await playPuzzle(0, 6)).given, 'sent'),
};

it.each(Object.keys(KINDS))('%s: Coach becomes Hint, and nothing else changes, now or on coming back', async (name) => {
  const kind = await KINDS[name]?.();
  if (!kind) throw new Error(name);
  const adapter = memoryAdapter({});
  const store = new SaveStore({ adapter, writeDelay: 0 });
  setSaveStoreForTests(store);
  await flush();
  store.setSettings({ showMistakes: true });
  store.update((s) => ({ ...s, play: { ...s.play, mode: 'free' } }));
  store.update(await kind.start(store.get()));
  await show(kind.which);
  const cells = [...document.querySelectorAll<HTMLElement>('.board .board-cell')];
  const free = cells.flatMap((c, i) => (c.classList.contains('is-given') ? [] : [i]));
  const [a = -1, b = -1] = free;
  const given = cells.map((c) =>
    c.classList.contains('is-given') ? Number(c.querySelector('.board-digit')?.textContent) : 0,
  );
  const answer = solutions(given, 1)[0] ?? [];
  // a number, a note, and a step to redo
  const tap = async (i: number) => {
    fireEvent.click(cells[i] as HTMLElement);
    await flush();
  };
  await tap(a);
  fireEvent.keyDown(document.body, { key: String(answer[a]) });
  await tap(b);
  await press('Notes');
  fireEvent.keyDown(document.body, { key: String(answer[b]) });
  fireEvent.keyDown(document.body, { key: String(((answer[b] ?? 0) % 9) + 1) });
  await flush();
  await press('Undo');
  expect(screen.queryByRole('button', { name: /^Hint/ })).toBeNull();
  const before = kind.read(store.get());
  expect(before?.mode).toBe('free');
  expect(before?.redo).toHaveLength(1);
  const board = document.querySelector('.board')?.innerHTML;
  const key = screen.getByRole('button', { name: 'Bring in the coach' });
  key.focus();

  await press('Bring in the coach');
  expect(document.activeElement?.textContent).toBe('Hint'); // the same key
  // nothing on the line: the key says it, and a screen reader hears its new name
  expect(document.querySelector('.stage-voice p, .stage-words-text')).toBeNull();
  expect(document.getElementById('app-live')?.textContent).toBe('Hint');
  expect(document.querySelector('.board')?.innerHTML).toBe(board);
  const after = kind.read(store.get());
  expect(after).toEqual({ ...before, mode: 'coach', elapsed: after?.elapsed });
  expect(after?.elapsed).toBeGreaterThanOrEqual(before?.elapsed ?? 0);
  // Play itself is still set to On my own
  expect(store.get().play.mode).toBe('free');

  // left, closed, and opened by a new copy of the app
  cleanup();
  await flush(1000);
  store.dispose();
  const again = new SaveStore({ adapter, writeDelay: 0 });
  setSaveStoreForTests(again);
  await flush();
  expect(kind.read(again.get())?.mode).toBe('coach');
  await show(kind.which);
  expect(screen.queryByRole('button', { name: 'Bring in the coach' })).toBeNull();
  expect(kind.read(again.get())?.data).toEqual(before?.data);
  await press(/^Hint/);
  expect(kind.read(again.get())?.data.hints).toHaveLength(1);
});

it('is for that puzzle only: the next one is On my own again, and so is this one started over', async () => {
  const store = new SaveStore({ adapter: memoryAdapter({}), writeDelay: 0 });
  setSaveStoreForTests(store);
  await flush();
  store.update(startNewPuzzle(0, 'free'));
  await show('level');
  await press('Bring in the coach');
  await press('Pause');
  await press('Start over');
  await flush(1000); // the answer that loses something waits a moment (guard.ts)
  await press('Yes, start over');
  await flush(1000);
  for (let k = 0; k < 50 && !document.querySelector('.board'); k++) await flush();
  await press('Bring in the coach');
  // to the end with the coach's help, then a new one
  for (let k = 0; k < 600 && !document.querySelector('.is-solved'); k++) {
    fireEvent.keyDown(document.body, { key: 'h' });
    if (k % 20 === 0) await flush(20);
  }
  await flush();
  await press(/^(New|Another|Next) .*puzzle$|^New puzzle$/);
  for (let k = 0; k < 50 && !document.querySelector('.board .board-cell.is-given'); k++) await flush();
  expect(store.get().play.cur[0]).toBe(1);
  expect(store.get().play.mode).toBe('free');
  expect(screen.getByRole('button', { name: 'Bring in the coach' })).toBeTruthy();
});

it('a hint asked for in another tab shows here on Use this tab, not this tab’s old line (Improve 4 review, 2)', async () => {
  const tabs = memoryTabs();
  const a = new SaveStore({ adapter: tabs.tab(), writeDelay: 0 });
  setSaveStoreForTests(a);
  await flush(400);
  a.update(startNewPuzzle(0, 'free'));
  await show('level');
  await press('Bring in the coach');
  fireEvent.keyDown(document.body, { key: '5' });
  await flush();
  expect(document.querySelector('.stage-voice p')?.textContent).toBe('Tap a square first.');
  // the other tab opens it and asks for one hint
  const b = new SaveStore({ adapter: tabs.tab(), writeDelay: 0 });
  await flush(400);
  expect(b.getStatus().canSave).toBe(true);
  const prefs = { auto: false, marks: false };
  const g = await startPlay(0, 0, 'coach', prefs, fromSave(readPlayGame(b.get(), 0) as PlayGameSave));
  expect(g.mode).toBe('coach');
  const hinted = playHint({ ...g, paused: false }, prefs, 1);
  b.update(setPlayGame(0, 0, toSave(savePlay(hinted))));
  b.flush();
  await flush(400);
  await press('Use this tab');
  await flush(400);
  expect(a.getStatus().canSave).toBe(true);
  expect(screen.getByRole('button', { name: 'Where?, 1 hint used' })).toBeTruthy();
  expect(document.querySelector('.stage-voice p, .stage-words-text')?.textContent).toBe(hinted.message);
});

it('Leave puzzle keeps the time since the last tick (Improve 4 review, 3)', async () => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date'] });
  const store = new SaveStore({ adapter: memoryAdapter({}), writeDelay: 0 });
  setSaveStoreForTests(store);
  await flush();
  store.update(startNewPuzzle(0, 'free'));
  await show('level');
  await flush(1700);
  await press('Bring in the coach');
  const was = readPlayGame(store.get(), 0)?.elapsed ?? 0;
  fireEvent.click(screen.getByRole('button', { name: 'Leave puzzle' }));
  cleanup();
  await flush();
  const kept = readPlayGame(store.get(), 0)?.elapsed ?? 0;
  expect(kept).toBeGreaterThanOrEqual(1800);
  expect(kept).toBeLessThan(2500); // once, not twice
  expect(kept).toBeGreaterThan(was);
});
