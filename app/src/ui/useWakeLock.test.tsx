// The screen stays awake on an open puzzle: let go after five minutes without a tap, when it's paused, left or hidden, and
// taken again on return or the next tap. Refused or not there: nothing happens, and nothing is thrown.
import { act, cleanup, render } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { useWakeLock } from './useWakeLock';

class Lock extends EventTarget {
  released = false;
  release = vi.fn(() => {
    if (!this.released) {
      this.released = true;
      this.dispatchEvent(new Event('release'));
    }
    return Promise.resolve();
  });
}
let locks: Lock[] = [];
const request = vi.fn<() => Promise<Lock>>();
const held = () => locks.filter((l) => !l.released).length;
const Puzzle = ({ on }: { on: boolean }) => {
  useWakeLock(on);
  return null;
};
const wait = (ms = 0) => act(() => vi.advanceTimersByTimeAsync(ms));
const tap = async () => {
  window.dispatchEvent(new Event('pointerdown'));
  await wait();
};
const show = async (hidden: boolean) => {
  Object.defineProperty(document, 'hidden', { configurable: true, value: hidden });
  // a browser lets go of the lock itself as the page hides
  if (hidden) for (const l of locks) void l.release();
  document.dispatchEvent(new Event('visibilitychange'));
  await wait();
};
const MIN = 60_000;

beforeEach(() => {
  vi.useFakeTimers();
  locks = [];
  request.mockReset().mockImplementation(() => {
    const l = new Lock();
    locks.push(l);
    return Promise.resolve(l);
  });
  Object.defineProperty(navigator, 'wakeLock', { configurable: true, value: { request } });
});
afterEach(() => {
  cleanup();
  Reflect.deleteProperty(navigator, 'wakeLock');
  Reflect.deleteProperty(document, 'hidden');
  vi.useRealTimers();
});

it('takes one lock while the puzzle is open, and lets go when it’s paused, finished or left', async () => {
  const { rerender, unmount } = render(<Puzzle on={false} />);
  await wait();
  expect(request).not.toHaveBeenCalled();
  rerender(<Puzzle on />);
  await wait();
  await tap();
  expect(request).toHaveBeenCalledTimes(1);
  expect(held()).toBe(1);
  rerender(<Puzzle on={false} />);
  await wait();
  expect(held()).toBe(0);
  await tap();
  expect(held()).toBe(0);
  rerender(<Puzzle on />);
  await wait();
  expect(held()).toBe(1);
  unmount();
  await wait();
  expect(held()).toBe(0);
});
it('five minutes without a tap: lets go; each tap starts them again, and the next one takes it back', async () => {
  render(<Puzzle on />);
  await wait(4 * MIN);
  await tap();
  await wait(4 * MIN);
  expect(held()).toBe(1);
  await wait(MIN);
  expect(held()).toBe(0);
  await wait(10 * MIN);
  expect(held()).toBe(0);
  await tap();
  expect(held()).toBe(1);
});
it('hidden: lets go; back again: takes it', async () => {
  render(<Puzzle on />);
  await wait();
  await show(true);
  expect(held()).toBe(0);
  await tap();
  expect(held()).toBe(0);
  await show(false);
  expect(held()).toBe(1);
});
it('a lock that arrives after the puzzle was left is let go', async () => {
  const late = new Lock();
  let give: (l: Lock) => void = () => undefined;
  request.mockImplementation(() => new Promise<Lock>((r) => (give = r)));
  const { unmount } = render(<Puzzle on />);
  await wait();
  unmount();
  give(late);
  await wait();
  expect(late.released).toBe(true);
});
it('taken away by the phone: the next tap asks again', async () => {
  render(<Puzzle on />);
  await wait();
  void locks[0]?.release();
  await tap();
  expect(held()).toBe(1);
});
it('refused, throwing or not there: nothing happens', async () => {
  request.mockRejectedValue(new DOMException('no', 'NotAllowedError'));
  const first = render(<Puzzle on />);
  await wait();
  await tap();
  first.unmount();
  request.mockImplementation(() => {
    throw new Error('no');
  });
  const second = render(<Puzzle on />);
  await tap();
  second.unmount();
  Reflect.deleteProperty(navigator, 'wakeLock');
  render(<Puzzle on />);
  await tap();
  expect(held()).toBe(0);
});
