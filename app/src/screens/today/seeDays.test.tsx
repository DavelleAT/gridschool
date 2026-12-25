// "What do you see?" around midnight, on the real screens: a tab left open takes no turns, and a round that ends after
// midnight leaves the new day's mix to do.
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { IDS, ORDER, S, SEE_SKILLS } from '../../engine';
import { SaveStore, didToday, markPractice, memoryAdapter, readSee, setTurn, type LessonProgress } from '../../save';
import { setSaveStoreForTests } from '../../save/hooks';
import { ToastProvider } from '../../ui/Toast';
import See from '../see/See';
import TodayScreen from '../TodayScreen';
import { heroOf, listOf } from './todayModel';

const at = (n: number, h = 12, m = 0) => new Date(2026, 11, n, h, m);
const SKILLS = [...ORDER.filter((t) => !SEE_SKILLS.includes(t)), S.NAKED_SUBSET, S.HIDDEN_SUBSET];

let store: SaveStore;
let shown: DocumentVisibilityState = 'visible';
beforeEach(() => {
  vi.stubGlobal(
    'matchMedia',
    vi.fn(() => ({ matches: true, addEventListener: vi.fn(), removeEventListener: vi.fn() })),
  );
  shown = 'visible';
  vi.spyOn(document, 'visibilityState', 'get').mockImplementation(() => shown);
  store = new SaveStore({ adapter: memoryAdapter({}) });
  setSaveStoreForTests(store);
  const done: LessonProgress = {
    stage: 'done',
    step: 0,
    attempts: [{ ok: true, time: at(1).getTime() }],
    mastered: true,
    applied: true,
    passed: true,
    seen: true,
    learned: true,
    warm: true,
    drilled: true,
    recent: [],
  };
  store.update((s) => ({
    ...s,
    app: { ...s.app, welcomed: true, intro: 'done' },
    learn: { ...s.learn, lessons: Object.fromEntries(SKILLS.map((t) => [IDS[t] ?? '', done])) },
  }));
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const show = (to: DocumentVisibilityState) => {
  act(() => {
    shown = to;
    document.dispatchEvent(new Event('visibilitychange'));
  });
};
/** The clock runs, and its timers with it. */
const until = (d: Date) => {
  act(() => {
    vi.advanceTimersByTime(d.getTime() - Date.now());
  });
};
const today = (d: Date) => {
  const s = store.get();
  return listOf(s, heroOf(s, d), d).items;
};

it.each([
  ['its timers ran', true],
  ['it was asleep', false],
])('Today in a hidden tab takes no turn, and the day it’s back on takes one: %s', (_, awake) => {
  vi.useFakeTimers();
  vi.setSystemTime(at(10));
  render(<TodayScreen />, { wrapper: ToastProvider });
  until(at(11));
  expect(readSee(store.get())).toMatchObject({ day: '2026-12-11', turn: 'see' });
  show('hidden');
  if (awake) until(at(12));
  expect(readSee(store.get())).toMatchObject({ day: '2026-12-11', turn: 'see' });
  if (awake) until(at(13));
  else vi.setSystemTime(at(13));
  show('visible');
  // it was See's day last time, so the skill that's slipping has this one
  expect(readSee(store.get())).toMatchObject({ day: '2026-12-13', turn: 'mix' });
  expect(today(at(13)).map((x) => x.k)).toContain('back');
  expect(today(at(13)).map((x) => x.k)).not.toContain('see');
});

/** All three boards, with Hint to the end on each; `before` runs ahead of the last answer. */
async function playRound(before: () => void) {
  render(<See />);
  for (let k = 0; k < 3; k++) {
    await screen.findByRole('button', { name: /^Hint/ });
    for (let tap = 0; tap < 3; tap++) {
      if (k === 2 && tap === 2) before();
      fireEvent.click(screen.getByRole('button', { name: /^(Hint|Where\?|Show)/ }), { detail: 0 });
    }
    if (k < 2) fireEvent.click(screen.getByRole('button', { name: /^Next/ }), { detail: 0 });
  }
}
it('a round that ends after midnight leaves the new day’s mix to do, and the day still counts', async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(at(11, 23, 58));
  store.update(setTurn('see', at(11)));
  await playRound(() => vi.setSystemTime(at(12, 0, 2)));
  const s = store.get();
  expect(didToday(s, 'keep', at(12))).toBe(false);
  expect(s.today.streak.days).toContain('2026-12-12');
  const mix = today(at(12)).find((x) => x.k === 'keep' || x.k === 'back');
  expect(mix).toBeDefined();
  expect(mix?.note).not.toBe('done today');
});
it('a round that ends the day it was dealt checks off its own row', async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(at(11));
  store.update(markPractice('keep', false, at(10)));
  store.update(setTurn('see', at(11)));
  await playRound(() => undefined);
  expect(today(at(11)).find((x) => x.k === 'see')?.note).toBe('done today');
});
