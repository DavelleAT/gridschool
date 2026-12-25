// Fingers on the pad: two at once are two taps, never a hold; one held writes the other kind; a cancelled press, or a pad
// that has gone, writes nothing.
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { NumberPad } from './NumberPad';
import { usePadHold } from './usePadHold';

const onHold = vi.fn(),
  onDigit = vi.fn();
function Pad() {
  return (
    <div {...usePadHold(onHold)}>
      <NumberPad onDigit={onDigit} onErase={vi.fn()} />
    </div>
  );
}
const key = (d: number) => screen.getByRole('button', { name: String(d) });
const down = (d: number, pointerId: number, isPrimary = pointerId === 1) =>
  fireEvent.pointerDown(key(d), { pointerId, isPrimary, button: 0 });
const up = (d: number, pointerId: number) => fireEvent.pointerUp(key(d), { pointerId });
const wait = (ms: number) => vi.advanceTimersByTime(ms);

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  onHold.mockClear();
  onDigit.mockClear();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

it('two overlapping taps are two taps: no hold fires, and each number goes in once', () => {
  render(<Pad />);
  down(1, 1);
  wait(40);
  down(2, 2);
  wait(60);
  up(1, 1);
  up(2, 2);
  // a browser that does send their clicks: they're already answered
  fireEvent.click(key(1));
  fireEvent.click(key(2));
  wait(1000);
  expect(onHold).not.toHaveBeenCalled();
  expect(onDigit.mock.calls).toEqual([[1], [2]]);
  // the next tap on the same key is a new one
  down(1, 1);
  up(1, 1);
  fireEvent.click(key(1));
  expect(onDigit).toHaveBeenCalledTimes(3);
});
it('a hold writes the other kind once, and its click does nothing more', () => {
  render(<Pad />);
  down(4, 1);
  wait(399);
  expect(onHold).not.toHaveBeenCalled();
  wait(1);
  up(4, 1);
  fireEvent.click(key(4));
  expect(onHold.mock.calls).toEqual([[4]]);
  expect(onDigit).not.toHaveBeenCalled();
});
it('a cancelled press writes nothing, alone or with another', () => {
  render(<Pad />);
  down(1, 1);
  down(2, 2);
  fireEvent.pointerCancel(key(1), { pointerId: 1 });
  fireEvent.pointerCancel(key(2), { pointerId: 2 });
  down(3, 1);
  fireEvent.pointerCancel(key(3), { pointerId: 1 });
  wait(1000);
  expect(onHold).not.toHaveBeenCalled();
  expect(onDigit).not.toHaveBeenCalled();
});
it('the pad going away under a finger ends the press', () => {
  const { unmount } = render(<Pad />);
  down(1, 1);
  unmount();
  wait(1000);
  expect(onHold).not.toHaveBeenCalled();
});
it('a press that lost its end doesn’t turn later holds into taps', () => {
  render(<Pad />);
  down(1, 1);
  // no up: the next first finger starts afresh
  down(2, 7, true);
  wait(400);
  expect(onHold.mock.calls).toEqual([[2]]);
});
