// What every motion uses: waiting for the new screen, fading, and quieting the page's own way in.
import { real, reals } from './picture';
import type { Run } from './run';

/** How long things travel: --t-slide to --t-sheet in tokens.css. */
export const TRAVEL = 440;
/** One plain fade, inside gentle motion's --t-fade. */
export const QUICK = 160;
/** A puzzle's board, or Paused's covered one. */
export const BOARD = '.stage > :is(.board, .stage-rest)';
export const LEAVE = '.ui-stage-top [aria-label="Leave puzzle"]';

/** Waits for a part of the new screen: a puzzle's numbers, a lesson's words. The old picture stays up meanwhile. */
export function ready(run: Run, selector: string, ms = 700): Promise<HTMLElement | null> {
  const now = real(selector);
  if (now) return Promise.resolve(now);
  return new Promise((ok) => {
    const done = (el: HTMLElement | null) => {
      watch.disconnect();
      window.clearTimeout(timer);
      ok(run.ended ? null : el);
    };
    const watch = new MutationObserver(() => {
      const el = real(selector);
      if (el || run.ended) done(el);
    });
    const timer = window.setTimeout(() => {
      done(null);
    }, ms);
    run.onEnd(() => {
      done(null);
    });
    const root = document.getElementById('root');
    if (root) watch.observe(root, { childList: true, subtree: true, attributeFilter: ['class'] });
  });
}

export function fadeAway(run: Run, el: HTMLElement | null | undefined, ms = QUICK, delay = 0): void {
  if (el) run.move(el, [{ opacity: el.style.opacity || 1 }, { opacity: 0 }], { ms, delay, ease: 'ease-out' });
}
/** A real element fades in. */
export function fadeIn(run: Run, el: Element | null | undefined, ms: number, delay = 0): void {
  run.move(el, [{ opacity: 0 }, { opacity: 1 }], { ms, delay, ease: 'ease-out' }, true);
}

const ENTERS = '.enter-row, .enter-box, .enter-col, .play-deal span, .learn-slot > button';
/** The page's own way in (its squares sliding, growing, dropping) gives way to the motion that brings it. */
export function noEntrance(run: Run): void {
  const still = () => {
    for (const el of reals(ENTERS)) el.style.animation = 'none';
  };
  still();
  // Play's puzzles come a moment after its page
  const watch = new MutationObserver(still);
  const root = document.getElementById('root');
  if (root) watch.observe(root, { childList: true, subtree: true });
  run.onEnd(() => {
    watch.disconnect();
  });
}
/** The tab bar comes up from under the window's edge. */
export const bringBar = (run: Run): void => {
  run.move(real('.tabbar'), [{ translate: '0 130%' }, { translate: '0 0' }], { ms: TRAVEL }, true);
};
/** Where the tab bar starts, or the window ends. */
export const barTop = (): number => real('.tabbar')?.getBoundingClientRect().top ?? window.innerHeight;
export const colorOf = (el: Element): string => getComputedStyle(el).backgroundColor;
