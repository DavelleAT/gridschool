// One text size for a whole lesson, or for a whole question: the largest that fits its longest words. When even the
// smallest is too big for the phone, the board gives way (never under 240px), and the words are never cut. Measured on a
// hidden copy of every step's words, before anything is painted; again when the window changes and when fonts arrive.
import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from 'react';

export interface Fit {
  /** px */
  size: number;
  /** the tallest step, px: every step takes this much, so each name starts in the same place */
  tall: number;
  /** the board's width when it has to give way, px */
  board: number | null;
  /** even that isn't enough (a tiny window, 200% zoom): the words scroll */
  scroll: boolean;
}

const LEAST_BOARD = 240;
const STEP = 0.5;
/** the board is beside the words, not under them (Stage.css) */
const BESIDE = '(min-width: 1000px) and (min-height: 600px), (orientation: landscape) and (max-height: 599px)';
const LAPTOP = '(min-width: 1000px) and (min-height: 600px)';

export function sizesFor(bigger: boolean, laptop: boolean): readonly [least: number, most: number] {
  return bigger ? [18, 30] : laptop ? [22, 28] : [16, 26];
}

/** The largest size, in half pixels, whose tallest step fits `room`; the least one if none does. */
export function largestThatFits(least: number, most: number, room: number, tallAt: (size: number) => number): number {
  let lo = 0,
    hi = Math.round((most - least) / STEP);
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    if (tallAt(least + mid * STEP) <= room) lo = mid;
    else hi = mid - 1;
  }
  return least + lo * STEP;
}

export interface FitOptions {
  /** What the words belong to: when it changes, they're measured again. */
  of?: string;
  /** The least and the most, px. */
  sizes?: typeof sizesFor;
  /** Just before measuring: anything else that shares the screen's height settles here. */
  before?: () => void;
}

/** `fit` is null while measuring: render the probe (every step's words) inside the area the words go in, and the board at
 *  its full width. */
export function useFitWords({ of = '', sizes = sizesFor, before }: FitOptions = {}) {
  const say = useRef<HTMLDivElement>(null);
  const probe = useRef<HTMLDivElement>(null);
  const board = useRef<HTMLDivElement>(null);
  const [done, setDone] = useState<{ of: string; fit: Fit } | null>(null);
  const fit = done?.of === of ? done.fit : null;
  const settle = useEffectEvent(() => before?.());

  useLayoutEffect(() => {
    const area = say.current,
      copy = probe.current,
      under = board.current;
    if (fit || !area || !copy || !under) return;
    settle();
    const cs = getComputedStyle(area);
    const room = area.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
    const tallAt = (size: number) => {
      copy.style.fontSize = `${String(size)}px`;
      return Math.ceil(Math.max(0, ...Array.from(copy.children, (e) => (e as HTMLElement).offsetHeight)));
    };
    const [least, most] = sizes(document.documentElement.dataset.text === 'bigger', window.matchMedia(LAPTOP).matches);
    const size = largestThatFits(least, most, room, tallAt);
    const tall = tallAt(size);
    const over = tall - room;
    const width = under.offsetWidth;
    const beside = window.matchMedia(BESIDE).matches;
    const less = over > 0 && !beside ? Math.min(width, Math.max(LEAST_BOARD, Math.floor(width - over))) : null;
    setDone({ of, fit: { size, tall, board: less, scroll: over > (less === null ? 0 : width - less) } });
  }, [fit, of, sizes]);

  useEffect(() => {
    const again = () => {
      setDone(null);
    };
    // jsdom has no document.fonts
    const fonts = document.fonts as FontFaceSet | undefined;
    window.addEventListener('resize', again);
    // Safari says when fonts start to load but not when they're done (no 'loadingdone'): only its promise does
    let gone = false;
    const wait = () =>
      void fonts?.ready.then(() => {
        if (!gone) again();
      });
    if (fonts?.status === 'loading') wait();
    fonts?.addEventListener('loading', wait);
    fonts?.addEventListener('loadingdone', again);
    return () => {
      gone = true;
      window.removeEventListener('resize', again);
      fonts?.removeEventListener('loading', wait);
      fonts?.removeEventListener('loadingdone', again);
    };
  }, []);
  return { fit, say, probe, board };
}
