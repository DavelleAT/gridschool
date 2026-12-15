import { afterEach, describe, expect, it, vi } from 'vitest';
import { ANNOUNCE_GAP_MS, announce, clearAnnounce, placedLine } from './announce';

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

describe('a new question clears the live region (T15)', () => {
  afterEach(() => {
    vi.useRealTimers();
    live()?.remove();
  });

  it('the last round’s line leaves; a line just announced still goes out', () => {
    vi.useFakeTimers();
    announce('Round done.');
    vi.advanceTimersByTime(ANNOUNCE_GAP_MS);
    clearAnnounce();
    expect(live()?.textContent).toBe('');
    announce('Question 1.');
    clearAnnounce();
    vi.advanceTimersByTime(ANNOUNCE_GAP_MS);
    expect(live()?.textContent).toBe('Question 1.');
  });

  // Codex #6: a line on its way when the page changes belongs to the old page
  it('a line sent just before the page changes is dropped; one that carries still goes out', () => {
    vi.useFakeTimers();
    window.location.hash = '#/play';
    announce('9 placed');
    window.location.hash = '#/today';
    vi.advanceTimersByTime(ANNOUNCE_GAP_MS + 300);
    expect(live()?.textContent).toBe('');
    window.location.hash = '#/play';
    announce('New Easy puzzle. Good luck!', { carry: true });
    window.location.hash = '#/play/game';
    vi.advanceTimersByTime(ANNOUNCE_GAP_MS);
    expect(live()?.textContent).toBe('New Easy puzzle. Good luck!');
  });
  it('a line that went out before the page changed is cleared by the new page (B14), not before', () => {
    vi.useFakeTimers();
    window.location.hash = '#/play';
    announce('9 placed');
    vi.advanceTimersByTime(ANNOUNCE_GAP_MS);
    expect(live()?.textContent).toBe('9 placed');
    window.location.hash = '#/today';
    clearAnnounce();
    expect(live()?.textContent).toBe('');
  });
});
