// Press and hold: a second thing a button does, with nothing on the screen for it. A right click and the menu key do the
// same. The click that ends a hold does nothing more.
import { useEffect, useRef, type MouseEvent, type PointerEvent } from 'react';

const HOLD_MS = 400,
  MOVE_PX = 12;

export function useHold(onHold: () => void) {
  const press = useRef({ x: 0, y: 0, timer: 0, held: false });
  const stop = () => {
    window.clearTimeout(press.current.timer);
  };
  useEffect(() => {
    const p = press.current;
    return () => {
      window.clearTimeout(p.timer);
    };
  }, []);
  const hold = () => {
    stop();
    if (press.current.held) return;
    press.current.held = true;
    onHold();
  };
  return {
    onPointerDown: (e: PointerEvent) => {
      stop();
      press.current = { x: e.clientX, y: e.clientY, timer: 0, held: false };
      if (e.isPrimary && e.button === 0) press.current.timer = window.setTimeout(hold, HOLD_MS);
    },
    onPointerMove: (e: PointerEvent) => {
      if (Math.hypot(e.clientX - press.current.x, e.clientY - press.current.y) > MOVE_PX) stop();
    },
    onPointerUp: stop,
    onPointerCancel: stop,
    onPointerLeave: stop,
    onContextMenu: (e: MouseEvent) => {
      e.preventDefault();
      // from the keyboard there was no press before it
      if (!e.detail && e.button !== 2) press.current.held = false;
      hold();
    },
    onClickCapture: (e: MouseEvent) => {
      // a key's click has no detail, and isn't a hold's
      if (!press.current.held || !e.detail) return;
      press.current.held = false;
      e.preventDefault();
      e.stopPropagation();
    },
  };
}
