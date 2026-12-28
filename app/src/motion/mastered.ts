// Mastered: the skill wakes up. The solved board's squares turn over, the skill builds itself from its own pieces, opens its
// eyes and jumps, then looks down as its small self finds its place in the row. It goes with the sound Mastered has: chords
// at 0, 0.34 and 0.78 seconds, a bell at 1.02. The page itself, with its Next button, is in place from the first frame.
import { fadeAway, fadeIn } from './parts';
import { layer, lift, own, real, reals, type Picture } from './picture';
import { boxOf, over, type Box, type Run } from './run';

/** The last chord: its eyes open. */
const CHORD = 780;
const BELL = 1020;
/** Its small self is in the row. */
const LANDS = BELL + 60;

let last = 40;
/** The solve that masters a skill, at this square. */
export function mastering(cell: number): void {
  if (cell >= 0) last = cell;
}

/** Mastered's first time on the page. */
export const wakes = (): boolean => !!real('.mastered.is-first');

/** `board`: the solved one it was mastered on, where there is one. */
export function wakeUp(run: Run, was: Picture, board: { at: Box; copy: HTMLElement } | null): void {
  const poster = real('.mastered-pic');
  const pic = poster?.querySelector<SVGSVGElement>('.skill-pic');
  if (!poster || !pic) {
    fadeAway(run, was.box);
    return;
  }
  // it's drawn in the motion's own way
  for (const el of pic.querySelectorAll<SVGElement>('.skill-pic-draw')) el.style.animation = 'none';
  if (board) turnsOver(run, was, poster, board);
  else fadeAway(run, was.box);
  builds(run, pic);
  const row = real('.mastered-level');
  const seen = !!row && boxOf(row).h > 0;
  opensEyes(run, pic, seen);
  if (seen) joinRow(run, row, boxOf(pic));
}

/** The board goes to the picture's place, and its squares turn over on the way, from the last number out. */
function turnsOver(run: Run, was: Picture, poster: HTMLElement, { at, copy }: { at: Box; copy: HTMLElement }): void {
  // the buttons are Mastered's own from the start
  for (const el of was.all('.stage-side, .teach-foot')) fadeAway(run, el, 110);
  for (const el of was.all('.ui-stage-top, .teach-field')) fadeAway(run, el, 110);
  for (const el of was.all('.stage .board')) el.style.visibility = 'hidden';
  const to = boxOf(poster);
  run.hold(poster, { position: 'relative', 'z-index': '2', 'transform-origin': '0 0' });
  run.move(poster, [{ transform: over(to, at) }, { transform: 'none' }], { ms: 460 }, true);
  layer(run, 'over').append(copy);
  const side = Math.min(to.w, to.h);
  const end: Box = { x: to.x + (to.w - side) / 2, y: to.y, w: side, h: side };
  run.move(copy, [{ transform: over(own(copy), at) }, { transform: over(own(copy), end) }], { ms: 460 });
  // each square turns by itself: nothing of the board stands behind them
  copy.classList.add('is-loose');
  copy.querySelectorAll('.board-cell').forEach((el, i) => {
    const far = Math.hypot((i % 9) - (last % 9), Math.floor(i / 9) - Math.floor(last / 9));
    run.move(el, [{ transform: 'none' }, { transform: 'scaleX(0)' }], { ms: 190, delay: far * 26, ease: 'ease-in' });
  });
  run.move(
    real('.mastered .teach-field'),
    [{ transform: 'translateY(-100%)' }, { transform: 'none' }],
    { ms: 460 },
    true,
  );
}

/** The skill's own pieces: what it runs along first, then its squares, one by one. */
function builds(run: Run, pic: SVGSVGElement): void {
  const pieces = [...pic.querySelectorAll<SVGGeometryElement>('rect, circle, path')].filter(
    (el) => !el.closest('.skill-eyes'),
  );
  const lines = pieces.filter((el) => el.matches('.skill-pic-draw')),
    rest = pieces.filter((el) => !lines.includes(el));
  lines.forEach((el, i) => {
    const from = (k: string) => el.style.getPropertyValue(k) || '0';
    run.move(
      el,
      [{ transform: `scale(${from('--sx')}, ${from('--sy')})` }, { transform: 'none' }],
      { ms: 340, delay: 300 + (i * 120) / lines.length },
      true,
    );
  });
  const begin = lines.length ? 420 : 320;
  rest.forEach((el, i) => {
    const delay = begin + (i * 200) / rest.length;
    run.move(el, [{ transform: 'scale(0)' }, { transform: 'none' }], { ms: 380, delay, ease: '--spring' }, true);
  });
}

