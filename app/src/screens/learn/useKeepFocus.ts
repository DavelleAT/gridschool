// Where the focus goes when the button it was on is gone.
import { useEffect, useRef, type RefObject } from 'react';

/** The button you pressed is gone (Check became Next, or a new question came): the focus goes to the way on, or to the
 *  new question's words, never to the page itself. */
export function useKeepFocus(foot: RefObject<HTMLElement | null>, words: RefObject<HTMLElement | null>, over: boolean) {
  const inside = useRef(false);
  useEffect(() => {
    const stage = foot.current?.closest('.stage');
    const at = document.activeElement;
    // the right answer stays, switched off: Safari can still call it focused here, and only lets go of it later
    const lost = at === document.body || at === null || at.matches(':disabled');
    if (inside.current && lost)
      (over ? foot.current?.querySelector<HTMLElement>('[data-lesson-key="main"]') : words.current)?.focus({
        preventScroll: true,
      });
    inside.current = !!stage?.contains(document.activeElement);
  });
  useEffect(() => {
    const seen = () => {
      inside.current = !!foot.current?.closest('.stage')?.contains(document.activeElement);
    };
    document.addEventListener('focusin', seen);
    return () => {
      document.removeEventListener('focusin', seen);
    };
  }, [foot]);
}
