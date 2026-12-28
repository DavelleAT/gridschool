// The lesson keys (the live app's wide-screen keys, hunt B4): H takes the next rung of whatever hint ladder is on
// screen, S takes Show me only when it's offered, Enter presses the step's main button (Watch's Next) unless focus is
// already on a control or a square, and Escape leaves the lesson. Letters never act while typing in a field. The buttons
// are found on screen, as the live app finds them, so every stage (Watch, Practice, Spot, Keep sharp) gets the same keys
// without wiring each button.
import { useEffect, useEffectEvent } from 'react';

/** Marks a button for a lesson key: hint (H), main (Enter). */
export type LessonKey = 'hint' | 'main';
export const keyAttr = (k: LessonKey) => ({ 'data-lesson-key': k });

// what's inert can't be pressed, by a key either: a picture of the screen that's leaving (src/motion) is
const shown = (el: HTMLElement) =>
  !el.closest('[inert]') &&
  !(el as HTMLButtonElement).disabled &&
  el.getAttribute('aria-disabled') !== 'true' &&
  el.getClientRects().length > 0;
const find = (sel: string) => [...document.querySelectorAll<HTMLElement>(sel)].find(shown);
const HINT = '[data-lesson-key="hint"]';
const ON_CONTROL = 'button, a, input, textarea, select, summary, [role="radio"], [role="switch"], [role="gridcell"]';

/** What a key does on the lesson now on screen; true when it acted. */
export function lessonKey(e: KeyboardEvent, leave: () => void): boolean {
  if (e.altKey || e.ctrlKey || e.metaKey) return false;
  const el = e.target instanceof HTMLElement ? e.target : null;
  if (el?.closest('input, textarea, select, [contenteditable="true"]')) return false;
  if (document.querySelector('[role="dialog"][aria-modal="true"]')) return false; // a dialog takes its own keys
  const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
  let b: HTMLElement | undefined;
  if (k === 'h') b = find(HINT);
  else if (k === 's')
    b = [...document.querySelectorAll<HTMLElement>('main button')].find(
      (x) => shown(x) && /^\s*Show me\b/.test(x.textContent),
    );
  else if (k === 'Enter') {
    if (el?.closest(ON_CONTROL)) return false;
    b = find('[data-lesson-key="main"]');
  } else if (k === 'Escape') {
    leave();
    return true;
  }
  if (!b) return false;
  b.click();
  return true;
}

/** The lesson keys while a lesson (or Keep sharp) is on screen; Escape leaves for the screen it came from. */
export function useLessonKeys(leave: () => void): void {
  const onKey = useEffectEvent((e: KeyboardEvent) => {
    if (e.defaultPrevented) return;
    if (lessonKey(e, leave)) e.preventDefault();
  });
  useEffect(() => {
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
    };
  }, []);
}
