// Leaving a lesson's celebration ends its sound: closed while the board still jumps, or on Mastered itself.
import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { S, applySessionKey, startUseIt, updateUseIt, type UseItBoard } from '../../engine';
import { SaveStore, memoryAdapter, updateLesson } from '../../save';
import { setSaveStoreForTests } from '../../save/hooks';
import { ToastProvider } from '../../ui/Toast';
import Mastered from './Mastered';
import { idOf } from './model';
import UseIt from './UseIt';
import { keepUseIt } from './useItSave';

const heard: string[] = [];
vi.mock('../../ui/sound', async (orig) => ({
  ...(await orig<typeof import('../../ui/sound')>()),
  playSound: (name: string) => heard.push(name),
  endWinSound: () => heard.push('end'),
}));

const t = S.HIDDEN_SINGLE;
let store: SaveStore;
const go = vi.fn();
const flush = () => act(() => new Promise<void>((r) => setTimeout(r, 0)));
beforeEach(async () => {
  heard.length = 0;
  vi.stubGlobal(
    'matchMedia',
    vi.fn(() => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() })),
  );
  store = new SaveStore({ adapter: memoryAdapter(), writeDelay: 0 });
  setSaveStoreForTests(store);
  await flush();
});
afterEach(() => {
  cleanup();
  setSaveStoreForTests(null);
  vi.unstubAllGlobals();
});

it('closed while the solve that masters the skill still jumps', async () => {
  let s = startUseIt(t, 0) as UseItBoard;
  const last = s.b.lastIndexOf(0);
  for (const [i, d] of s.sol.entries())
    if (!s.b[i] && i !== last) s = updateUseIt({ ...s, sel: i }, { type: 'place', cell: i, digit: d }).board;
  store.update(
    updateLesson(idOf(t), (L) => ({ ...L, seen: true, warm: true, learned: true, drilled: true, passed: true })),
  );
  store.update((x) => ({
    ...x,
    learn: { ...x.learn, sessions: { ...x.learn.sessions, [applySessionKey(t, s.p)]: keepUseIt(s) } },
  }));
  const view = render(
    <ToastProvider>
      <UseIt t={t} go={go} readOnly={false} />
    </ToastProvider>,
  );
  await flush();
  fireEvent.click(view.container.querySelector(`.board [data-i="${String(last)}"]`) as HTMLElement);
  heard.length = 0;
  fireEvent.keyDown(document.body, { key: String(s.sol[last]) });
  await flush();
  expect(store.get().learn.lessons[idOf(t)]?.mastered).toBe(true);
  expect(heard).toEqual(['solved']);
  view.unmount();
  expect(heard).toEqual(['solved', 'end']);
});

it('closed as Mastered starts', async () => {
  store.update(updateLesson(idOf(t), (L) => ({ ...L, mastered: true, cheer: true })));
  const view = render(
    <ToastProvider>
      <Mastered t={t} go={go} readOnly={false} />
    </ToastProvider>,
  );
  await flush();
  expect(heard).toEqual(['mastered']);
  view.unmount();
  expect(heard).toEqual(['mastered', 'end']);
});
