// Finishing is one motion: the board never leaves, and the green that rolls out of the last square carries everything else
// away. The ending is there from the first moment, as it always was (its sound, its words, its focus); only a picture of
// the keys goes over it, and its own parts come out as the green reaches them.
import { fadeAway, fadeIn, ready, TRAVEL } from './parts';
import { layer, pictureOfScreen, real, reals } from './picture';
import { boxOf, current, over, play, start, type Box, type Run } from './run';
import type { Play } from './trip';

/** How long after the solve the green's edge is `far` px from the last square: .stage-flood's own curve and length
 *  (Stage.css), a circle of 150% growing by cubic-bezier(0.5, 0, 0.2, 1) in 0.9s. */
export function waveAt(far: number, w = window.innerWidth, h = window.innerHeight): number {
  const want = Math.min(1, far / (1.5 * (Math.hypot(w, h) / Math.SQRT2)));
  for (let k = 0; k <= 40; k++) {
    const t = k / 40;
    if (3 * (1 - t) * t * t + t ** 3 >= want)
      return 900 * (3 * (1 - t) ** 2 * t * 0.5 + 3 * (1 - t) * t * t * 0.2 + t ** 3);
  }
  return 900;
}

/** The parts of the endings (Play's, a lesson's puzzle, a dare's) that come out from the green. */
const COMES =
  '.play-won-time > p, .play-won-say > :not(.play-won-time), .play-won-go, .stage-under-words, .stage-practice, ' +
  '.stage-buttons, .end-title, .end-tile:not(.is-last), .end-foot';
const X = '.stage .ui-stage-top > .icon-btn:first-child';
const PRESSED = '.play-won-row, .play-won-go, .stage-practice, .stage-buttons, .end-foot';
/** Nothing you can't see yet takes a tap: for this long, or until the run ends. */
function notYet(run: Run, el: HTMLElement, ms?: number): void {
  el.style.pointerEvents = 'none';
  const back = () => {
    el.style.pointerEvents = '';
  };
  const on = ms === undefined ? 0 : window.setTimeout(back, ms);
  run.onEnd(() => {
    window.clearTimeout(on);
    back();
  });
}

/** Called with the board one number short, just before the win is drawn. `last`: the square that finishes it. */
export function solving(last: number, full: boolean): void {
  const board = real('.stage > .board');
  if (!board || last < 0) return;
  const at = boxOf(board);
  const pic = pictureOfScreen(current());
  const keys = reals('.stage-side :is(.number-pad-key, .ui-tools-btn)').map((el) => ({ el: pic.of(el), b: boxOf(el) }));
  const run = start('solving');
  const from = { x: at.x + (((last % 9) + 0.5) / 9) * at.w, y: at.y + ((Math.floor(last / 9) + 0.5) / 9) * at.h };
  const reach = (b: Box) => waveAt(Math.hypot(b.x + b.w / 2 - from.x, b.y + b.h / 2 - from.y));
  play(run, async () => {
    if (!(await ready(run, '.stage.is-solved', 1000))) return;
    layer(run, 'over').append(pic.box);
    for (const el of pic.all('.board')) el.style.visibility = 'hidden';
    if (!full) {
      for (const el of reals(PRESSED)) notYet(run, el);
      fadeAway(run, pic.box);
      return;
    }
    for (const { el, b } of keys)
      run.move(el, [{ transform: 'none' }, { transform: 'scale(0)' }], {
        ms: 200,
        delay: Math.max(0, reach(b) - 90),
        ease: 'ease-in',
      });
    // the x is the same x on both: only the rest of its bar goes
    if (real(X)) for (const el of pic.all(X)) el.style.visibility = 'hidden';
    for (const el of pic.all('.ui-stage-top, .stage-voice, .stage-words')) fadeAway(run, el, 180);

    const now = real('.stage > .board');
    const b = now && boxOf(now);
    // on a short phone the ending's board is smaller: it shrinks there, it isn't swapped
    if (b && (Math.abs(b.w - at.w) > 1 || Math.abs(b.y - at.y) > 1)) {
      run.hold(now, { 'transform-origin': '0 0' });
      run.move(now, [{ transform: over(b, at) }, { transform: 'none' }], { ms: TRAVEL }, true);
    }
    // the time comes out from under the board as the green passes it
    const time = real('.play-won-time .stage-time');
    if (time)
      run.move(
        time,
        [{ transform: 'translateY(-125%)' }, { transform: 'none' }],
        { ms: 480, delay: reach(boxOf(time)) },
        true,
      );
    for (const el of reals(COMES)) {
      if (el.matches('.play-won-go .stage-buttons')) continue;
      const delay = reach(boxOf(el)) + 60;
      run.move(el, [{ transform: 'translateY(18px)' }, { transform: 'none' }], { ms: 400, delay }, true);
      fadeIn(run, el, 200, delay);
    }
    for (const el of reals(PRESSED)) notYet(run, el, reach(boxOf(el)) + 60);
  });
}

/** From a win to Today: the green draws up into Today's own. */
export const today: Play = async (run, { pic }) => {
  const head = await ready(run, '.today-top');
  if (!head) return;
  const { y, h } = boxOf(head);
  for (const el of pic.all('.stage > :not(.stage-flood)')) fadeAway(run, el, 180);
  const below = `${String(Math.max(0, window.innerHeight - y - h))}px`;
  run.move(pic.box, [{ clipPath: 'inset(0 0 0 0)' }, { clipPath: `inset(0 0 ${below} 0)` }], { ms: TRAVEL });
  fadeAway(run, pic.box, 220, 170);
};
