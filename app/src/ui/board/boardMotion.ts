// How numbers move on a board (the mock's drop, shake and hop). Each shows a cause: a number lands, a wrong square
// shakes, a finished row, column or box jumps in turn, away from the square that finished it. With gentle motion
// nothing here moves; the board's colors still change.
import { motionOn } from '../motion';
import { apart } from './boardLogic';

const number = (cell: Element | null | undefined) => cell?.querySelector('.board-digit');
const can = (el: Element | null | undefined): el is Element => !!el && typeof el.animate === 'function';

/** A number falls in, squashes and settles. */
export function drop(cell: Element | null | undefined): void {
  const el = number(cell);
  if (!can(el)) return;
  if (!motionOn()) {
    el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 180, easing: 'ease-out' });
    return;
  }
  el.animate(
    [
      { transform: 'translateY(-70%) scale(1.7)', opacity: 0 },
      { transform: 'none', opacity: 1, offset: 0.5 },
      { transform: 'scale(1.16,.82) translateY(8%)', offset: 0.66 },
      { transform: 'scale(.95,1.07)', offset: 0.84 },
      { transform: 'none' },
    ],
    { duration: 430, easing: 'ease-out', fill: 'backwards' },
  );
}

/** A wrong square shakes. */
export function shake(cell: Element | null | undefined): void {
  if (!can(cell) || !motionOn()) return;
  cell.animate(
    [0, -6, 6, -4, 4, -2, 0].map((x) => ({ translate: `${String(x)}px` })),
    { duration: 380 },
  );
}

/** These squares' numbers jump one after another, away from `from`. */
export function hop(
  cells: readonly (Element | null)[],
  list: readonly number[],
  from: number,
  delay = 0,
  keep?: Animation[],
): void {
  if (!motionOn()) return;
  for (const i of list) {
    const el = number(cells[i]);
    if (!can(el)) continue;
    const a = el.animate(
      [
        { transform: 'none' },
        { transform: 'translateY(-36%) scale(1.06,1.1)', offset: 0.35 },
        { transform: 'scale(1.14,.86) translateY(5%)', offset: 0.72 },
        { transform: 'none' },
      ],
      { duration: 440, delay: delay + apart(i, from) * 60, easing: 'ease-in-out' },
    );
    keep?.push(a);
  }
}
