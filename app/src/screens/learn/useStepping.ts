// Moving through a lesson's steps without the buttons: a sideways swipe (a tap or a scroll isn't one) and the Left and
// Right arrow keys.
import { useEffect, useEffectEvent, useRef, type PointerEvent } from 'react';

/** Left is the next step, right the one before. A tap, a short drag or a mostly up-and-down move (a scroll) isn't a swipe. */
const SWIPE_MIN_PX = 48;

export function swipeStep(dx: number, dy: number): -1 | 0 | 1 {
  if (Math.abs(dx) < SWIPE_MIN_PX || Math.abs(dx) < Math.abs(dy) * 1.5) return 0;
  return dx < 0 ? 1 : -1;
}

const OWN_ARROWS = 'input, textarea, select, [role="radiogroup"], [role="grid"], [role="slider"]';

/** `step` gets 1 for the next step, -1 for the one before. Returns the swipe's handlers. */
export function useStepping(step: (by: 1 | -1) => void) {
  const from = useRef<{ x: number; y: number } | null>(null);
  const onArrow = useEffectEvent(step);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
      // a control that uses the arrows itself keeps them: on the board they move between squares
      if ((e.target as HTMLElement | null)?.closest(OWN_ARROWS)) return;
      e.preventDefault();
      onArrow(e.key === 'ArrowRight' ? 1 : -1);
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
    };
  }, []);
  return {
    onPointerDown: (e: PointerEvent) => {
      from.current = e.pointerType === 'mouse' ? null : { x: e.clientX, y: e.clientY };
    },
    onPointerCancel: () => {
      from.current = null;
    },
    onPointerUp: (e: PointerEvent) => {
      const at = from.current;
      from.current = null;
      const by = at ? swipeStep(e.clientX - at.x, e.clientY - at.y) : 0;
      if (by) step(by);
    },
  };
}
