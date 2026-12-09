// Haptics (A's, from D-blend card.html). On by default (the app's Haptics switch turns them off); they follow
// the phone: where the browser has no vibration (iPhone Safari), nothing happens.
//   Place a digit: a light tap.   Right: a success pattern.   Wrong: two short taps.   Solved: a longer pattern.
export type HapticName = 'tap' | 'right' | 'wrong' | 'solved';

export const HAPTICS: Record<HapticName, number | number[]> = {
  tap: 8,
  right: [12, 60, 18],
  wrong: [14, 70, 14],
  solved: [16, 60, 16, 60, 30],
};

let enabled = true;

export function setHapticsEnabled(on: boolean): void {
  enabled = on;
}
export function hapticsEnabled(): boolean {
  return enabled;
}

export function buzz(name: HapticName): void {
  if (!enabled || typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') return;
  // before the first tap the browser blocks it and logs an error (a screen that cheers as it opens)
  if ('userActivation' in navigator && !navigator.userActivation.hasBeenActive) return;
  try {
    navigator.vibrate(HAPTICS[name]);
  } catch {
    /* not allowed here (no user gesture yet): skip */
  }
}
