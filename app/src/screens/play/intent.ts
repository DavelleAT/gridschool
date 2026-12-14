// How the next puzzle view opens, set just before navigating to it: from Continue or Start the clock runs; a
// reload (nothing set) opens the puzzle paused, as the live app does.
import type { OpenIntent } from './usePlayGame';

let next: OpenIntent = 'paused';

export function openPuzzle(intent: OpenIntent): void {
  next = intent;
}

/** Read once by the puzzle view. */
export function takeOpenIntent(): OpenIntent {
  const out = next;
  next = 'paused';
  return out;
}
