// Solved already has the answer: it never searches for it again. A puzzle typed in or sent can be one that search takes
// most of a second on, with the page frozen.
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { readExtraGiven, startExtraPlay } from '../../engine';
import { solutions } from '../../engine/solver';
import { SaveStore, memoryAdapter } from '../../save';
import { setSaveStoreForTests } from '../../save/hooks';
import { ToastProvider } from '../../ui/Toast';
import { PlaySolved } from './PlaySolved';

vi.mock('../../engine/solver', async (orig) => {
  const real = await orig<typeof import('../../engine/solver')>();
  return { ...real, solutions: vi.fn(real.solutions) };
});
afterEach(cleanup);

it('shows Solved without searching for the answer', () => {
  vi.stubGlobal(
    'matchMedia',
    vi.fn(() => ({ matches: true, addEventListener: vi.fn(), removeEventListener: vi.fn() })),
  );
  setSaveStoreForTests(new SaveStore({ adapter: memoryAdapter({}) }));
  const puzzle = readExtraGiven('000000000067000030000002100000000086200004000000050000000001200050000400038600000');
  if (!puzzle) throw new Error('not a puzzle');
  const g = startExtraPlay('x', puzzle);
  vi.mocked(solutions).mockClear();
  render(
    <ToastProvider>
      <PlaySolved game={{ ...g, data: { ...g.data, b: [...g.solution], finished: 1 } }} onNew={() => undefined} />
    </ToastProvider>,
  );
  expect(screen.getByRole('button', { name: 'Send puzzle' })).toBeTruthy();
  expect(solutions).not.toHaveBeenCalled();
});
