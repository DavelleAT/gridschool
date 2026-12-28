// One motion at a time. A run holds what a motion added to the page and every change it made to a real element, so ending
// it, early or not, leaves the page exactly as the app drew it.
import { easing } from '../ui/motion';

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}
export const boxOf = (el: Element): Box => {
  const r = el.getBoundingClientRect();
  return { x: r.left, y: r.top, w: r.width, h: r.height };
};
export const windowBox = (): Box => ({ x: 0, y: 0, w: window.innerWidth, h: window.innerHeight });
/** What makes an element drawn at `at` look as if it were at `to`, from its top left corner. */
export const over = (at: Box, to: Box): string =>
  `translate(${String(to.x - at.x)}px, ${String(to.y - at.y)}px) scale(${String(to.w / at.w)}, ${String(to.h / at.h)})`;
/** At least most of it can be seen, above `end` (the tab bar's top, say): something can fly there, or from there. */
export function inView(b: Box, end = window.innerHeight): boolean {
  if (!(b.w > 0 && b.h > 0)) return false;
  const wide = Math.min(b.x + b.w, window.innerWidth) - Math.max(b.x, 0),
    high = Math.min(b.y + b.h, end) - Math.max(b.y, 0);
  return wide > b.w * 0.6 && high > b.h * 0.6;
}

export interface Move {
  ms: number;
  delay?: number;
  ease?: string;
  /** a real element stays as it is until its turn comes, instead of waiting in its first frame */
  waits?: boolean;
}

export class Run {
  /** the app's own elements it moves */
  readonly moved = new Set<Element>();
  private anims: Animation[] = [];
  private undo: (() => void)[] = [];
  private over = false;
  private timer = 0;
  readonly kind: string;
  constructor(kind: string) {
    this.kind = kind;
  }

  get ended(): boolean {
    return this.over;
  }
  /** `real`: an element of the app's own, not a picture. Where it is by then is copied into a picture taken midway. */
  move(
    el: Element | null | undefined,
    frames: Keyframe[],
    { ms, delay = 0, ease = '--glide', waits = false }: Move,
    real = false,
  ): void {
    if (this.over || !el) return;
    const timing: KeyframeAnimationOptions = {
      duration: ms,
      delay,
      easing: easing(ease),
      fill: waits ? 'none' : real ? 'backwards' : 'both',
    };
    const play = (t: KeyframeAnimationOptions) => {
      this.anims.push(el.animate(frames, t));
      if (real) this.moved.add(el);
    };
    try {
      play(timing);
    } catch {
      // a browser without linear() curves
      play({ ...timing, easing: 'ease-out' });
    }
  }
  /** Sets styles on a real element until the run ends. */
  hold(el: HTMLElement | null | undefined, styles: Record<string, string>): void {
    if (!el || this.over) return;
    for (const [k, v] of Object.entries(styles)) {
      const was = el.style.getPropertyValue(k);
      el.style.setProperty(k, v);
      this.undo.push(() => {
        if (was) el.style.setProperty(k, was);
        else el.style.removeProperty(k);
      });
    }
  }
  /** Something that goes when the run ends. */
  add<T extends HTMLElement>(el: T): T {
    if (this.over) return el;
    document.body.append(el);
    this.undo.push(() => {
      el.remove();
    });
    return el;
  }
  onEnd(fn: () => void): void {
    if (this.over) fn();
    else this.undo.push(fn);
  }
  /** Ends by itself once everything has moved. */
  go(): void {
    if (this.over) return;
    window.clearTimeout(this.timer);
    this.timer = window.setTimeout(
      () => {
        this.end();
      },
      // no motion here is this long: only if a browser never says it's finished
      3500,
    );
    void Promise.allSettled(this.anims.map((a) => a.finished)).then(() => {
      this.end();
    });
  }
  end(): void {
    if (this.over) return;
    this.over = true;
    window.clearTimeout(this.timer);
    for (const a of this.anims) a.cancel();
    for (const fn of this.undo.reverse())
      try {
        fn();
      } catch {
        /* the rest is still put back */
      }
    this.anims = [];
    this.undo = [];
  }
}

let running: Run | null = null;
/** The motion that's on now, if any. */
export const current = (): Run | null => (running && !running.ended ? running : null);
export function start(kind: string): Run {
  running?.end();
  return (running = new Run(kind));
}
/** Ends what's moving, where it was going. */
export function settle(): void {
  running?.end();
  running = null;
}
/** Runs a motion; whatever goes wrong in it, the page is left as the app drew it. */
export function play(run: Run, how: () => void | Promise<void>): void {
  Promise.resolve()
    .then(how)
    .then(
      () => {
        run.go();
      },
      () => {
        run.end();
      },
    );
}