/** On the last chord it opens its eyes and jumps. `looks`: then it watches its small self find its place, and looks at you. */
function opensEyes(run: Run, pic: SVGSVGElement, looks: boolean): void {
  pic.querySelectorAll('.skill-eyes-pair').forEach((el, i) => {
    // two that are one eye each are a face: they open together
    const after = el.childElementCount > 2 ? i * 70 : 0;
    run.move(
      el,
      [{ transform: 'scale(1, 0)' }, { transform: 'none' }],
      { ms: 300, delay: CHORD - 40 + after, ease: '--spring' },
      true,
    );
  });
  run.move(
    pic,
    [
      { transform: 'none' },
      { transform: 'translateY(3%) scale(1.05, 0.93)', offset: 0.18 },
      { transform: 'translateY(-9%) scale(0.97, 1.04)', offset: 0.5 },
      { transform: 'translateY(1%) scale(1.03, 0.97)', offset: 0.82 },
      { transform: 'none' },
    ],
    { ms: 480, delay: CHORD - 60, ease: 'linear' },
    true,
  );
  if (!looks) return;
  for (const el of pic.querySelectorAll<SVGElement>('.skill-eyes-pupil')) {
    const down = `translate(0, ${el.dataset.down ?? '0'}px)`;
    run.move(
      el,
      [
        { transform: 'none' },
        { transform: down, offset: 0.2 },
        { transform: down, offset: 0.8 },
        { transform: 'none' },
      ],
      { ms: 900, delay: BELL - 20, ease: 'ease-in-out' },
      true,
    );
  }
}

/** A small one leaves the picture and lands in its level's row on the bell: the others stand together and make room. The
 *  last skill of a level closes its row: one green band, and they all jump at once. */
function joinRow(run: Run, row: HTMLElement, big: Box): void {
  const tiles = reals('.mastered-level > li');
  const at = tiles.findIndex((el) => el.matches('.is-self'));
  const self = tiles[at];
  const icon = self?.querySelector('.skill-pic');
  if (!self || !icon) return;
  const now = (el: Element) => {
    const { backgroundColor, color } = getComputedStyle(el);
    return { backgroundColor, color };
  };
  // every box and color first, then the moves
  const small = boxOf(icon),
    half = (boxOf(self).w + 3) / 2,
    band = now(row);
  const next = tiles.find((el) => el.matches('.is-next'));
  const pink = next && now(next);

  const flyer = lift(icon, layer(run, 'over'));
  const tile = document.createElement('div');
  tile.className = 'travel-tile';
  flyer.prepend(tile);
  // on the picture it has the picture's own green behind it; a square of its own there would cut a corner out of it
  run.move(tile, [{ opacity: 0 }, { opacity: 0, offset: 0.8 }, { opacity: 1 }], {
    ms: 260,
    delay: LANDS - 260,
    ease: 'linear',
  });
  const leaves: Box = { x: big.x + big.w * 0.3, y: big.y + big.h * 0.5, w: big.w * 0.4, h: big.h * 0.4 };
  run.move(flyer, [{ transform: over(own(flyer), leaves) }, { transform: over(own(flyer), small) }], {
    ms: 260,
    delay: LANDS - 260,
    ease: 'cubic-bezier(0.5, 0, 0.6, 1)',
  });
  // there from when it leaves the picture until its place in the row is itself
  run.move(flyer, [{ opacity: 0 }, { opacity: 1, offset: 0.2 }, { opacity: 1, offset: 0.99 }, { opacity: 0 }], {
    ms: 263,
    delay: LANDS - 260,
    ease: 'linear',
  });
  fadeIn(run, self, 1, LANDS);
  run.hold(self, { 'z-index': '1' });
  tiles.forEach((el, i) => {
    if (i === at) return;
    const x = `translateX(${String(i < at ? half : -half)}px)`;
    run.move(el, [{ transform: x }, { transform: 'none' }], { ms: 380, delay: LANDS - 240, ease: '--spring' }, true);
  });
  run.move(
    self,
    [{ transform: 'scale(1.35)' }, { transform: 'scale(0.94)', offset: 0.45 }, { transform: 'none' }],
    { ms: 320, delay: LANDS, ease: 'ease-out', waits: true },
    true,
  );
  if (row.matches('.is-full')) {
    const all = LANDS + 360;
    run.move(row, [{ backgroundColor: 'transparent' }, band], { ms: 160, delay: all + 200 }, true);
    // the pictures jump in their band, not the band
    for (const el of tiles)
      run.move(
        el.firstElementChild,
        [{ transform: 'none' }, { transform: 'translateY(-14px)', offset: 0.4 }, { transform: 'none' }],
        { ms: 340, delay: all, ease: 'ease-out' },
        true,
      );
  }
  // pink moves on to the next one last
  if (!next || !pink) return;
  const tone = `--d${String(Number(row.dataset.level ?? 0) + 1)}`;
  const root = getComputedStyle(document.documentElement);
  const before = { backgroundColor: root.getPropertyValue(tone), color: root.getPropertyValue(`${tone}i`) };
  run.move(next, [before, pink], { ms: 160, delay: LANDS + 260 }, true);
}
