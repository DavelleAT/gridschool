// Pull the board down to put it away. The board stays under the finger and gets smaller as it goes; let go far enough
// down, or with a flick, and it's the same as the x: it drops into its place in Play's row (puzzle.ts, close).
// It starts on the top bar, or on Paused, and nowhere else: on a board being played a finger that slides picks squares. A tap
// is a tap: nothing moves until the finger has gone 12px, mostly down. A touch the phone takes for itself is cancelled, and
// the board goes back.
import { getRoute } from '../shell/router';
import { easing, motionOn } from '../ui/motion';
import { leaveButton } from './puzzle';
import { settle } from './run';

const START = 12;
const FAR = 120;
const FLICK = 0.55; // px a ms
/** Our own way back, to stop when the finger takes the board again. */
const BACK = 'travel-back';

interface Pull {
  id: number;
  x: number;
  y: number;
  stage: HTMLElement;
  board: HTMLElement;
  /** the finger has it: from where, and which point of the board it holds */
  held: { x: number; y: number; gx: number; gy: number; rest: HTMLElement[] } | null;
  trail: { y: number; t: number }[];
}
let pull: Pull | null = null;

/** Far enough, or a flick, and not on its way back up. */
export const letsGo = (dy: number, speed: number): boolean => speed > -0.2 && (dy > FAR || (dy > 36 && speed > FLICK));

function onDown(e: PointerEvent): void {
  if (pull) {
    // a second finger: it's a pinch
    if (!e.isPrimary) cancelPull();
    return;
  }
  if (!e.isPrimary || e.button !== 0 || !motionOn() || getRoute().screen !== 'play') return;
  if (!(e.target instanceof Element) || e.target.closest('.stage-buttons')) return;
  const stage = e.target.closest<HTMLElement>('#root .stage');
  const board = stage?.querySelector<HTMLElement>(':scope > :is(.board, .stage-rest)');
  if (!stage || !board || !leaveButton()) return;
  if (!board.matches('.stage-rest') && !e.target.closest('.ui-stage-top')) return;
  pull = { id: e.pointerId, x: e.clientX, y: e.clientY, stage, board, held: null, trail: [] };
}

function take(p: Pull, e: PointerEvent): void {
  settle();
  for (const el of p.stage.children) for (const a of el.getAnimations()) if (a.id === BACK) a.cancel();
  const b = p.board.getBoundingClientRect();
  p.held = {
    x: e.clientX,
    y: e.clientY,
    gx: Math.max(0, Math.min(b.width, e.clientX - b.left)),
    gy: Math.max(0, Math.min(b.height, e.clientY - b.top)),
    rest: [...p.stage.children].filter((el): el is HTMLElement => el instanceof HTMLElement && el !== p.board),
  };
  document.documentElement.dataset.pull = '';
  p.stage.style.overflow = 'visible';
  Object.assign(p.board.style, { transformOrigin: '0 0', zIndex: '2', willChange: 'transform' });
  try {
    p.stage.setPointerCapture(p.id);
  } catch {
    /* a pointer that's gone already */
  }
}

function onMove(e: PointerEvent): void {
  const p = pull;
  if (!p || e.pointerId !== p.id) return;
  if (!p.board.isConnected) {
    drop(p);
    return;
  }
  if (!p.held) {
    const dx = e.clientX - p.x,
      dy = e.clientY - p.y;
    if (Math.hypot(dx, dy) < START) return;
    if (dy < Math.abs(dx) * 1.3) {
      pull = null;
      return;
    }
    take(p, e);
  }
  if (!p.held) return;
  e.stopPropagation();
  if (e.cancelable) e.preventDefault();
  const { x, y, gx, gy, rest } = p.held;
  const dx = e.clientX - x;
  // up past where it began, it gives a little and no more
  const dy = e.clientY > y ? e.clientY - y : (e.clientY - y) * 0.15;
  const s = 1 - 0.5 * Math.min(1, Math.max(0, dy) / (window.innerHeight * 0.62));
  p.board.style.transform = `translate(${String(dx + gx * (1 - s))}px, ${String(dy + gy * (1 - s))}px) scale(${String(s)})`;
  const gone = Math.min(1, Math.max(0, dy) / 170);
  for (const el of rest) {
    el.style.opacity = String(1 - gone);
    if (!el.matches('.ui-stage-top')) el.style.transform = `translateY(${String(gone * 40)}px)`;
  }
  p.trail.push({ y: e.clientY, t: e.timeStamp });
  if (p.trail.length > 6) p.trail.shift();
}

/** The finger has nothing any more. */
function drop(p: Pull): void {
  pull = null;
  delete document.documentElement.dataset.pull;
  try {
    p.stage.releasePointerCapture(p.id);
  } catch {
    /* it had none */
  }
}

function onUp(e: PointerEvent): void {
  const p = pull;
  if (!p || e.pointerId !== p.id) return;
  drop(p);
  if (!p.held) return;
  e.stopPropagation();
  // a finger that stopped before it let go has no speed left
  const first = p.trail[0],
    last = p.trail.at(-1);
  const speed =
    first && last && last.t > first.t && e.timeStamp - last.t < 80 ? (last.y - first.y) / (last.t - first.t) : 0;
  const x = e.type === 'pointerup' && letsGo(e.clientY - p.held.y, speed) ? leaveButton() : null;
  // the board stays where the finger let go: the motion back to Play starts from there
  if (x) x.click();
  else back(p);
  noTap();
}
/** The finger came up over something: that's no tap. */
function noTap(): void {
  const stop = (c: MouseEvent) => {
    c.stopPropagation();
    c.preventDefault();
  };
  window.addEventListener('click', stop, true);
  window.setTimeout(() => {
    window.removeEventListener('click', stop, true);
  }, 0);
}

/** Let go early: the board springs back under its bar. Everything takes taps again at once. */
function back(p: Pull): void {
  const restore = () => {
    if (pull?.board === p.board && pull.held) return;
    for (const k of ['z-index', 'will-change', 'transform-origin']) p.board.style.removeProperty(k);
    p.stage.style.overflow = '';
  };
  for (const el of [p.board, ...(p.held?.rest ?? [])]) {
    const from: Keyframe = { transform: el.style.transform || 'none', opacity: el.style.opacity || '1' };
    el.style.transform = '';
    el.style.opacity = '';
    try {
      const a = el.animate([from, { transform: 'none', opacity: 1 }], {
        duration: el === p.board ? 420 : 200,
        easing: easing(el === p.board ? '--spring' : 'ease-out'),
      });
      a.id = BACK;
      if (el === p.board) a.finished.then(restore, restore);
    } catch {
      // no such curve here: it's simply back
      if (el === p.board) restore();
    }
  }
}

/** The window turned, another tab took over, a second finger came: the board goes back. */
export function cancelPull(): void {
  const p = pull;
  if (!p) return;
  drop(p);
  if (p.held) back(p);
}

export function installPull(): void {
  window.addEventListener('pointerdown', onDown, true);
  window.addEventListener('pointermove', onMove, { capture: true, passive: false });
  window.addEventListener('pointerup', onUp, true);
  window.addEventListener('pointercancel', onUp, true);
}
