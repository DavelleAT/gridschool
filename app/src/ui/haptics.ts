// Haptics (alive fix 1). On by default (the app's Haptics switch turns them off). Two ways, by phone:
//   iPhone: Safari has no navigator.vibrate. Since iOS 18 a native switch (<input type="checkbox" switch>) gives
//     the system tick when it's toggled, and since iOS 26.5 only when the finger itself taps it. So the keys and
//     buttons that tick carry an invisible switch over them (HapticTick): one tick per real tap, the same tick
//     every time. Ticks from code are silent there, so right, wrong and solved have none.
//   Android (and other phones with vibration): navigator.vibrate patterns, below.
//   Neither (a laptop, an iPad): no haptics, and Settings doesn't offer them.
import { useSyncExternalStore } from 'react';

export type HapticName = 'tap' | 'right' | 'wrong' | 'solved';

export const HAPTICS: Record<HapticName, number | number[]> = {
  tap: 8,
  right: [12, 60, 18],
  wrong: [14, 70, 14],
  solved: [16, 60, 16, 60, 30],
};

export type HapticWay = 'switch' | 'vibrate' | 'none';

/** What this phone can do. */
export function hapticWay(): HapticWay {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return 'none';
  // the switch tick is an iPhone thing (an iPad or a Mac has the switch but no tick)
  if ('switch' in HTMLInputElement.prototype && /iPhone/.test(navigator.userAgent)) return 'switch';
  const touch = typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
  if (typeof navigator.vibrate === 'function' && touch) return 'vibrate';
  return 'none';
}

let enabled = true;
const subs = new Set<() => void>();

export function setHapticsEnabled(on: boolean): void {
  if (on === enabled) return;
  enabled = on;
  subs.forEach((f) => {
    f();
  });
}

/** True where keys and buttons should carry the invisible switch: an iPhone, with Haptics on. Live. */
export function useSwitchTicks(): boolean {
  return useSyncExternalStore(
    (cb) => {
      subs.add(cb);
      return () => {
        subs.delete(cb);
      };
    },
    () => enabled && hapticWay() === 'switch',
    () => false,
  );
}

/** A vibration pattern (Android). On iPhone the tick comes from the tap itself (HapticTick), so this does nothing. */
export function buzz(name: HapticName): void {
  if (!enabled || hapticWay() !== 'vibrate') return;
  // before the first tap the browser blocks it and logs an error (a screen that cheers as it opens)
  if ('userActivation' in navigator && !navigator.userActivation.hasBeenActive) return;
  try {
    navigator.vibrate(HAPTICS[name]);
  } catch {
    /* not allowed here (no user gesture yet): skip */
  }
}
