// A skill's sheet on Learn (F6): what you come back for is the pink button, the other ways are one row, and an x closes it.
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { ORDER, S, applyKey, pool, type Technique } from '../../engine';
import { SaveStore, memoryAdapter, type SaveV1 } from '../../save';
import { setSaveStoreForTests } from '../../save/hooks';
import { changeLesson } from './model';
import { LearnPath } from './LearnPath';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  setSaveStoreForTests(null);
  window.location.hash = '';
});

const master =
  (skills: readonly Technique[], solved: readonly Technique[] = []) =>
  (s: SaveV1) =>
    skills.reduce(
      (x, t) =>
        changeLesson(t, (L) => ({
          ...L,
          seen: true,
          learned: true,
          passed: true,
          mastered: true,
          applyDone: solved.includes(t) ? pool(t, 'apply').map(applyKey) : [],
        }))(x),
      s,
    );
async function sheetOf(tile: RegExp, seed: (s: SaveV1) => SaveV1) {
  vi.stubGlobal(
    'matchMedia',
    vi.fn(() => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() })),
  );
  vi.stubGlobal('scrollTo', vi.fn());
  const store = new SaveStore({ adapter: memoryAdapter({}) });
  await act(() => new Promise((r) => setTimeout(r, 0)));
  setSaveStoreForTests(store);
  store.update(seed);
  render(<LearnPath />);
  const opener = screen.getAllByRole('button', { name: tile })[0] as HTMLElement;
  fireEvent.click(opener);
  const buttons = within(screen.getByRole('dialog')).getAllByRole('button');
  return {
    pink: buttons
      .filter((b) => b.className.includes('ui-btn') && !/ui-btn-(quiet|line)/.test(b.className))
      .map((b) => b.textContent),
    row: [...document.querySelectorAll('.ui-dialog-row button')].map((b) => b.textContent),
    words: buttons.map((b) => b.textContent).filter(Boolean),
  };
}
const upTo = (t: Technique) => ORDER.slice(0, ORDER.indexOf(t) + 1);

it('mastered: Spot is the pink one, and Watch, Practice and Use it are the row', async () => {
  const s = await sheetOf(/^X-Wing/, master(upTo(S.XWING)));
  expect(s.pink).toEqual(['Spot X-Wings']);
  expect(s.row).toEqual(['Watch', 'Practice', 'Use it']);
  expect(s.words).toHaveLength(4);
});
it('mastered with nothing to spot: a puzzle to use it in, or its Practice once those are solved', async () => {
  const s = await sheetOf(/^Scanning/, master([S.SCAN]));
  expect(s.pink).toEqual(['Use it']);
  expect(s.row).toEqual(['Watch', 'Practice']);
  cleanup();
  const done = await sheetOf(/^Scanning/, master([S.SCAN], [S.SCAN]));
  expect(done.pink).toEqual(['Practice']);
  expect(done.row).toEqual(['Watch']);
});
it('not mastered: what’s next is the pink one', async () => {
  const s = await sheetOf(/^Full notes/, master([S.SCAN]));
  expect(s.pink).toEqual(['Start lesson']);
  expect(s.row).toEqual(['Practice']);
});
it('an x at the top closes it; a locked skill’s sheet has only that', async () => {
  const s = await sheetOf(/^Elimination/, master([S.SCAN]));
  expect(s.words).toEqual([]);
  expect(s.pink).toEqual([]);
  fireEvent.click(screen.getByRole('button', { name: 'Close' }));
  expect(screen.queryByRole('dialog')).toBeNull();
});
