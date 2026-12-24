import { useEffect, useRef } from 'react';

/** Number keys on a laptop work wherever focus is in the step (on Notes, Undo, a key), as in Play (B18): a digit goes
 *  to the selected square, Backspace or Delete erases. The board handles its own keys when it has focus. */
export function useNumberKeys(onDigit: (d: number) => void, onErase: () => void = () => undefined) {
  const keys = useRef({ onDigit, onErase });
  useEffect(() => {
    keys.current = { onDigit, onErase };
  });
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
      const t = e.target as HTMLElement | null;
      if (t?.closest('input, textarea, select, [role="dialog"], [role="grid"]')) return;
      if (/^[1-9]$/.test(e.key)) {
        e.preventDefault();
        keys.current.onDigit(Number(e.key));
      } else if (e.key === 'Backspace' || e.key === 'Delete') {
        e.preventDefault();
        keys.current.onErase();
      }
    };
    document.addEventListener('keydown', on);
    return () => {
      document.removeEventListener('keydown', on);
    };
  }, []);
}
