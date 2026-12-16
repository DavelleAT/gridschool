// How the next puzzle view opens, set just before navigating to it: from Continue or Start the clock runs; a
// reload (nothing set) opens the puzzle paused, as the live app does.
import type { OpenIntent } from './usePlayGame';

let next: OpenIntent = 'paused';

export function openPuzzle(intent: OpenIntent): void {
  next = intent;
}

/**
 * Read without using it up: a puzzle view reached from another screen (Today's puzzle item, C21) can be drawn more
 * than once before it shows (its screen's code and the puzzle still loading), so it reads the intent while drawing
 * and uses it up only once it's on screen (doneOpenIntent).
 */
export const peekOpenIntent = (): OpenIntent => next;
export function doneOpenIntent(): void {
  next = 'paused';
}
