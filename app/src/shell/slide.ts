// Tabs slide (alive fix 3): going to a tab to the right slides the screen left, and back the other way, with a
// crossfade, about 250ms; the current-tab pill moves across. Uses the browser's view transitions
// (document.startViewTransition, Safari 18+); where there are none, or motion is gentle, the switch is instant.
// Only tab changes (a tab tap, or T/L/P on a laptop) slide; Back, links and lessons don't.
import { motionOn } from '../ui/motion';
import type { ScreenId } from './router';

const ORDER: readonly ScreenId[] = ['today', 'learn', 'play'];

let shown: (() => void) | null = null;

/** The shell calls this once the new screen is on the page (scrolled to the top): the slide can start. */
export function screenShown(): void {
  shown?.();
  shown = null;
}

export function canSlide(from: ScreenId, to: ScreenId): boolean {
  return (
    from !== to &&
    ORDER.includes(from) &&
    ORDER.includes(to) &&
    typeof document !== 'undefined' &&
    typeof document.startViewTransition === 'function' &&
    motionOn()
  );
}

/**
 * How long a tap waits for the slide to start. The browser runs the slide's update (the switch itself) only after it
 * has drawn a frame of the old screen; a page that draws no frame (WebKit under load, a busy phone) would leave the
 * tap on the old tab for good. Past this the slide is skipped and the switch made anyway.
 */
export const SLIDE_STALL_MS = 250;

/** Changes tab with a slide when it can (`go` makes the change); otherwise just calls `go`. */
export function slideTab(from: ScreenId, to: ScreenId, go: () => void): void {
  if (!canSlide(from, to)) {
    go();
    return;
  }
  let went = false;
  const goOnce = () => {
    if (went) return;
    went = true;
    go();
  };
  const root = document.documentElement;
  root.dataset.slide = ORDER.indexOf(to) > ORDER.indexOf(from) ? 'forward' : 'back';
  const t = document.startViewTransition(
    () =>
      new Promise<void>((resolve) => {
        // the switch already happened without the slide (a stalled frame, below): nothing left to show
        if (went) {
          resolve();
          return;
        }
        shown?.();
        shown = resolve;
        goOnce();
        window.setTimeout(resolve, 400); // never hold the page if the screen is slow to show
      }),
  );
  const stall = window.setTimeout(() => {
    if (went) return;
    t.skipTransition();
    goOnce();
  }, SLIDE_STALL_MS);
  void t.finished.finally(() => {
    window.clearTimeout(stall);
    delete root.dataset.slide;
  });
}
