// A puzzle opens from its small board on Play, and goes back to it. The rest of the page is pushed aside by the board. A
// new one unrolls from the three rows you were looking at. When its place isn't there (opened from Today or a link, out of
// view, quit), it takes a plain way in or out, and never flies to a wrong one.
import { BOARD, barTop, bringBar, fadeAway, fadeIn, LEAVE, noEntrance, ready, TRAVEL } from './parts';
import { layer, own, real, reals, type Picture } from './picture';
import { placeOf } from './place';
import { boxOf, inView, over, type Box, type Run } from './run';
import type { Play } from './trip';

const PIECES =
  '.state-note, .screen-header, .play-other-tab, .play-resume-side, .play-mini, .play-quit, .play-new, .play-level-num, ' +
  '.play-level-side, .play-deal, .play-foot';
/** Play's column is drawn by the dark behind its rows: with the rows on the move there's no dark. */
const NO_COLUMN = { background: 'none', 'border-color': 'transparent', overflow: 'visible' };
const CHOSEN = '.play-level[aria-checked="true"] .play-deal';

export const numbersOn = (cells: Iterable<Element>, inside = ''): string =>
  [...cells].map((c) => (inside ? c.querySelector(inside)?.firstChild?.textContent : c.textContent) || '0').join('');

/** Small boards on Play by their place; the page's own or a picture's. */
export const miniAt = (list: HTMLElement[], place: string): HTMLElement | undefined =>
  list.find((el) => el.closest<HTMLElement>('[data-place]')?.dataset.place === place);

/** The top of the next puzzle on Play's chosen row. */
export interface Deal {
  at: Box;
  numbers: string;
}
export function dealNow(): Deal | null {
  const el = real(CHOSEN);
  return el && { at: boxOf(el), numbers: numbersOn(el.children) };
}
/** The three rows are the top of this board: whole, or from the fourth column on. */
export function unrolls(deal: string, board: string): boolean {
  const cols = deal.length / 3;
  return (
    /[1-9]/.test(deal) &&
    [0, 1, 2].every((r) => deal.slice(r * cols, (r + 1) * cols) === board.slice(r * 9 + 9 - cols, r * 9 + 9))
  );
}

/** `hub` is where the board is small, `big` where it's whole: what's over it goes up with its top edge, what's under it
 *  down with its bottom edge, and what's beside it to the side. */
export function pushedBy(b: Box, hub: Box, big: Box): string {
  let x = 0,
    y = 0;
  if (b.y + b.h <= hub.y + 4) y = Math.min(big.y - hub.y, 0) - 24;
  else if (b.y >= hub.y + hub.h - 4) y = Math.max(big.y + big.h - (hub.y + hub.h), 0) + 24;
  else if (b.x >= hub.x + hub.w - 4) x = Math.max(big.x + big.w - (hub.x + hub.w), 0) + 24;
  else x = Math.min(big.x - hub.x, 0) - 24;
  return `translate(${String(x)}px, ${String(y)}px)`;
}
function part(run: Run, list: HTMLElement[], hub: Box, big: Box, but: HTMLElement | undefined, back: boolean): void {
  const moves = list.flatMap((el) => {
    const b = boxOf(el);
    return el === but || !b.h || b.y > window.innerHeight || b.y + b.h < 0
      ? []
      : [{ el, away: { transform: pushedBy(b, hub, big) } }];
  });
  for (const { el, away } of moves) {
    if (back) {
      run.move(el, [away, { transform: 'none' }], { ms: TRAVEL }, true);
      fadeIn(run, el, 220, 70);
    } else {
      run.move(el, [{ transform: el.style.transform || 'none' }, away], { ms: TRAVEL });
      fadeAway(run, el, 170);
    }
  }
}
const barLeaves = (run: Run, pic: Picture) => {
  run.move(pic.all('.tabbar')[0], [{ translate: '0 0' }, { translate: '0 130%' }], { ms: 300 });
};

