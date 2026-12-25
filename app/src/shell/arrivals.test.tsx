// When a screen's code has arrived: what shows at once, and what waits for the first screen.
import { Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, expect, it, vi } from 'vitest';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetModules();
});

const turn = () => new Promise((r) => setImmediate(r));

async function opening(ready: boolean) {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', false);
  const { lazyScreen, useArrivals } = await import('./lazyScreen');
  let send: () => void = () => undefined;
  const code = new Promise<{ default: () => string }>((r) => {
    send = () => {
      r({ default: () => 'the screen' });
    };
  });
  const Screen = lazyScreen(() => code);
  function Shell({ ready }: { ready: boolean }) {
    useArrivals(ready);
    return (
      <Suspense fallback="loading">
        <Screen />
      </Suspense>
    );
  }
  const at = document.createElement('div');
  const root = createRoot(at);
  const shown = () => at.textContent;
  root.render(<Shell ready={ready} />);
  while (shown() !== 'loading') await turn();
  await turn();
  send();
  // a few milliseconds of turns: far less than React would hold it
  const soon = async () => {
    for (let k = 0; k < 100 && shown() === 'loading'; k++) await turn();
    return shown();
  };
  return { root, soon, Shell };
}

it('a screen shows as soon as its code is here, not when React’s 300 ms are over', async () => {
  const { root, soon } = await opening(true);
  expect(await soon()).toBe('the screen');
  root.unmount();
});

it('but not before this tab knows whether it saves; then at once', async () => {
  const { root, soon, Shell } = await opening(false);
  expect(await soon()).toBe('loading');
  root.render(<Shell ready />);
  expect(await soon()).toBe('the screen');
  root.unmount();
});

it('the other screens’ code waits until the first screen is up', async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', false);
  vi.stubGlobal('requestIdleCallback', (fn: () => void) => {
    fn();
  });
  const { lazyScreen, warmScreens, ScreenUp } = await import('./lazyScreen');
  const other = vi.fn(() => Promise.resolve({ default: () => null }));
  lazyScreen(other);
  warmScreens();
  for (let k = 0; k < 20; k++) await turn();
  expect(other).not.toHaveBeenCalled();
  const root = createRoot(document.createElement('div'));
  root.render(<ScreenUp />);
  await vi.waitFor(() => {
    expect(other).toHaveBeenCalledTimes(1);
  });
  root.unmount();
});

it('it waits ten seconds at most: a first screen that never comes doesn’t stop the rest', async () => {
  vi.useFakeTimers();
  try {
    const { firstScreen } = await import('./lazyScreen');
    const then = vi.fn();
    void firstScreen.then(then);
    await vi.advanceTimersByTimeAsync(9999);
    expect(then).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(then).toHaveBeenCalledTimes(1);
  } finally {
    vi.useRealTimers();
  }
});
