// How the next puzzle view opens, set just before navigating to it: from Continue or Start the clock runs; a
// reload (nothing set) opens the puzzle paused, as the live app does. Also a toast to show when it opens.
import type { OpenIntent } from './usePlayGame';

let next: OpenIntent = 'paused';
let message = '';

export function openPuzzle(intent: OpenIntent, toast = ''): void {
  next = intent;
  message = toast;
}

/** Read once by the puzzle view. */
export function takeOpenIntent(): { intent: OpenIntent; toast: string } {
  const out = { intent: next, toast: message };
  next = 'paused';
  message = '';
  return out;
}
