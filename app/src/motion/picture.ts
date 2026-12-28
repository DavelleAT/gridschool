// A picture of the screen that's leaving: a copy with nothing in it that can be tapped, read out or focused, and no id. The
// real screens are never held back for it.
import { boxOf, type Box, type Run } from './run';

/** What scrolls inside a screen: a copy starts at the beginning, so it's put where the real one was. */
const SCROLLERS = '.play-strip, .play-won-row, .play-won-say, .teach-say, .stage-words-text, .ui-dialog';

export interface Picture {
  box: HTMLElement;
  /** the copy of a real element */
  of: (el: Element | null | undefined) => HTMLElement | null;
  all: (selector: string) => HTMLElement[];
}

const root = () => document.getElementById('root');
/** The app's own page, never a picture of it. */
export const real = (selector: string): HTMLElement | null => root()?.querySelector<HTMLElement>(selector) ?? null;
export const reals = (selector: string): HTMLElement[] => [...(root()?.querySelectorAll<HTMLElement>(selector) ?? [])];

/** Nothing about a copy may answer for the real one: its id, a form field's name, a sheet that takes the keys, a button a
 *  lesson's key presses, a line that's read out as it changes. */
const ANSWERS = ['id', 'name', 'for', 'autofocus', 'aria-modal', 'aria-live', 'data-lesson-key'];
function plain(el: Element): void {
  for (const k of ANSWERS) el.removeAttribute(k);
}
function hide<T extends HTMLElement>(el: T): T {
  el.setAttribute('aria-hidden', 'true');
  el.setAttribute('inert', '');
  return el;
}

/** Copies these elements where they are. `midway`: the motion that's still running, whose places are copied too. */
export function picture(from: readonly (HTMLElement | null)[], midway: Run | null = null): Picture {
  const box = hide(document.createElement('div'));
  box.className = 'travel-picture';
  const page = document.createElement('div');
  page.className = 'travel-picture-page';
  page.style.top = `${String(-window.scrollY)}px`;
  box.append(page);
  const copies = new Map<Element, HTMLElement>();
  const scrolled: [HTMLElement, number, number][] = [];
  for (const el of from) {
    if (!el) continue;
    const copy = el.cloneNode(true) as HTMLElement;
    const b = [copy, ...copy.querySelectorAll<HTMLElement>('*')];
    [el, ...el.querySelectorAll('*')].forEach((x, i) => {
      const y = b[i];
      if (!y) return;
      copies.set(x, y);
      plain(y);
      if (midway?.moved.has(x)) {
        const now = getComputedStyle(x);
        y.style.transform = now.transform;
        y.style.opacity = now.opacity;
        y.style.clipPath = now.clipPath;
      }
      if (x.matches(SCROLLERS) && (x.scrollLeft || x.scrollTop)) scrolled.push([y, x.scrollLeft, x.scrollTop]);
    });
    // what's pinned to the window stays out of the page's scroll
    (el.matches('.app-frame') ? page : box).append(copy);
  }
  // once it's on the page: until then nothing scrolls
  queueMicrotask(() => {
    for (const [el, x, y] of scrolled) {
      el.scrollLeft = x;
      el.scrollTop = y;
    }
  });
  return {
    box,
    of: (el) => (el ? (copies.get(el) ?? null) : null),
    all: (selector) => [...box.querySelectorAll<HTMLElement>(selector)],
  };
}

/** `bar`: the tab bar with it. */
export const pictureOfScreen = (midway: Run | null, bar = true): Picture =>
  picture([real('.app-frame'), bar ? real('.tabbar') : null], midway);

/** What a copy on its own takes from the screen around it. */
const INHERITED = ['--mini', '--w', '--c', '--tile', '--bg', '--fg'];
/** A copy of one thing, on its own at the window's corner and its own size: a transform puts it in its place. */
export function lift(el: Element, to: HTMLElement): HTMLElement {
  const style = getComputedStyle(el);
  // the size it's laid out at, not what a motion makes of it
  const at = el instanceof HTMLElement ? { w: el.offsetWidth, h: el.offsetHeight } : boxOf(el);
  const copy = el.cloneNode(true) as HTMLElement;
  for (const x of [copy, ...copy.querySelectorAll('*')]) plain(x);
  copy.style.transform = '';
  copy.style.opacity = '';
  const holder = hide(document.createElement('div'));
  holder.className = 'travel-lift';
  holder.style.width = `${String(at.w)}px`;
  holder.style.height = `${String(at.h)}px`;
  holder.style.color = style.color;
  for (const v of INHERITED) {
    const got = style.getPropertyValue(v);
    if (got) holder.style.setProperty(v, got);
  }
  holder.append(copy);
  to.append(holder);
  return holder;
}
/** A lifted copy's own box: where a transform starts from. */
export const own = (lifted: HTMLElement): Box => ({
  x: 0,
  y: 0,
  w: parseFloat(lifted.style.width),
  h: parseFloat(lifted.style.height),
});

/** A plain rectangle of one color, laid out at a place. */
export function block(to: HTMLElement, at: Box, color: string): HTMLElement {
  const el = document.createElement('div');
  el.className = 'travel-block';
  Object.assign(el.style, {
    left: `${String(at.x)}px`,
    top: `${String(at.y)}px`,
    width: `${String(at.w)}px`,
    height: `${String(at.h)}px`,
    background: color,
  });
  to.append(el);
  return el;
}

/** under: the page shows over it. page: over the page, under the tab bar. over: over both. top: over a sheet too. */
export function layer(run: Run, name: 'under' | 'page' | 'over' | 'top'): HTMLElement {
  const el = hide(document.createElement('div'));
  el.className = `travel-layer is-${name}`;
  return run.add(el);
}
