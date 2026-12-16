import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { S } from '../../engine';
import { SaveStore, memoryAdapter } from '../../save';
import { getSaveStore, setSaveStoreForTests } from '../../save/hooks';
import { LessonHeader } from './LessonHeader';
import { SpotVisit } from './spotVisit';

beforeEach(() => {
  vi.stubGlobal(
    'matchMedia',
    vi.fn(() => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() })),
  );
  setSaveStoreForTests(new SaveStore({ adapter: memoryAdapter() }));
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  setSaveStoreForTests(null);
});

const T = S.NAKED_SINGLE;
const endSpot = () => {
  act(() => {
    getSaveStore().update((s) => ({
      ...s,
      learn: {
        ...s.learn,
        lessons: {
          ...s.learn.lessons,
          nakedsingle: {
            ...s.learn.lessons.nakedsingle,
            spot: { level: 1, best: 1, streak: 0, n: 0, prev: '', spent: -1, got: 99 },
          },
        } as typeof s.learn.lessons,
      },
    }));
  });
};
const spotTab = () => screen.queryByRole('link', { name: /^Spot/ });

// C16's Spot tab, kept for the rest of a lesson visit once Spot practice ends (Codex R5 #6): the header added the skill
// to a Set during render, and outside a lesson to one Set shared by every header, so a Spot tab seen once stayed on
// headers that had nothing to do with that visit.
describe('the Spot tab a lesson visit keeps (C16, Codex R5 #6)', () => {
  it('outside a lesson: no tab once Spot practice has ended, whatever an earlier header showed', () => {
    const first = render(<LessonHeader t={T} stage="learn" />);
    expect(spotTab()).not.toBeNull();
    first.unmount();
    endSpot();
    render(<LessonHeader t={T} stage="learn" />);
    expect(spotTab()).toBeNull();
  });

  it('in a lesson: the skill the visit keeps shows its tab, ticked, after Spot practice ends; another skill’s does not', () => {
    endSpot();
    render(
      <SpotVisit.Provider value={T}>
        <LessonHeader t={T} stage="drill" />
      </SpotVisit.Provider>,
    );
    expect(spotTab()?.textContent).toBe('Spot (done)');
    cleanup();
    render(
      <SpotVisit.Provider value={S.HIDDEN_SINGLE}>
        <LessonHeader t={T} stage="drill" />
      </SpotVisit.Provider>,
    );
    expect(spotTab()).toBeNull();
  });
});
