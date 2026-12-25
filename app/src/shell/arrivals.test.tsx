// When a screen's code has arrived: what shows at once, and what waits for the first screen.
import { Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, expect, it, vi } from 'vitest';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetModules();
});

const turn = () => new Promise((r) => setImmediate(r));

it('a screen shows as soon as its code is here, not when React’s 300 ms are over', async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', false);
  const { lazyScreen, useArrivals } = await import('./lazyScreen');
  let send: () => void = () => undefined;
  const code = new Promise<{ default: () => string }>((r) => {
    send = () => {
      r({ default: () => 'the screen' });
    };
  });
  const Screen = lazyScreen(() => code);
  function Shell() {
    useArrivals();
    return (
      <Suspense fallback="loading">
        <Screen />
      </Suspense>
    );
  }
  const at = document.createElement('div');
  const root = createRoot(at);
  root.render(<Shell />);
  const shown = () => at.textContent;
  while (shown() !== 'loading') await turn();
  await turn();
  send();
  // a few milliseconds of turns: far less than React would hold it
  for (let k = 0; k < 100 && shown() === 'loading'; k++) await turn();
  expect(shown()).toBe('the screen');
  root.unmount();
});
