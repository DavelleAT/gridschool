import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ANNOUNCE_GAP_MS, sayLines } from './announce';
import { AnswerPanel } from './AnswerPanel';

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  document.getElementById('app-live')?.remove();
});

// E2 (Review 4, fresh eyes #48): the live region read "Right! Spot on.. All the notes are right" and "Right!."
describe('the answer sheet is read out without a doubled full stop (E2)', () => {
  const heard = (title: string, body: React.ReactNode) => {
    vi.useFakeTimers();
    render(
      <AnswerPanel tone="right" title={title} pip={false}>
        {body}
      </AnswerPanel>,
    );
    vi.advanceTimersByTime(ANNOUNCE_GAP_MS);
    return document.getElementById('app-live')?.textContent;
  };
  it('a title that ends with a full stop, then its text', () => {
    expect(heard('Right! Spot on.', <p>All the notes are right.</p>)).toBe('Right! Spot on. All the notes are right.');
  });
  it('a title alone', () => {
    expect(heard('Right!', null)).toBe('Right!');
  });
  it('a title without a stop gets one; each block of the text is its own line', () => {
    expect(
      heard(
        'Not quite',
        <>
          <p>Look again</p>
          <div>
            <b>Level up!</b> Next boards show every number’s notes.
          </div>
        </>,
      ),
    ).toBe('Not quite. Look again. Level up! Next boards show every number’s notes.');
  });
  it('sayLines leaves out empty lines', () => {
    expect(sayLines('Right!', '', null, ' Spot on. ')).toBe('Right! Spot on.');
  });
});
