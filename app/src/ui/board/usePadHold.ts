// Press and hold a digit key (the live app's playHoldDigit): after 400ms it writes the other kind (a note in
// digits mode, a digit in notes mode) without switching. Moving more than 12px cancels; the click that ends a hold
// does nothing more. Spread the returned handlers on the element around the keys.
import { useRef, type MouseEvent, type PointerEvent } from 'react';

const HOLD_MS = 400,
  MOVE_PX = 12;

export function usePadHold(onHold: (digit: number) => void) {
  const hold = useRef<{ x: number; y: number; t: number; fired: boolean } | null>(null);
  const cancel = () => {
    if (hold.current && !hold.current.fired) {
      window.clearTimeout(hold.current.t);
      hold.current = null;
    }
  };
  return {
    onPointerDown: (e: PointerEvent) => {
      const k = (e.target as HTMLElement).closest<HTMLButtonElement>('.number-pad-key:not(.number-pad-erase)');
      if (!k || k.disabled || k.getAttribute('aria-disabled') === 'true' || e.button > 0) return;
      const d = Number(k.firstChild?.textContent);
      if (!(d >= 1 && d <= 9)) return;
      const h = {
        x: e.clientX,
        y: e.clientY,
        fired: false,
        t: window.setTimeout(() => {
          h.fired = true;
          onHold(d);
        }, HOLD_MS),
      };
      hold.current = h;
    },
    onPointerMove: (e: PointerEvent) => {
      const h = hold.current;
      if (h && !h.fired && Math.hypot(e.clientX - h.x, e.clientY - h.y) > MOVE_PX) cancel();
    },
    onPointerUp: cancel,
    onPointerCancel: cancel,
    onClickCapture: (e: MouseEvent) => {
      if (hold.current?.fired) {
        e.stopPropagation();
        e.preventDefault();
      }
      hold.current = null;
    },
    onContextMenu: (e: MouseEvent) => {
      e.preventDefault();
    },
  };
}
