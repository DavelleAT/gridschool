// "Quit puzzle?" left open while another tab plays: it closes when this one can't save any more, and a yes only ever quits
// the puzzle it asked about, as it was then. (Back from the browser's cache a tab can lose saving and have it again with
// nothing drawn in between: the changes here that come with the question up.)
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { S, playPuzzle, puzzleCode, savePlay, skillPuzzle, startPlay, type PlayGame as Game } from '../../engine';
import { SaveStore, readExtra, readPlayGame, readSkillPuzzle, setPlayGame, type SaveV1 } from '../../save';
import { memoryTabs, type Tabs } from '../../save/__tests__/tabs';
import { extraName, setExtraGame, startExtra } from '../../save/extraPuzzles';
import { setSaveStoreForTests } from '../../save/hooks';
import { setSkillGame, startSkillPuzzle } from '../../save/skillPuzzle';
import { tabWriter } from '../../save/writer';
import { ToastProvider } from '../../ui/Toast';
import { PlayGame } from './PlayGame';
import { PlaySetup } from './PlaySetup';
import type { Which } from './usePlayGame';

let tabs: Tabs, store: SaveStore;
let easy: Game[], skills: string[], sent: string;
const wait = (ms = 1000) => act(() => vi.advanceTimersByTimeAsync(ms));
const newTab = () => {
  const adapter = tabs.tab();
  return new SaveStore({ adapter, writeDelay: 0, writer: tabWriter(adapter, { handoffMs: 20 }) });
};
beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'] });
  vi.stubGlobal(
    'matchMedia',
    vi.fn(() => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() })),
  );
  easy = [await startPlay(0, 0), await startPlay(0, 1)];
  skills = [(await skillPuzzle(S.XWING, 0)).join(''), (await skillPuzzle(S.XWING, 1)).join('')];
  sent = extraName(puzzleCode((await playPuzzle(0, 6)).given.join('')));
  tabs = memoryTabs({});
  store = newTab();
  setSaveStoreForTests(store);
  await wait(100);
});
afterEach(() => {
  cleanup();
  setSaveStoreForTests(null);
  document.getElementById('app-live')?.remove();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

/** Easy n, open, with one number of yours in it. */
const level = (n: number) => (s: SaveV1) => {
  const g = easy[n] as Game;
  const i = g.given.indexOf(0);
  const b = g.given.map((x, k) => (k === i ? (g.solution[k] ?? 0) : x));
  const next = { ...s, play: { ...s.play, level: 0 as const, cur: [n, -1, -1, -1], n: [n + 1, 0, 0, 0] } };
  return setPlayGame(0, n, { ...savePlay({ ...g, data: { ...g.data, b } }), paused: true })(next);
};
/** One with these first numbers, with a note of yours in it. */
const noted = (given: string) => {
  const g = savePlay(easy[0] as Game);
  const b = Array.from(given, Number);
  return { ...g, paused: true, data: { ...g.data, b, notes: b.map((_, i) => (i === b.indexOf(0) ? 2 : 0)) } };
};
const skill = (n: number) => (s: SaveV1) => {
  const given = skills[n] ?? '';
  return setSkillGame('xwing', given, noted(given))(startSkillPuzzle('xwing', given, 'coach')(s));
};
const link = (now: number) => (s: SaveV1) => {
  const sessions = { ...s.learn.sessions };
  Reflect.deleteProperty(sessions, `play:x:${sent}`);
  const fresh = { ...s, learn: { ...s.learn, sessions } };
  const next = startExtra({ name: sent, kind: 'sent', mode: 'coach', now, today: '2026-12-25' })(fresh);
  return setExtraGame(sent, noted(readExtra(next, sent)?.given ?? ''), now)(next);
};
const KINDS = {
  'a level’s': { which: 'level', first: level(0), then: level(1), there: (s: SaveV1) => !!readPlayGame(s, 0) },
  'a skill’s': { which: 'skill', first: skill(0), then: skill(1), there: (s: SaveV1) => !!readSkillPuzzle(s) },
  'a sent one, opened again': {
    which: 'sent',
    first: link(100),
    then: link(200),
    there: (s: SaveV1) => !!readExtra(s, sent),
  },
} as const;

const show = async (on: 'the row' | 'Paused', which: 'level' | 'skill' | 'sent') => {
  const at: Which = which === 'sent' ? { extra: sent } : which;
  render(<ToastProvider>{on === 'Paused' ? <PlayGame which={at} /> : <PlaySetup />}</ToastProvider>);
  for (let k = 0; k < 50 && !screen.queryByRole('button', { name: /^Quit / }); k++) await wait(100);
  await wait();
  fireEvent.click(screen.getByRole('button', { name: /^Quit / }));
  await wait();
  expect(screen.getByRole('dialog', { name: 'Quit puzzle?' })).toBeTruthy();
};
const yes = async () => {
  fireEvent.click(screen.getByRole('button', { name: 'Yes, quit' }));
  await wait();
};

describe.each(['the row', 'Paused'] as const)('asked from %s', (on) => {
  it('closes when another tab takes over', async () => {
    store.update(level(0));
    await show(on, 'level');
    const other = newTab();
    other.takeOver();
    await wait();
    expect(store.getStatus().canSave).toBe(false);
    expect(screen.queryByRole('dialog')).toBeNull();
    other.dispose(false);
  });
  it.each(Object.keys(KINDS) as (keyof typeof KINDS)[])('%s: a yes quits it, and never the next one', async (kind) => {
    const { which, first, then, there } = KINDS[kind];
    store.update(first);
    await show(on, which);
    act(() => void store.update(then));
    const after = store.get();
    // the question may have closed by itself: then there's no yes to give
    if (screen.queryByRole('dialog')) await yes();
    expect(there(store.get())).toBe(true);
    expect(store.get().play.cur).toEqual(after.play.cur);
    expect(document.getElementById('app-live')?.textContent ?? '').not.toContain('Quit');
    cleanup();
    await show(on, which);
    await yes();
    expect(there(store.get())).toBe(false);
  });
});
