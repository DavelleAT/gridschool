// Push to see: two numbers in two columns that move together, like a see-saw. Push one along its column and the other
// has to go the other way. Drag it (a third of the way is enough; less slides back), tap it, or press Up, Down, Enter
// or Space. It lies over the board, so the board stays a plain grid for a screen reader, and a drag never scrolls the
// page or turns the lesson's step.
import { useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from 'react';
import { pushed, type LessonPush } from '../../engine';
import { Eyes } from '../../ui/board/Eyes';
import { box3, cellPlace, colOf, lookTo, rowOf } from '../../ui/board/boardLogic';
import { IconChevron } from '../../ui/icons';
import type { PushState } from './stepView';
import './PushPair.css';

const SLOP_PX = 5;
const ENOUGH = 0.33;
const row = (i: number) => `row ${String(rowOf(i) + 1)}`;

export function PushPair({
  push,
  n,
  at,
  onPush,
}: {
  push: LessonPush;
  n: number;
  at: PushState;
  onPush: (to: PushState) => void;
}) {
  const [a, b, c, d] = push.corners;
  const layer = useRef<HTMLDivElement>(null);
  const grip = useRef<{
    id: number;
    k: 0 | 1;
    x: number;
    y: number;
    far: number;
    from: number;
    pushing: boolean;
  } | null>(null);
  /** any drag, sideways too, can end in a click, which must not push the number (Safari sends one wherever it ends) */
  const dragged = useRef(false);
  const [drag, setDrag] = useState<{ k: 0 | 1; t: number } | null>(null);
  const held = drag?.k ?? at.held;
  const { now, to, blocked } = pushed(push, at.way, held);
  /** where number k is along its column: 0 at the top, 1 at the bottom */
  const place = (k: 0 | 1) => (k ? 1 - at.way : at.way);
  const flip = (k: 0 | 1) => {
    onPush({ way: at.way ? 0 : 1, held: k });
  };

  const down = (e: PointerEvent<HTMLButtonElement>, k: 0 | 1) => {
    e.stopPropagation(); // the lesson's swipe never sees it
    if (e.button || grip.current) return;
    dragged.current = false;
    const square = (layer.current?.clientWidth ?? 0) / 9;
    grip.current = {
      id: e.pointerId,
      k,
      x: e.clientX,
      y: e.clientY,
      far: (rowOf(c) - rowOf(a)) * square,
      from: place(k),
      pushing: false,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const move = (e: PointerEvent) => {
    const g = grip.current;
    if (g?.id !== e.pointerId) return;
    const by = e.clientY - g.y;
    if (Math.hypot(e.clientX - g.x, by) >= SLOP_PX) dragged.current = true;
    if (!g.pushing && Math.abs(by) < SLOP_PX) return;
    g.pushing = true;
    setDrag({ k: g.k, t: Math.max(0, Math.min(1, g.from + by / g.far)) });
  };
  const letGo = (e: PointerEvent) => {
    const g = grip.current;
    if (g?.id !== e.pointerId) return;
    grip.current = null;
    if (!g.pushing) return;
    const t = Math.max(0, Math.min(1, g.from + (e.clientY - g.y) / g.far));
    const done = e.type !== 'pointercancel' && Math.abs(t - g.from) >= ENOUGH;
    setDrag(null);
    const end = done ? 1 - g.from : g.from;
    onPush({ way: (g.k ? 1 - end : end) as 0 | 1, held: g.k });
  };
  const key = (e: KeyboardEvent, k: 0 | 1) => {
    if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
    e.preventDefault();
    const end = e.key === 'ArrowDown' ? 1 : 0;
    onPush({ way: (k ? 1 - end : end) as 0 | 1, held: k });
  };

  const one = (k: 0 | 1, top: number, bottom: number) => {
    const t = drag ? (drag.k === k ? drag.t : 1 - drag.t) : place(k);
    const [x, y] = lookTo(now[k], blocked);
    return (
      <button
        key={k}
        type="button"
        className={'push-num' + (k === held ? ' is-held' : '') + (place(k) ? ' is-low' : '')}
        aria-label={`The ${String(n)} in column ${String(colOf(top) + 1)} is in ${row(now[k])}. Push it to ${row(to[k])}.`}
        style={
          {
            ...cellPlace(top),
            '--t': t,
            '--far': `calc(${String(rowOf(bottom) - rowOf(top))} * var(--c) + ${String(box3(rowOf(bottom)) - box3(rowOf(top)))} * var(--gap))`,
          } as CSSProperties
        }
        onPointerDown={(e) => {
          down(e, k);
        }}
        onPointerMove={move}
        onPointerUp={letGo}
        onPointerCancel={letGo}
        onClick={(e) => {
          // detail 0 is a key or a screen reader, never the end of a drag
          if (dragged.current && e.detail) dragged.current = false;
          else flip(k);
        }}
        onKeyDown={(e) => {
          key(e, k);
        }}
      >
        <span className="push-digit">
          {n}
          {k === held ? <Eyes d={n} look={drag ? [x, 1 - 2 * t] : [x, y]} /> : null}
        </span>
        <i className="push-way" aria-hidden="true">
          <IconChevron />
        </i>
      </button>
    );
  };
  return (
    <div
      ref={layer}
      className={'push' + (push.way === undefined ? ' is-either' : '') + (drag ? ' is-dragging' : '')}
      role="group"
      aria-label="Two numbers you can push"
    >
      {one(0, a, c)}
      {one(1, b, d)}
    </div>
  );
}
