// A skill opens from its tile on Learn: the tile grows into the sheet's picture, and the lesson opens out of that. Closed, it
// goes back to its tile. Mastered, its green square flies home, the tile turns green under it, and then pink moves on.
import { motionOn } from '../ui/motion';
import { barTop, bringBar, colorOf, fadeAway, noEntrance, ready, TRAVEL } from './parts';
import { block, layer, lift, own, picture, real, reals, type Picture } from './picture';
import { tileOf } from './place';
import { boxOf, inView, over, start, windowBox, type Box, type Run } from './run';
import type { Play } from './trip';

const OPENS = 420;
const SCRIM = 'body > .ui-dialog-scrim';

const tileAt = (key: string): HTMLElement | undefined => reals('[data-tile]').find((el) => el.dataset.tile === key);

/** What each tile looked like when Learn was last left, so one that's mastered since can turn green. */
const colors = new Map<string, string>();
export function rememberTiles(): void {
  for (const el of reals('[data-tile]'))
    colors.set(
      el.dataset.tile ?? '',
      el.matches('.is-now') ? 'var(--open)' : el.style.getPropertyValue('--bg') || 'var(--seen)',
    );
}

// ---------------------------------------------------------------- the tile and its sheet

export interface Sheet {
  pic: Picture;
  art: Box;
  color: string;
  icon: HTMLElement;
  iconAt: Box;
}
/** Learn's sheet, open as the lesson is. */
export function sheetNow(off: HTMLElement): Sheet | null {
  const scrim = document.querySelector<HTMLElement>(SCRIM);
  const art = scrim?.querySelector('.learn-art'),
    icon = art?.querySelector('.skill-pic');
  if (!scrim || !art || !icon) return null;
  // it may still be on its way up: the picture shows it there
  for (const el of [scrim, ...scrim.children])
    for (const a of el.getAnimations()) if (a instanceof CSSAnimation) a.finish();
  return {
    pic: picture([scrim]),
    art: boxOf(art),
    color: colorOf(art),
    icon: lift(icon, off),
    iconAt: boxOf(icon),
  };
}
const round = (el: HTMLElement, art: Element) => {
  el.style.borderRadius = getComputedStyle(art.parentElement ?? art).borderRadius;
};

export function tileToSheet(key: string): void {
  // with less motion the sheet has its own short fade
  if (!motionOn()) return;
  const sheet = document.querySelector<HTMLElement>(`${SCRIM} > .ui-dialog`);
  const art = sheet?.querySelector<HTMLElement>('.learn-art');
  const icon = art?.querySelector('.skill-pic');
  const tile = tileAt(key);
  const small = tile?.querySelector('.skill-pic');
  if (!sheet || !art || !icon || !tile || !small || !inView(boxOf(tile))) return;
  const run = start('sheet');
  // where the sheet will be: it's still on its way up
  sheet.style.animation = 'none';
  const to = boxOf(art),
    iconTo = boxOf(icon);
  sheet.style.animation = '';
  const at = layer(run, 'top');
  const flyer = block(at, to, colorOf(art));
  round(flyer, art);
  run.move(flyer, [{ transform: over(to, boxOf(tile)) }, { transform: 'none' }], { ms: 420 });
  const copy = lift(icon, at);
  run.move(copy, [{ transform: over(own(copy), boxOf(small)) }, { transform: over(own(copy), iconTo) }], { ms: 420 });
  run.hold(art, { visibility: 'hidden' });
  run.go();
}

/** Called just before the sheet goes: a picture of it leaves in its place. */
export function sheetToTile(key: string): void {
  if (!motionOn()) return;
  const now = sheetNow(document.createElement('div'));
  const scrim = document.querySelector<HTMLElement>(SCRIM);
  const art = scrim?.querySelector('.learn-art');
  if (!now || !scrim || !art) return;
  const { pic, art: from, iconAt, icon } = now;
  const run = start('sheet');
  const at = layer(run, 'top');
  at.append(pic.box);
  run.move(pic.of(scrim), [{ backgroundColor: colorOf(scrim) }, { backgroundColor: 'transparent' }], {
    ms: 240,
    ease: 'ease-out',
  });
  run.move(pic.all('.ui-dialog')[0], [{ transform: 'none' }, { transform: 'translateY(100%)' }], { ms: 300 });
  const tile = tileAt(key);
  const small = tile?.querySelector('.skill-pic');
  if (tile && small && inView(boxOf(tile))) {
    for (const el of pic.all('.learn-art')) el.style.visibility = 'hidden';
    const flyer = block(at, from, now.color);
    round(flyer, art);
    run.move(flyer, [{ transform: 'none' }, { transform: over(from, boxOf(tile)) }], { ms: 340 });
    at.append(icon);
    run.move(icon, [{ transform: over(own(icon), iconAt) }, { transform: over(own(icon), boxOf(small)) }], { ms: 340 });
  }
  run.go();
}

// ---------------------------------------------------------------- into the lesson

/** Everything but a hole, so what's in the hole is the page itself, live. */
function hole(b: Box): string {
  const { w, h } = windowBox();
  const p = (x: number, y: number) => `${String(x)}px ${String(y)}px`;
  const r = b.x + b.w,
    d = b.y + b.h;
  return `polygon(evenodd, ${[p(0, 0), p(w, 0), p(w, h), p(0, h), p(0, 0), p(b.x, b.y), p(b.x, d), p(r, d), p(r, b.y), p(b.x, b.y)].join(', ')})`;
}
const larger = (b: Box, s: number): Box => ({
  x: b.x + (b.w * (1 - s)) / 2,
  y: b.y + (b.h * (1 - s)) / 2,
  w: b.w * s,
  h: b.h * s,
});

