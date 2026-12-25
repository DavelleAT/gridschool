// With ten open, the eleventh ends one only by a yes to that one as it is now: another tab may have played it, or ended
// one, since the question came up.
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { playEnter, playPuzzle, puzzleCode, readExtraGiven, savePlay, startExtraPlay } from '../../engine';
import {
  MOST_OPEN,
  SaveStore,
  extraName,
  memoryAdapter,
  openExtras,
  readExtra,
  readTyped,
  setExtraGame,
  setTyped,
  startExtra,
} from '../../save';
import { setSaveStoreForTests } from '../../save/hooks';
import { useStartExtra } from './useStartExtra';

let store: SaveStore;
let names: string[] = [];
let given: string[] = [];
const TYPED = { now: { b: '1' + '0'.repeat(80), at: 1, max: 1 }, undo: [] };

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  given = await Promise.all(
    Array.from({ length: MOST_OPEN + 1 }, async (_, n) => (await playPuzzle(0, n)).given.join('')),
  );
  names = given.map((g) => extraName(puzzleCode(g)));
  store = new SaveStore({ adapter: memoryAdapter({}), writeDelay: 0 });
  setSaveStoreForTests(store);
  await act(() => vi.advanceTimersByTimeAsync(50));
  for (const [n, name] of names.slice(0, MOST_OPEN).entries())
    store.update(startExtra({ name, kind: 'sent', mode: 'coach', now: 100 + n, today: '2026-12-25' }));
  store.update(setTyped(TYPED));
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

function Starter() {
  const { start, asking } = useStartExtra();
  return (
    <>
      <button
        type="button"
        onClick={() => {
          start({ name: names[MOST_OPEN] ?? '', kind: 'own' });
        }}
      >
        Play
      </button>
      {asking}
    </>
  );
}
const open = () => openExtras(store.get()).map((p) => p.name);
const wait = () => act(() => vi.advanceTimersByTimeAsync(1000));
const ask = async () => {
  render(<Starter />);
  fireEvent.click(screen.getByRole('button', { name: 'Play' }));
  await wait();
  // nothing in it yet, so not how far it is (T12)
  expect(screen.getByRole('dialog').textContent).toContain('Starting this one ends the puzzle sent to you.');
};
const tapYes = () => {
  fireEvent.click(screen.getByRole('button', { name: 'Yes, end it' }));
};
const yes = async () => {
  tapYes();
  await wait();
};
/** The nth is played: `moves` numbers in. */
const play = (n: number, moves: number) => {
  const puzzle = readExtraGiven(given[n] ?? '');
  if (!puzzle) throw new Error('not a puzzle');
  const prefs = { auto: false, marks: false };
  let g = startExtraPlay(names[n] ?? '', puzzle);
  for (let k = 0; k < moves; k++) {
    const selected = g.data.b.indexOf(0);
    g = playEnter({ ...g, selected }, g.solution[selected] ?? 0, prefs, 1);
  }
  store.update(setExtraGame(names[n] ?? '', savePlay(g), 1000 + n));
};

it('a yes ends the one that was named, and what was typed in is done being typed', async () => {
  await ask();
  expect(open()).toHaveLength(MOST_OPEN);
  expect(readTyped(store.get())).not.toBeNull();
  await yes();
  expect(open()).toEqual([names[10], ...names.slice(1, 10).reverse()]);
  expect(readTyped(store.get())).toBeNull();
  expect(screen.queryByRole('dialog')).toBeNull();
});
it('played since: nothing ends, and it asks about the one that’s now the oldest', async () => {
  await ask();
  play(0, 20);
  await yes();
  expect(open()).toHaveLength(MOST_OPEN);
  expect(open()).not.toContain(names[10]);
  expect(readExtra(store.get(), names[0] ?? '')?.game).not.toBeNull();
  expect(readTyped(store.get()), 'what was typed stays').not.toBeNull();
  expect(screen.getByRole('dialog')).toBeTruthy();
  await yes();
  expect(open()).toContain(names[0]);
  expect(open()).not.toContain(names[1]);
  expect(open()).toContain(names[10]);
});
it('all played since, so it’s the same one, further on: it asks again, with how far it is now', async () => {
  await ask();
  for (let n = 0; n < MOST_OPEN; n++) play(n, 20);
  tapYes();
  // the second half of a double tap doesn't answer the new question
  tapYes();
  await wait();
  expect(open()).toContain(names[0]);
  expect(open()).not.toContain(names[10]);
  expect(screen.getByRole('dialog').textContent).toMatch(/, \d+% done\./);
});
it('one ended since: there’s room, so nothing ends', async () => {
  await ask();
  store.update((s) => {
    const sessions = Object.fromEntries(
      Object.entries(s.learn.sessions).filter(([k]) => k !== 'play:x:' + (names[5] ?? '')),
    );
    return { ...s, learn: { ...s.learn, sessions } };
  });
  await yes();
  expect(open()).toHaveLength(MOST_OPEN);
  expect(open()).toEqual(expect.arrayContaining([names[0], names[10]]));
});
