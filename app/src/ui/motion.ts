// Motion: what moves, how long, and when it only fades.
//   Press        120ms, down 3px, the lip shrinks (CSS :active on buttons and keys).
//   Place digit  pops in .7 > 1.02 > 1, 200ms, on the pop spring (--e-pop).
//   Wrong        the square shakes, 300ms, settling like a spring.
//   Right        the square fills mint, the panel rises (--e-rise), Pip cheers and its cap pops.
//   Solve        a mint wave across the board.
// The curves are real springs (CSS linear(), from scripts/springs.mjs, in tokens.css). A motion that starts again
// while it's still running picks up from where the element is, instead of jumping back to its start.
// Never moves: the board grid, digits you didn't touch, text you're reading.
// Gentle motion: when the phone asks for reduced motion or the app's Motion switch sets data-motion="off" on <html>,
// nothing slides, springs or bounces; changes still fade in about 180ms so right and wrong stay easy to see.
import { useSyncExternalStore } from 'react';

const REDUCE = '(prefers-reduced-motion: reduce)';

/** Full motion (slides, springs, confetti). Off means gentle: fades only. */
export function motionOn(): boolean {
  if (typeof window === 'undefined') return false;
  if (document.documentElement.dataset.motion === 'off') return false;
  return !(typeof window.matchMedia === 'function' && window.matchMedia(REDUCE).matches);
}

/** The app's own Motion switch. */
export function setAppMotion(on: boolean): void {
  if (on) delete document.documentElement.dataset.motion;
  else document.documentElement.dataset.motion = 'off';
}

function subscribe(cb: () => void): () => void {
  const mq = typeof window.matchMedia === 'function' ? window.matchMedia(REDUCE) : null;
  mq?.addEventListener('change', cb);
  const mo = new MutationObserver(cb);
  mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-motion'] });
  return () => {
    mq?.removeEventListener('change', cb);
    mo.disconnect();
  };
}

/** Live: re-renders when the phone setting or the app's switch changes. */
export function useMotionOn(): boolean {
  return useSyncExternalStore(subscribe, motionOn, () => false);
}

export type MotionName = 'pop' | 'shake' | 'rise' | 'press';

interface Motion {
  keyframes: Keyframe[];
  duration: number;
  /** A spring token from tokens.css, or a plain easing. */
  easing: string;
}

/** Full motion. */
export const MOTIONS: Record<MotionName, Motion> = {
  pop: {
    keyframes: [
      { transform: 'scale(.7)', opacity: 0 },
      { transform: 'scale(1)', opacity: 1 },
    ],
    duration: 200,
    easing: '--e-pop',
  },
  shake: {
    keyframes: [
      { transform: 'translateX(0)' },
      { transform: 'translateX(-4px)', offset: 0.18 },
      { transform: 'translateX(3.5px)', offset: 0.38 },
      { transform: 'translateX(-2.5px)', offset: 0.58 },
      { transform: 'translateX(1.5px)', offset: 0.78 },
      { transform: 'translateX(0)' },
    ],
    duration: 300,
    easing: 'linear', // the decaying swings are the spring
  },
  rise: {
    keyframes: [{ transform: 'translateY(100%)' }, { transform: 'translateY(0)' }],
    duration: 360,
    easing: '--e-rise',
  },
  press: {
    keyframes: [{ transform: 'translateY(0)' }, { transform: 'translateY(3px)' }, { transform: 'translateY(0)' }],
    duration: 240,
    easing: '--e-press',
  },
};

/** Gentle motion: fades only (no transform), 180ms. Press has none: the key's color change is enough. */
export const GENTLE: Record<MotionName, Motion | null> = {
  pop: { keyframes: [{ opacity: 0 }, { opacity: 1 }], duration: 180, easing: 'ease-out' },
  shake: { keyframes: [{ opacity: 1 }, { opacity: 0.45 }, { opacity: 1 }], duration: 200, easing: 'ease-in-out' },
  rise: { keyframes: [{ opacity: 0 }, { opacity: 1 }], duration: 180, easing: 'ease-out' },
  press: null,
};

const easings = new Map<string, string>();
function easing(e: string): string {
  if (!e.startsWith('--')) return e;
  let v = easings.get(e);
  if (v === undefined) {
    v = getComputedStyle(document.documentElement).getPropertyValue(e).trim();
    if (v) easings.set(e, v);
  }
  return v || 'ease-out';
}

const ID = 'gs-motion';

/**
 * Plays one of the named motions on an element. Full motion springs; gentle motion only fades. If one is still
 * running on the element, the new one starts from where the element is now (no jump back to the start).
 */
export function play(el: Element | null | undefined, name: MotionName): Animation | null {
  if (!el || typeof el.animate !== 'function') return null;
  const full = motionOn();
  const m = full ? MOTIONS[name] : GENTLE[name];
  if (!m) return null;
  let keyframes = m.keyframes;
  const running = el.getAnimations().filter((a) => a.id === ID && a.playState === 'running');
  if (running.length) {
    const now = getComputedStyle(el);
    const from: Keyframe = { opacity: now.opacity };
    if (full) from.transform = now.transform === 'none' ? 'none' : now.transform;
    running.forEach((a) => {
      a.cancel();
    });
    keyframes = [{ ...keyframes[0], ...from }, ...keyframes.slice(1)];
  }
  const a = el.animate(keyframes, { duration: m.duration, easing: easing(m.easing) });
  a.id = ID;
  return a;
}
