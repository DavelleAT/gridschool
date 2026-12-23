import { act, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { LivePip, SLEEP_AFTER } from './LivePip';

afterEach(() => {
  vi.useRealTimers();
});

describe('Pip nods off only with nothing to say (D23)', () => {
  it.each([
    ['idle', 'sleeping'],
    ['cheering', 'cheering'],
    ['pointing', 'pointing'],
  ] as const)('%s for 30 seconds shows %s', (pose, after) => {
    vi.useFakeTimers();
    const { container } = render(<LivePip pose={pose} />);
    act(() => {
      vi.advanceTimersByTime(SLEEP_AFTER + 100);
    });
    expect(container.querySelector('.pip-live')?.getAttribute('data-state')).toBe(after);
  });
});
