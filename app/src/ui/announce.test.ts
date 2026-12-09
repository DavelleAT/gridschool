import { afterEach, describe, expect, it, vi } from 'vitest';
import { ANNOUNCE_GAP_MS, announce, placedLine } from './announce';

const live = () => document.getElementById('app-live');

describe('announce: one live region for the app (audit D1, D3, D8)', () => {
  afterEach(() => {
    vi.useRealTimers();
    live()?.remove();
  });

  it('uses the region that is in the page from the start', () => {
    vi.useFakeTimers();
    document.body.innerHTML = '<p id="app-live" class="sr-only" aria-live="polite" aria-atomic="true"></p>';
    const first = live();
    announce('Auto-notes off.');
    vi.advanceTimersByTime(ANNOUNCE_GAP_MS);
    expect(live()).toBe(first);
    expect(first?.textContent).toBe('Auto-notes off.');
  });

  it('empties first, so the same line twice is heard twice', () => {
    vi.useFakeTimers();
    announce('3 placed');
    vi.advanceTimersByTime(ANNOUNCE_GAP_MS);
    announce('3 placed');
    expect(live()?.textContent).toBe('');
    vi.advanceTimersByTime(ANNOUNCE_GAP_MS);
    expect(live()?.textContent).toBe('3 placed');
    expect(live()?.getAttribute('aria-live')).toBe('polite');
  });

  it('says nothing for an empty line', () => {
    vi.useFakeTimers();
    announce('Hello');
    vi.advanceTimersByTime(ANNOUNCE_GAP_MS);
    announce('   ');
    vi.advanceTimersByTime(ANNOUNCE_GAP_MS);
    expect(live()?.textContent).toBe('Hello');
  });

  it('placedLine: placed, or not right with the count', () => {
    expect(placedLine(7, null)).toBe('7 placed');
    expect(placedLine(7, 'Mistakes: 2.')).toBe('7 is not right. Mistakes: 2.');
  });
});
