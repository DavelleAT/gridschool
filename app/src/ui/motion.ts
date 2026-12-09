// Motion (A's, from D-blend card.html): what moves, how long, and when it doesn't.
//   Press        120ms, down 3px, the lip shrinks (CSS :active on buttons and keys).
//   Place digit  pops in .5 > 1.12 > 1, 300ms spring.
//   Wrong        the square shakes, 320ms. The panel says why; nothing is drawn on the board.
//   Right        the square fills mint, the panel rises 360ms, Pip cheers and its cap pops.
//   Solve        a mint wave across the board.
// Never moves: the board grid, digits you didn't touch, text you're reading. Motion off gives every end state at once.
// Motion is off when the phone asks for reduced motion or the app's Motion switch sets data-motion="off" on <html>.
import { useSyncExternalStore } from 'react';

const REDUCE = '(prefers-reduced-motion: reduce)';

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

const SPRING = 'cubic-bezier(0.34, 1.56, 0.64, 1)';
const OUT = 'cubic-bezier(0.2, 0.8, 0.2, 1)';

export const MOTIONS: Record<MotionName, { keyframes: Keyframe[]; options: KeyframeAnimationOptions }> = {
  pop: {
    keyframes: [
      { transform: 'scale(.5)', opacity: 0 },
      { transform: 'scale(1.12)', opacity: 1, offset: 0.7 },
      { transform: 'scale(1)', opacity: 1 },
    ],
    options: { duration: 300, easing: SPRING },
  },
  shake: {
    keyframes: [
      { transform: 'translateX(0)' },
      { transform: 'translateX(-4px)', offset: 0.2 },
      { transform: 'translateX(4px)', offset: 0.4 },
      { transform: 'translateX(-3px)', offset: 0.6 },
      { transform: 'translateX(2px)', offset: 0.8 },
      { transform: 'translateX(0)' },
    ],
    options: { duration: 320, easing: OUT },
  },
  rise: {
    keyframes: [{ transform: 'translateY(100%)' }, { transform: 'translateY(0)' }],
    options: { duration: 360, easing: OUT },
  },
  press: {
    keyframes: [{ transform: 'translateY(0)' }, { transform: 'translateY(3px)' }, { transform: 'translateY(0)' }],
    options: { duration: 240, easing: OUT },
  },
};

/** Plays one of the named motions on an element; does nothing with motion off (the end state is the rest state). */
export function play(el: Element | null | undefined, name: MotionName): Animation | null {
  if (!el || !motionOn() || typeof el.animate !== 'function') return null;
  const m = MOTIONS[name];
  return el.animate(m.keyframes, m.options);
}
