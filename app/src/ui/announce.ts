// One live region for the whole app (#app-live, written into index.html so it's there from page load). A status line
// inserted with its text already in it is the pattern VoiceOver on iOS most often skips (audit D1, D3, D8), so toasts,
// the coach, digits placed and answer feedback are spoken through this one region instead.
import { useEffect } from 'react';

const ID = 'app-live';
/** The region empties first and fills a moment later, so the same line twice in a row is heard twice. */
export const ANNOUNCE_GAP_MS = 60;
let timer = 0;
let pending = false;

function region(): HTMLElement {
  const found = document.getElementById(ID);
  if (found) return found;
  const el = document.createElement('p');
  el.id = ID;
  el.className = 'sr-only';
  el.setAttribute('aria-live', 'polite');
  el.setAttribute('aria-atomic', 'true');
  document.body.append(el);
  return el;
}

/**
 * Says a line through the live region. A line belongs to the page it was sent from: if the page changes in the moment
 * before it goes out, it's dropped, so "9 placed" never lands on Today (Codex #6). `carry` keeps a line that goes
 * with the page change it comes with (the new puzzle greeting, a toast).
 */
export function announce(text: string, { carry = false }: { carry?: boolean } = {}): void {
  const line = text.replace(/\s+/g, ' ').trim();
  if (!line) return;
  const el = region();
  el.textContent = '';
  window.clearTimeout(timer);
  pending = true;
  const page = window.location.hash;
  timer = window.setTimeout(() => {
    pending = false;
    if (carry || window.location.hash === page) el.textContent = line;
  }, ANNOUNCE_GAP_MS);
}

/**
 * A new question is on screen (fix T15): the last round's result or answer leaves the region, so a screen reader
 * reading through the page doesn't find it there. A line on its way (just announced) still goes out.
 */
export function clearAnnounce(): void {
  if (pending) return;
  const el = document.getElementById(ID);
  if (el) el.textContent = '';
}

/** Speaks the line whenever it changes to something new (an empty line says nothing). */
export function useAnnounce(text: string | null | undefined): void {
  useEffect(() => {
    if (text) announce(text);
  }, [text]);
}

/** useAnnounce where a hook can't go (after an early return): renders nothing. */
export function Announce({ text }: { text: string }): null {
  useAnnounce(text);
  return null;
}

/** Lines read out as one: each ends with a full stop unless it already ends with one, ! or ?, so a title such as
 *  "Right! Spot on." and the text under it never make "Spot on.." or "Right!." (E2). Empty lines are left out. */
export function sayLines(...lines: (string | null | undefined)[]): string {
  return lines
    .map((l) => (l ?? '').replace(/\s+/g, ' ').trim())
    .filter(Boolean)
    .map((l) => (/[.!?:…]$/.test(l) ? l : l + '.'))
    .join(' ');
}

/** What a screen reader hears after a digit goes in: "7 placed", or "7 is not right." and the count, when shown. */
export function placedLine(digit: number, wrongCount: string | null): string {
  return wrongCount === null ? `${String(digit)} placed` : `${String(digit)} is not right. ${wrongCount}`;
}