/** How far open the lesson is, for turning back midway. */
const EDGE = 'travel-edge';
export function openSoFar(midway: Run | null): Box | null {
  const el = midway?.kind === 'learn' ? document.querySelector(`.${EDGE}`) : null;
  return el && boxOf(el);
}

export const learn: Play = async (run, { sheet, tile, pic }, at) => {
  if (sheet) at.append(sheet.pic.box);
  await ready(run, '.stage');
  const from = sheet?.art ?? tile?.at;
  if (!from) {
    fadeAway(run, pic.box);
    return;
  }
  // the tile's color stays the size it was and is gone at once: what grows is the lesson
  const top = layer(run, 'over');
  fadeAway(run, block(top, from, sheet?.color ?? tile?.color ?? ''), 170, 20);
  if (sheet) {
    const { icon, iconAt } = sheet;
    top.append(icon);
    run.move(icon, [{ transform: over(own(icon), iconAt) }, { transform: over(own(icon), larger(iconAt, 1.12)) }], {
      ms: 300,
    });
    fadeAway(run, icon, 150, 40);
  }
  const all = windowBox();
  run.move(at, [{ clipPath: hole(from) }, { clipPath: hole(all) }], { ms: OPENS });
  const edge = block(top, all, 'transparent');
  edge.classList.add(EDGE);
  run.move(edge, [{ transform: over(all, from) }, { transform: 'none' }], { ms: OPENS });
};

// ---------------------------------------------------------------- and back to its tile

export interface Poster {
  at: Box;
  color: string;
  icon: HTMLElement;
  iconAt: Box;
  /** it was mastered just now: Learn hasn't shown it green yet */
  first: boolean;
}
/** A skill's picture on its Mastered screen. */
export function posterNow(off: HTMLElement): Poster | null {
  const el = real('.mastered-pic');
  const icon = el?.querySelector('.skill-pic');
  return el && icon
    ? {
        at: boxOf(el),
        color: colorOf(el),
        icon: lift(icon, off),
        iconAt: boxOf(icon),
        first: !!el.closest('.is-first'),
      }
    : null;
}

export const path: Play = async (run, trip, at) => {
  const { pic, poster } = trip;
  if (!(await ready(run, '.learn'))) return;
  noEntrance(run);
  const key = tileOf(trip.from) ?? '';
  const tile = tileAt(key);
  if (!tile) {
    fadeAway(run, pic.box);
    return;
  }
  // Learn opens on the next skill; this one is brought into view
  let to = boxOf(tile);
  const end = barTop() - 8;
  if (to.y < 8 || to.y + to.h > end) {
    window.scrollBy({ top: to.y + to.h / 2 - end / 2, behavior: 'instant' });
    to = boxOf(tile);
  }
  bringBar(run);
  if (!poster) {
    // from the middle of a lesson: the lesson itself closes in on its tile and is the tile
    const { w, h } = windowBox();
    const inset = (b: Box) =>
      `inset(${[b.y, w - b.x - b.w, h - b.y - b.h, b.x].map((n) => `${String(Math.max(0, n))}px`).join(' ')})`;
    run.move(pic.box, [{ clipPath: inset(trip.soFar ?? windowBox()) }, { clipPath: inset(to) }], { ms: TRAVEL });
    fadeAway(run, pic.box, 200, 130);
    return;
  }
  // the skill's green square is the tile: it lifts off its page and lands on its place, which turns green under it
  if (poster.first) at.prepend(block(at, to, colors.get(key) ?? 'var(--open)'));
  for (const el of pic.all('.mastered-pic')) el.style.visibility = 'hidden';
  // and the rest of its green goes up like a blind
  for (const el of pic.all('.ui-stage-top, h1, .teach-say, .mastered-level, .teach-foot')) fadeAway(run, el, 90);
  run.move(pic.box, [{ clipPath: 'inset(0 0 0 0)' }, { clipPath: 'inset(0 0 100% 0)' }], { ms: 380 });
  const flyer = block(at, poster.at, poster.color);
  run.move(flyer, [{ transform: 'none' }, { transform: over(poster.at, to) }], { ms: 480 });
  const { icon, iconAt } = poster;
  at.append(icon);
  fadeAway(run, icon.querySelector<HTMLElement>('.skill-eyes'), 180);
  const small = tile.querySelector('.skill-pic');
  run.move(icon, [{ transform: over(own(icon), iconAt) }, { transform: over(own(icon), small ? boxOf(small) : to) }], {
    ms: 480,
  });
  if (!poster.first) return;
  run.hold(tile, { 'z-index': '1' });
  pinkMovesOn(run, at);
};
/** The green has landed: pink moves on to the next skill, which wore its level's tone until now. */
function pinkMovesOn(run: Run, at: HTMLElement): void {
  const next = real('.learn-tile.is-now');
  if (!next) return;
  const before = lift(next, at);
  at.prepend(before);
  const tone = `--d${String(Number(next.dataset.level ?? 0) + 1)}`;
  const was = before.firstElementChild as HTMLElement;
  was.classList.remove('is-now');
  was.style.setProperty('--bg', `var(${tone})`);
  was.style.setProperty('--fg', `var(${tone}i)`);
  was.querySelector('.learn-next')?.remove();
  before.style.transform = over(own(before), boxOf(next));
  fadeAway(run, before, 1, 400);
  run.hold(next, { 'z-index': '1' });
  run.move(next, [{ transform: 'scale(.7)' }, { transform: 'none' }], { ms: 450, delay: 400, ease: '--spring' }, true);
}
