// A trip: from one screen to the next. Everything it needs from the old screen is taken while that's still on the page
// (leave); the new one then mounts as it always did, live from its first frame, and the motion plays over it (arrive). A trip
// that starts while another is running takes over from where things are drawn at that moment.
import { getSaveStore } from '../save';
import { movedBy, type Route } from '../shell/router';
import { motionOn } from '../ui/motion';
import { solving, today } from './finish';
import { mastering, wakes, wakeUp } from './mastered';
import { BOARD, colorOf, fadeAway, noEntrance, ready } from './parts';
import { layer, lift, pictureOfScreen, real, reals, type Picture } from './picture';
import { isTab, kindOf, type Kind } from './place';
import { close, dealNow, numbersOn, open, type Deal } from './puzzle';
import { boxOf, current, inView, play, settle, start, type Box, type Run } from './run';
import { learn, openSoFar, path, posterNow, rememberTiles, sheetNow, type Poster, type Sheet } from './skill';
import { shiftsOf, tabs } from './tabs';

export interface Trip {
  kind: Kind;
  from: Route;
  to: Route;
  /** motion is off: one short fade */
  still: boolean;
  pic: Picture;
  /** the board (or Paused's covered one) as it's drawn now, where it stands when nothing moves it, and a copy */
  board: { at: Box; home: Box; numbers: string; copy: HTMLElement } | null;
  /** Play's small boards */
  minis: { place: string; at: Box; copy: HTMLElement }[];
  deal: Deal | null;
  /** the level being played; read late, once the change that opens a puzzle is in */
  level: () => number;
  sheet: Sheet | null;
  /** a tile that opened its lesson at once (a slipping skill's) */
  tile: { at: Box; color: string } | null;
  poster: Poster | null;
  /** how far open the lesson was as the trip turned back */
  soFar: Box | null;
  /** tabs turned back midway */
  shifts: Map<string, number> | null;
}
export type Play = (run: Run, trip: Trip, at: HTMLElement) => void | Promise<void>;

// ---------------------------------------------------------------- what was tapped

/** `deal`: Play deals the next puzzle's rows as soon as this one is started, before the screen changes. */
let tapped: { el: HTMLElement | null; deal: Deal | null; when: number } | null = null;
export function onTap(e: Event): void {
  const el = e.target instanceof Element ? e.target.closest<HTMLElement>('[data-tile]') : null;
  tapped = { el, deal: dealNow(), when: performance.now() };
}
const justTapped = () => (tapped && performance.now() - tapped.when < 1500 ? tapped : null);
function tappedTile(): Trip['tile'] {
  const el = justTapped()?.el;
  const at = el?.isConnected ? boxOf(el) : null;
  return el && at && inView(at) ? { at, color: colorOf(el) } : null;
}

// ---------------------------------------------------------------- leaving

const level = () => getSaveStore().get().play.level;
/** A question's board too: Full notes is mastered on one. */
const ANY_BOARD = `${BOARD}, .stage > .stage-board > .board`;

function boardNow(off: HTMLElement): Trip['board'] {
  const el = real(ANY_BOARD);
  const stage = el?.closest('.stage');
  if (!el || !stage) return null;
  const s = boxOf(stage);
  return {
    at: boxOf(el),
    home: { x: s.x + el.offsetLeft, y: s.y + el.offsetTop, w: el.offsetWidth, h: el.offsetHeight },
    numbers: numbersOn(el.querySelectorAll('.board-cell'), '.board-digit'),
    copy: lift(el, off),
  };
}

/** The old screen is still on the page. */
export function leave(from: Route, to: Route): Trip | null {
  const still = !motionOn();
  const mover = movedBy();
  const kind =
    mover === 'app' ? kindOf(from, to, { wide: window.innerWidth >= 700, solved: !!real('.stage.is-solved') }) : null;
  if (from.screen === 'learn' && isTab(from)) rememberTiles();
  // the sheet's own way in is over: its lesson is what opens now
  if (current()?.kind === 'sheet') settle();
  if (!kind) {
    settle();
    return null;
  }
  const midway = current();
  const plain = still || kind === 'fade';
  // copies wait outside the page until the motion puts them in a layer
  const off = document.createElement('div');
  const trip: Trip = {
    kind,
    from,
    to,
    still,
    pic: pictureOfScreen(midway, !(plain && isTab(from) && isTab(to))),
    board: plain ? null : boardNow(off),
    minis:
      !plain && kind === 'open'
        ? reals('.play-mini').map((el) => ({
            place: el.closest<HTMLElement>('[data-place]')?.dataset.place ?? '',
            at: boxOf(el),
            copy: lift(el, off),
          }))
        : [],
    deal: !plain && kind === 'open' ? (justTapped()?.deal ?? null) : null,
    level,
    sheet: !plain && kind === 'learn' ? sheetNow(off) : null,
    tile: !plain && kind === 'learn' ? tappedTile() : null,
    poster: !plain && kind === 'path' ? posterNow(off) : null,
    soFar: openSoFar(midway),
    shifts: kind === 'tabs' ? shiftsOf(midway, to.screen) : null,
  };
  tapped = null;
  settle();
  return trip;
}

// ---------------------------------------------------------------- arriving

const fade: Play = (run, { pic }) => {
  fadeAway(run, pic.box);
};
const PLAY: Record<Kind, Play> = {
  fade,
  tabs,
  open,
  close,
  learn,
  path,
  today,
  mastered: (run, { pic, board }) => {
    if (wakes()) wakeUp(run, pic, board);
    else fadeAway(run, pic.box);
  },
};
/** The page shows over the old one: the board of a puzzle, and Play around it. */
const UNDER: ReadonlySet<Kind> = new Set(['tabs', 'open', 'close', 'mastered']);

export function arrive(trip: Trip): void {
  const { kind, pic, still } = trip;
  const run = start(kind);
  const under = !still && UNDER.has(kind);
  const at = layer(run, under ? 'under' : isTab(trip.from) && isTab(trip.to) ? 'page' : 'over');
  // over the new screen, it hides it
  if (!under) pic.box.classList.add('is-whole');
  // Mastered turns its own copy of the board over: a second one, never seen, would only be laid out
  if (under && kind === 'mastered' && trip.board && wakes())
    for (const el of pic.all('.stage .board')) el.replaceChildren();
  at.append(pic.box);
  // once the new screen has settled itself (its place on the page, its focus), and before it's painted
  play(run, async () => {
    if (still) {
      fadeAway(run, pic.box);
      return;
    }
    if (kind === 'learn' || kind === 'fade' || kind === 'mastered') {
      const waits = trip.to.screen === 'learn' && !isTab(trip.to);
      if (waits) await ready(run, kind === 'mastered' ? '.mastered' : '.stage');
      // the first time it's seen, however it was opened
      if (kind !== 'mastered' && wakes()) {
        wakeUp(run, pic, null);
        return;
      }
    }
    await PLAY[kind](run, trip, at);
  });
}

/** The browser's own step back or forward (a phone's edge swipe draws its own slide): the page is simply there. */
export function arriveStill(): void {
  if (movedBy() !== 'browser') return;
  const run = start('still');
  noEntrance(run);
  window.setTimeout(() => {
    run.end();
  }, 700);
}

export function solve(last: number, masters: boolean): void {
  if (masters) mastering(last);
  else solving(last, motionOn());
}
