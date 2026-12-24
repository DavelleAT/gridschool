// Push to see: numbers that move together, each between two squares of its own row or column. Push one and the others go
// where they have to. Drag it (a third of the way is enough; less slides back), tap it, or press the arrow keys along
// its line, Enter or Space. They lie over the board, so the board stays a plain grid for a screen reader, and a drag
// never scrolls the page or turns the lesson's step.
import { useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from 'react';
import { pushed, type LessonPush } from '../../engine';
import { Eyes } from '../../ui/board/Eyes';
import { box3, cellPlace, colOf, lookTo, rowOf } from '../../ui/board/boardLogic';
import { IconChevron } from '../../ui/icons';
import type { PushState } from './stepView';
import './PushNumbers.css';

const SLOP_PX = 5;
const ENOUGH = 0.33;
const COUNT = ['No numbers', 'One number', 'Two numbers', 'Three numbers'];
const row = (i: number) => `row ${String(rowOf(i) + 1)}`;
const column = (i: number) => `column ${String(colOf(i) + 1)}`;
/** Its two squares are in one row: it goes left and right. */
const isAcross = ([a, b]: LessonPush['ends'][number]) => rowOf(a) === rowOf(b);
const part = (t: number) => Math.max(0, Math.min(1, t));

export function PushNumbers({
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
  const { ends } = push;
  const layer = useRef<HTMLDivElement>(null);
  const grip = useRef<{
    id: number;
    k: number;
    x: number;
    y: number;
    pushing: boolean;
  } | null>(null);
  /** any drag, the wrong way too, can end in a click, which must not push the number (Safari sends one wherever it ends) */
  const dragged = useRef(false);
  /** `by` is how much of the way it has gone: 0 is where it was, 1 its other square */
  const [drag, setDrag] = useState<{ k: number; by: number } | null>(null);
  const held = drag?.k ?? at.held;
  const { now, to, out } = pushed(push, at.way, held);
  /** number k is at the far end of its line: the right, or the bottom */
  const isFar = (k: number) => (now[k] ?? 0) > (to[k] ?? 0);
  const other = at.way ? 0 : 1;
  /** the square the held number looks at: one it rules out, in its own row or column */
  const from = now[held] ?? 0;
  const seen = out.find((i) => rowOf(i) === rowOf(from) || colOf(i) === colOf(from)) ?? from;

  const down = (e: PointerEvent<HTMLButtonElement>, k: number) => {
    e.stopPropagation(); // the lesson's swipe never sees it
    if (e.button || grip.current) return;
    dragged.current = false;
    grip.current = { id: e.pointerId, k, x: e.clientX, y: e.clientY, pushing: false };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  /** how far the finger has gone along the number's line, and what part of the way to its other square that is */
  const gone = (e: PointerEvent, { k, x, y }: { k: number; x: number; y: number }) => {
    const [a, b] = ends[k] ?? [0, 0];
    const across = isAcross([a, b]);
    const px = across ? e.clientX - x : e.clientY - y;
    const squares = Math.abs(across ? colOf(b) - colOf(a) : rowOf(b) - rowOf(a));
    const far = (squares * (layer.current?.clientWidth ?? 0)) / 9;
    return { px, by: part(((isFar(k) ? -1 : 1) * px) / far) };
  };
  const move = (e: PointerEvent) => {
    const g = grip.current;
    if (g?.id !== e.pointerId) return;
    if (Math.hypot(e.clientX - g.x, e.clientY - g.y) >= SLOP_PX) dragged.current = true;
    const { px, by } = gone(e, g);
    if (!g.pushing && Math.abs(px) < SLOP_PX) return;
    g.pushing = true;
    setDrag({ k: g.k, by });
  };
  const letGo = (e: PointerEvent) => {
    const g = grip.current;
    if (g?.id !== e.pointerId) return;
    grip.current = null;
    if (!g.pushing) return;
    setDrag(null);
    const done = e.type !== 'pointercancel' && gone(e, g).by >= ENOUGH;
    onPush({ way: done ? other : at.way, held: g.k });
  };
  const key = (e: KeyboardEvent, k: number) => {
    const across = isAcross(ends[k] ?? [0, 0]);
    const [back, on] = across ? ['ArrowLeft', 'ArrowRight'] : ['ArrowUp', 'ArrowDown'];
    if (e.key !== back && e.key !== on) return;
    const there = (e.key === on) === isFar(k);
    // Left and Right turn the lesson's steps too: a number that can't go further leaves them the key
    if (there && across) return;
    e.preventDefault();
    onPush({ way: there ? at.way : other, held: k });
  };

  return (
    <div
      ref={layer}
      className={'push' + (push.way === undefined ? ' is-either' : '') + (drag ? ' is-dragging' : '')}
      role="group"
      aria-label={`${COUNT[ends.length] ?? 'Numbers'} you can push`}
    >
      {ends.map((end, k) => {
        const [a, b] = [Math.min(...end), Math.max(...end)];
        const across = isAcross(end);
        const by = drag?.by ?? 0;
        const t = isFar(k) ? 1 - by : by;
        const [x, y] = lookTo(from, seen);
        const [line, place] = across ? [row, column] : [column, row];
        const [step, boxes] = across
          ? [colOf(b) - colOf(a), box3(colOf(b)) - box3(colOf(a))]
          : [rowOf(b) - rowOf(a), box3(rowOf(b)) - box3(rowOf(a))];
        return (
          <button
            key={k}
            type="button"
            className={
              'push-num' + (k === held ? ' is-held' : '') + (isFar(k) ? ' is-far' : '') + (across ? ' is-across' : '')
            }
            aria-label={`The ${String(n)} in ${line(a)} is in ${place(now[k] ?? 0)}. Push it to ${place(to[k] ?? 0)}.`}
            style={
              {
                ...cellPlace(a),
                '--t': t,
                '--far': `calc(${String(step)} * var(--c) + ${String(boxes)} * var(--gap))`,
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
              else onPush({ way: other, held: k });
            }}
            onKeyDown={(e) => {
              key(e, k);
            }}
          >
            <span className="push-digit">
              {n}
              {k === held ? <Eyes d={n} look={!drag ? [x, y] : across ? [1 - 2 * t, y] : [x, 1 - 2 * t]} /> : null}
            </span>
            <i className="push-way" aria-hidden="true">
              <IconChevron />
            </i>
          </button>
        );
      })}
    </div>
  );
}
