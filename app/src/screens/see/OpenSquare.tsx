// A square opened over the board: its notes, each big enough to tap. Tapping one crosses it out.
import { useEffect, useRef, type CSSProperties, type KeyboardEvent } from 'react';
import { box3, colOf, rowOf } from '../../ui/board/boardLogic';
import { HapticTick } from '../../ui/HapticTick';

/** The least a note's key is, across and down; and around them all. */
const LEAST = 44,
  LEAST_TALL = 54,
  EDGE = 14;

export function OpenSquare({
  i,
  width,
  notes,
  cut,
  no,
  onPick,
}: {
  i: number;
  /** the board's width now, px */
  width: number;
  notes: readonly number[];
  /** the one just crossed out, and the one that has to stay */
  cut: number;
  no: { n: number; id: number } | null;
  onPick: (n: number) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // the arrows and a screen reader go on in here; a finger sees no ring
    ref.current?.querySelector('button')?.focus({ preventScroll: true });
  }, []);
  const c = (width - 6) / 9;
  const x = (colOf(i) + 0.5) * c + box3(colOf(i)) * 3,
    y = rowOf(i) * c + box3(rowOf(i)) * 3;
  // side by side, in two rows when that would make them too small to tap
  let across = notes.length;
  while (across > 2 && (width - EDGE) / across - 2 < LEAST) across = Math.ceil(across / 2);
  const rows = Math.ceil(notes.length / across);
  const key = Math.min(Math.max(56, c * 0.8), (width - EDGE) / across - 2);
  const wide = across * (key + 2) + 4,
    tall = rows * (Math.max(LEAST_TALL, key * 0.96) + 2) + 4;
  const left = Math.max(4, Math.min(width - wide - 4, x - wide / 2));
  const up = y + c + 5 + tall > width && y > tall;
  const at: CSSProperties & Record<'--ox' | '--key', string> = {
    '--ox': `${String(((x - left) / wide) * 100)}%`,
    '--key': `${String(key)}px`,
    gridTemplateColumns: `repeat(${String(across)}, var(--key))`,
    left: `${String(left)}px`,
    ...(up ? { bottom: `${String(width - y + 5)}px` } : { top: `${String(y + c + 5)}px` }),
  };
  const onKeyDown = (e: KeyboardEvent) => {
    const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -across, ArrowDown: across }[e.key];
    const keys = [...(ref.current?.querySelectorAll('button') ?? [])];
    const to = step === undefined ? undefined : keys[keys.indexOf(document.activeElement as HTMLButtonElement) + step];
    if (step !== undefined) e.preventDefault();
    to?.focus();
    if (/^[1-9]$/.test(e.key) && !e.ctrlKey && !e.metaKey && !e.altKey && notes.includes(Number(e.key))) {
      e.preventDefault();
      onPick(Number(e.key));
    }
  };
  return (
    <div
      ref={ref}
      className={'see-open' + (up ? ' is-up' : '')}
      style={at}
      role="group"
      aria-label={`Row ${String(rowOf(i) + 1)}, column ${String(colOf(i) + 1)}`}
      onKeyDown={onKeyDown}
    >
      {notes.map((n) => (
        <button
          key={n}
          type="button"
          className={'see-open-note' + (cut === n ? ' is-cut' : no?.n === n ? ' is-no' : '')}
          aria-label={`Cross out ${String(n)}`}
          onClick={() => {
            onPick(n);
          }}
        >
          {/* another try at the same one shakes it again */}
          <span key={no?.n === n ? no.id : -1}>{n}</span>
          <HapticTick />
        </button>
      ))}
    </div>
  );
}
