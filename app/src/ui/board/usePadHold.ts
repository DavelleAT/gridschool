// The fingers on the number pad. Press and hold a digit key (the live app's playHoldDigit): after 400ms it writes the
// other kind (a note in digits mode, a digit in notes mode) without switching. Moving more than 12px cancels; the click
// that ends a hold does nothing more.
// Fast fingers overlap: the next key goes down before the last comes up. Then nothing is a hold, and because a browser
// sends no click for either finger, each key is pressed as its own finger lifts.
// Spread the returned handlers on the element around the keys.
import { useEffect, useRef, type MouseEvent, type PointerEvent } from 'react';

const HOLD_MS = 400,
  MOVE_PX = 12,
  /** a click this soon after a finger lifts is that finger's own */
  CLICK_MS = 500;

interface Press {
  key: HTMLButtonElement;
  x: number;
  y: number;
  timer: number;
  /** held: the other kind is written */
  fired: boolean;
  /** another finger was down with it */
  overlapped: boolean;
}

export function usePadHold(onHold: (digit: number) => void) {
  // the fingers down now, by pointer
  const down = useRef(new Map<number, Press>());
  // keys whose press is already answered (a hold, or an overlapped tap), and until when a click is still that press's own
  const answered = useRef(new Map<HTMLButtonElement, number>());
  // our own click on a key, let through
  const pressing = useRef(false);
  const held = useRef(onHold);
  useEffect(() => {
    held.current = onHold;
  });
  useEffect(() => {
    const presses = down.current;
    return () => {
      for (const p of presses.values()) window.clearTimeout(p.timer);
      presses.clear();
    };
  }, []);

  const lift = (e: PointerEvent) => {
    const p = down.current.get(e.pointerId);
    if (p) window.clearTimeout(p.timer);
    down.current.delete(e.pointerId);
    return p;
  };
  const drop = (e: PointerEvent) => {
    lift(e);
  };
  return {
    onPointerDown: (e: PointerEvent) => {
      const key = (e.target as HTMLElement).closest<HTMLButtonElement>('.number-pad-key');
      if (!key || key.disabled || key.getAttribute('aria-disabled') === 'true' || e.button > 0) return;
      // the first finger down: any press still here lost its end (the pad went away under it)
      for (const p of down.current.values()) {
        window.clearTimeout(p.timer);
        p.overlapped = true;
      }
      if (e.isPrimary) down.current.clear();
      const overlapped = down.current.size > 0;
      answered.current.delete(key);
      const press: Press = { key, x: e.clientX, y: e.clientY, timer: 0, fired: false, overlapped };
      const d = Number(key.firstChild?.textContent);
      if (!overlapped && d >= 1 && d <= 9)
        press.timer = window.setTimeout(() => {
          press.fired = true;
          held.current(d);
        }, HOLD_MS);
      down.current.set(e.pointerId, press);
    },
    onPointerMove: (e: PointerEvent) => {
      const p = down.current.get(e.pointerId);
      if (p && Math.hypot(e.clientX - p.x, e.clientY - p.y) > MOVE_PX) window.clearTimeout(p.timer);
    },
    onPointerUp: (e: PointerEvent) => {
      const p = lift(e);
      if (!p || !(p.fired || p.overlapped)) return;
      answered.current.set(p.key, e.timeStamp + CLICK_MS);
      if (p.fired) return;
      const r = p.key.getBoundingClientRect();
      if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) return;
      pressing.current = true;
      p.key.click();
      pressing.current = false;
    },
    onPointerCancel: drop,
    onPointerLeave: drop,
    onClickCapture: (e: MouseEvent) => {
      const key = (e.target as HTMLElement).closest<HTMLButtonElement>('.number-pad-key');
      const until = key ? answered.current.get(key) : undefined;
      if (pressing.current || !key || until === undefined) return;
      answered.current.delete(key);
      if (e.timeStamp > until) return;
      e.stopPropagation();
      e.preventDefault();
    },
    onContextMenu: (e: MouseEvent) => {
      e.preventDefault();
    },
  };
}
