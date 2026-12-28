// Tabs: the page comes from the side of the tab, row by row. The rows nearest your thumb go first.
import { TABS } from './place';
import { noEntrance, TRAVEL } from './parts';
import { real, reals } from './picture';
import { boxOf, type Run } from './run';
import type { Play } from './trip';
import type { ScreenId } from '../shell/router';

/** What moves on its own: the rows of Today, Learn and Play. */
const BANDS =
  '.state-note, .today-top, .today-next, .today-board, .today-boards, .today-list, .screen-header, .play-other-tab, ' +
  '.play-strip, .play-new, .play-column, .play-foot, .learn-level-head, .learn-box, .learn-shelf, .learn-notes';
/** How much later the top row goes than the bottom one. */
const LAG = 70;

/** The parts of a page you can see, by name. */
function bands(list: HTMLElement[]): Map<string, HTMLElement> {
  const out = new Map<string, HTMLElement>();
  const n = new Map<string, number>();
  for (const el of list) {
    const name = el.classList[0] ?? '';
    const k = n.get(name) ?? 0;
    n.set(name, k + 1);
    const b = boxOf(el);
    if (b.h && b.y < window.innerHeight && b.y + b.h > 0) out.set(`${name}:${String(k)}`, el);
  }
  return out;
}

let last: { run: Run; from: ScreenId; gone: Map<string, HTMLElement> } | null = null;
/** Turned back midway: how far each part of the page being gone back to still is from its place. */
export function shiftsOf(midway: Run | null, to: ScreenId): Map<string, number> | null {
  if (!midway || midway !== last?.run || last.from !== to) return null;
  return new Map(
    [...last.gone].map(([key, el]) => [key, new DOMMatrixReadOnly(getComputedStyle(el).transform).e] as const),
  );
}

export const tabs: Play = (run, { pic, from, to, shifts }) => {
  noEntrance(run);
  const dir = Math.sign(TABS.indexOf(to.screen) - TABS.indexOf(from.screen));
  const far = window.innerWidth,
    high = window.innerHeight;
  const lag = (el: HTMLElement) => {
    const b = boxOf(el);
    const middle = (Math.max(b.y, 0) + Math.min(b.y + b.h, high)) / 2 / high;
    return (1 - Math.max(0, Math.min(1, middle))) * LAG;
  };
  const gone = bands(pic.all(BANDS)),
    come = bands(reals(BANDS));
  // everything is measured before anything moves
  const out = [...gone.values()].map((el) => ({ el, delay: lag(el), at: el.style.transform || 'none' })),
    into = [...come].map(([key, el]) => ({ el, delay: shifts ? 0 : lag(el), at: shifts?.get(key) ?? dir * far }));
  for (const { el, delay, at } of out)
    run.move(el, [{ transform: at }, { transform: `translateX(${String(-dir * far)}px)` }], { ms: TRAVEL, delay });
  for (const { el, delay, at } of into)
    run.move(el, [{ transform: `translateX(${String(at)}px)` }, { transform: 'none' }], { ms: TRAVEL, delay }, true);
  run.hold(real('.app-screen'), { 'overflow-x': 'clip' });
  last = { run, from: from.screen, gone };
  run.onEnd(() => {
    last = null;
  });
};