export const open: Play = async (run, trip, at) => {
  const board = await ready(run, BOARD);
  if (!board || real('.stage.is-solved')) {
    fadeAway(run, at);
    return;
  }
  const { pic, to, level } = trip;
  const big = boxOf(board);
  const mini = trip.minis.find((m) => m.place === placeOf(to, level()) && inView(m.at));
  const numbers = numbersOn(board.querySelectorAll('.board-cell'), '.board-digit');
  const deal = !mini && trip.deal && inView(trip.deal.at) && unrolls(trip.deal.numbers, numbers) ? trip.deal : null;
  // one typed in, or a friend's: it's on the screen it's started from
  const same = trip.board?.numbers === numbers && inView(trip.board.at) ? trip.board.at : null;

  run.hold(board, { position: 'relative', 'z-index': '2', 'transform-origin': '0 0' });
  run.hold(real('.stage'), { overflow: 'visible' });
  if (mini) {
    run.move(board, [{ transform: over(big, mini.at) }, { transform: 'none' }], { ms: TRAVEL }, true);
    // its small self goes with it, and is gone by the time it's large
    layer(run, 'over').append(mini.copy);
    const from = own(mini.copy);
    run.move(mini.copy, [{ transform: over(from, mini.at) }, { transform: over(from, big) }], { ms: TRAVEL });
    fadeAway(run, mini.copy, 200);
    leavesPlay(run, pic, mini.at, big, miniAt(pic.all('.play-mini'), mini.place));
  } else if (deal) {
    // the rows you were looking at are the puzzle's own: the rest of it unrolls from them
    const cols = deal.numbers.length / 3;
    const w = (deal.at.w / cols) * 9;
    const whole: Box = { x: deal.at.x + deal.at.w - w, y: deal.at.y, w, h: deal.at.h * 3 };
    const rows = `inset(0 0 66.6% ${String(100 - (cols / 9) * 100)}%)`;
    run.move(board, [{ transform: over(big, whole) }, { transform: 'none' }], { ms: TRAVEL }, true);
    run.move(board, [{ clipPath: rows }, { clipPath: 'inset(0 0 0 0)' }], { ms: TRAVEL }, true);
    leavesPlay(run, pic, deal.at, big, pic.all(CHOSEN)[0]);
  } else if (same) {
    run.move(board, [{ transform: over(big, same) }, { transform: 'none' }], { ms: TRAVEL }, true);
    for (const el of pic.all(BOARD)) el.style.visibility = 'hidden';
    fadeAway(run, at);
  } else {
    // no place of its own to come from: it steps forward
    run.hold(board, { 'transform-origin': '50% 40%' });
    run.move(board, [{ transform: 'translateY(14px) scale(.94)' }, { transform: 'none' }], { ms: 360 }, true);
    fadeIn(run, board, 160);
    fadeAway(run, at);
    barLeaves(run, pic);
  }
  fadeIn(run, real('.stage > .ui-stage-top'), 200, (mini ?? deal) ? 140 : 60);
  const under = real('.stage > :is(.stage-side, .stage-under)');
  run.move(under, [{ transform: 'translateY(56px)' }, { transform: 'none' }], { ms: 400, delay: 60 }, true);
  fadeIn(run, under, 180, 100);
};
function leavesPlay(run: Run, pic: Picture, seen: Box, big: Box, itself: HTMLElement | undefined): void {
  if (itself) itself.style.visibility = 'hidden';
  for (const el of pic.all('.play-column, .play-level'))
    for (const [k, v] of Object.entries(NO_COLUMN)) el.style.setProperty(k, v);
  part(run, pic.all(PIECES), seen, big, itself, false);
  barLeaves(run, pic);
}

export const close: Play = async (run, { board, pic, from, level }) => {
  if (!(await ready(run, '.play'))) return;
  noEntrance(run);
  if (!board) {
    // it was quit on Paused: its board has gone already
    bringBar(run);
    fadeIn(run, real('.play'), 220);
    return;
  }
  layer(run, 'over').append(board.copy);
  const size = own(board.copy);
  for (const el of pic.all(BOARD)) el.style.visibility = 'hidden';
  for (const el of pic.all('.stage > :not(.board, .stage-rest)')) {
    fadeAway(run, el, 100);
    if (!el.matches('.ui-stage-top'))
      run.move(el, [{ transform: el.style.transform || 'none' }, { transform: 'translateY(60px)' }], { ms: 200 });
  }
  const end = barTop();
  bringBar(run);
  const mini = miniAt(reals('.play-mini'), placeOf(from, level()) ?? '');
  const hub = mini && boxOf(mini);
  if (!mini || !hub || !inView(hub, end)) {
    // it was quit, or its place is out of sight: it drops away
    const { x, y, w, h } = board.at;
    const less: Box = { x: x + w * 0.07, y: y + h * 0.07 + 50, w: w * 0.86, h: h * 0.86 };
    run.move(board.copy, [{ transform: over(size, board.at) }, { transform: over(size, less) }], { ms: 240 });
    fadeAway(run, board.copy, 200);
    fadeIn(run, real('.play'), 220);
    return;
  }
  run.move(board.copy, [{ transform: over(size, board.at) }, { transform: over(size, hub) }], { ms: TRAVEL });
  fadeAway(run, board.copy, 130, TRAVEL - 170);
  // there's one board: its small self isn't there before it lands
  fadeIn(run, mini, 1, TRAVEL - 175);
  run.hold(real('.play-column'), NO_COLUMN);
  for (const el of reals('.play-level')) run.hold(el, { background: 'none', overflow: 'visible' });
  part(run, reals(PIECES), hub, board.home, mini, true);
};

/** Put away, the x and a pull are the same thing. */
export const leaveButton = (): HTMLElement | null => real(`.stage ${LEAVE}`);
