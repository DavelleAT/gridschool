// The second half of a double tap, and a key held down, press nothing new.
// - guardDoubleTap: a press that puts another button under the finger (Next, and the new question's Not sure) calls it with
//   its click. A tap in the same place right after is dropped, whatever is there by then, on this screen or the next.
//   A tap anywhere else counts, and so does a key: pressing Enter twice is on purpose.
// - useHeldEnter: a held Enter presses its button once.
// - useQuiet: for an answer that loses something for good (Dialog): nothing counts until it's been up a moment.
import { useEffect, useState } from 'react';

/** Two taps closer together than this are one double tap. */
export const DOUBLE_TAP_MS = 350;
/** How far apart its two taps can land, in px. */
const NEAR_PX = 48;
/** Longer than a double tap and a sheet's rise, shorter than reading it. */
export const GUARD_MS = 600;

type Tap = Pick<MouseEvent, 'detail' | 'clientX' | 'clientY' | 'timeStamp'>;
let first: { x: number; y: number; at: number } | null = null;

export function guardDoubleTap(e: Tap): void {
  // a click from a key or a screen reader has no detail
  if (!e.detail) return;
  first = { x: e.clientX, y: e.clientY, at: e.timeStamp };
  window.addEventListener('click', onNext, true);
}
function onNext(e: MouseEvent): void {
  if (!first || !e.detail) return;
  if (e.timeStamp - first.at < DOUBLE_TAP_MS && Math.hypot(e.clientX - first.x, e.clientY - first.y) < NEAR_PX) {
    // the wait starts again, so a third and a fourth tap are dropped too
    first.at = e.timeStamp;
    e.preventDefault();
    e.stopPropagation();
    return;
  }
  first = null;
  window.removeEventListener('click', onNext, true);
}

// the click being answered now
let now: MouseEvent | null = null;
window.addEventListener(
  'click',
  (e) => {
    now = e;
    window.setTimeout(() => {
      now = null;
    });
  },
  true,
);
/** guardDoubleTap, for what isn't given the click: whatever is answering one now. A key's press has none. */
export function guardThisTap(): void {
  if (now) guardDoubleTap(now);
}

/** Once, for the whole app. Undo and the arrow keys still repeat; a text box takes its own keys. */
export function useHeldEnter(): void {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!e.repeat || e.key !== 'Enter') return;
      if (e.target instanceof HTMLElement && e.target.closest('input, textarea, select')) return;
      e.preventDefault();
    };
    window.addEventListener('keydown', onKey, true);
    return () => {
      window.removeEventListener('keydown', onKey, true);
    };
  }, []);
}

/** Ready after `ms` of quiet; `early` says a press came too soon, which starts the wait again. */
export function useQuiet(ms: number): { ready: boolean; early: () => void } {
  const [ready, setReady] = useState(false);
  const [n, setN] = useState(0);
  useEffect(() => {
    if (ready) return;
    const t = window.setTimeout(() => {
      setReady(true);
    }, ms);
    return () => {
      window.clearTimeout(t);
    };
  }, [ready, n, ms]);
  return {
    ready,
    early: () => {
      setN((k) => k + 1);
    },
  };
}
