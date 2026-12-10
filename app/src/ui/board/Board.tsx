// The board (D-screens sheet, "Board squares"; D-blend: A's board).
// 9x9, box lines 2.5px, square lines 1px. Square = (board width - 6) / 9: 40 at 402, 37 at 375.
// States: given (ink), yours (violet, heavier), selected (sun fill + 2.5px ring), its row/column/box (tint),
// the same digit (deeper tint), wrong (tomato on pale tomato, with a shake), notes (3x3, or corner and center
// marks), and the lesson marks (area, key digit, answer, ruled out, right, gap). A placed digit pops in.
// Color-blind shapes (the Setting) add a small shape to right and wrong squares, so color never carries it alone.
//
// Keyboard: the board is ONE Tab stop. Arrow keys move between squares (and select, as in D-screens), Home/End go
// to the row's ends, Ctrl+Home/End to the board's corners. Typing 1-9 calls onDigit, Backspace/Delete/0 onErase.
// Each square's name says where it is in words and what's in it ("Row 3, column 7, 5, given").
//
// Props are plain: 81 values, 81 given flags, notes as arrays per square. Screens wire the engine to these.
import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react';
import { play } from '../motion';
import {
  DIGITS,
  cellLabel,
  cleanDigits,
  cornerSlots,
  moveIndex,
  sees,
  type CellMark,
  type CellState,
  type NoteMark,
} from './boardLogic';
import './Board.css';

type Digits = readonly number[] | undefined;

export interface BoardFlash {
  cell: number;
  kind: 'pop' | 'shake';
  /** Change it to play the same motion again. */
  id: number;
}

export interface BoardProps {
  /** 81 digits, 0 for empty. */
  values: readonly number[];
  /** 81 flags: true for the puzzle's own digits. */
  given: readonly boolean[];
  /** Full notes per square (81 entries, each a list of digits). */
  notes?: readonly Digits[];
  /** Corner and center marks per square (the "marks" note style). */
  corner?: readonly Digits[];
  center?: readonly Digits[];
  /** Squares showing a wrong digit. */
  wrong?: ReadonlySet<number>;
  /** Lesson marks per square. */
  marks?: Readonly<Partial<Record<number, CellMark | readonly CellMark[]>>>;
  /** Lesson marks on single notes (and corner/center marks): square → digit → mark. */
  noteMarks?: Readonly<Partial<Record<number, Readonly<Partial<Record<number, NoteMark>>>>>>;
  /** A digit shown faint in an empty square (a lesson's proposed answer). */
  ghosts?: Readonly<Partial<Record<number, number>>>;
  /** Drawn over the squares (an svg with viewBox 0 0 9 9: a lesson's links and outlines). Decorative. */
  overlay?: ReactNode;
  /** Fades everything but the marked squares (a Watch step). */
  dim?: boolean;
  selected?: number | null;
  onSelect?: (i: number) => void;
  onDigit?: (d: number) => void;
  onErase?: () => void;
  /** Tint the selected square's row, column and box (a Setting; default on). */
  highlightPeers?: boolean;
  /** Tint squares with the selected digit (a Setting; default on). */
  highlightSame?: boolean;
  /** Color-blind shapes (a Setting). */
  shapes?: boolean;
  /** Play the pop (a digit placed) or the shake (a wrong digit) on one square. */
  flash?: BoardFlash | null;
  label?: string;
  /** A picture of a board (Solved, thumbnails): no buttons, one spoken name. */
  readOnly?: boolean;
  className?: string;
  style?: CSSProperties;
}

const EMPTY: readonly CellMark[] = [];

type NoteMarks = Readonly<Partial<Record<number, NoteMark>>> | undefined;
const noteCls = (nm: NoteMarks, d: number) => (nm?.[d] ? `n-${nm[d]}` : undefined);

function NotesGrid({ ds, nm }: { ds: number[]; nm?: NoteMarks }) {
  return (
    <span className="board-notes" aria-hidden="true">
      {DIGITS.map((d) => (
        <i key={d} className={noteCls(nm, d)}>
          {ds.includes(d) || nm?.[d] === 'missing' ? d : ''}
        </i>
      ))}
    </span>
  );
}

function Marks({ corner, center, nm }: { corner: number[]; center: number[]; nm?: NoteMarks }) {
  return (
    <span className="board-marks" aria-hidden="true">
      {cornerSlots(corner, center.length > 0).map(([slot, ds]) => (
        <span key={slot} className={`board-corner board-corner-${slot}`}>
          {ds.map((d) => (
            <b key={d} className={noteCls(nm, d)}>
              {d}
            </b>
          ))}
        </span>
      ))}
      {center.length ? (
        <span className={'board-center' + (center.length >= 5 ? ' is-wrap' : '')}>
          {center.map((d) => (
            <b key={d} className={noteCls(nm, d)}>
              {d}
            </b>
          ))}
        </span>
      ) : null}
    </span>
  );
}

export function Board({
  values,
  given,
  notes,
  corner,
  center,
  wrong,
  marks,
  noteMarks,
  ghosts,
  overlay,
  dim = false,
  selected = null,
  onSelect,
  onDigit,
  onErase,
  highlightPeers = true,
  highlightSame = true,
  shapes = false,
  flash,
  label = 'Sudoku board',
  readOnly = false,
  className,
  style,
}: BoardProps) {
  const cells = useRef<(HTMLElement | null)[]>([]);
  const [focusIdx, setFocusIdx] = useState(0);
  const stop = selected ?? focusIdx;

  // the pop and the shake
  const flashId = flash?.id;
  useEffect(() => {
    if (!flash) return;
    const el = cells.current[flash.cell];
    if (flash.kind === 'shake') play(el, 'shake');
    else play(el?.querySelector('.board-digit'), 'pop');
    // only when a new flash arrives
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [flashId]);

  const selV = selected !== null ? (values[selected] ?? 0) : 0;
  const selWrong = selected !== null && !!wrong?.has(selected);

  const go = (j: number) => {
    setFocusIdx(j);
    onSelect?.(j);
    cells.current[j]?.focus();
  };

  const onKeyDown = (e: KeyboardEvent) => {
    const j = moveIndex(stop, e.key, e.ctrlKey || e.metaKey);
    if (j !== null) {
      e.preventDefault();
      go(j);
      return;
    }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (/^[1-9]$/.test(e.key) && onDigit) {
      e.preventDefault();
      onDigit(Number(e.key));
    } else if ((e.key === 'Backspace' || e.key === 'Delete' || e.key === '0') && onErase) {
      e.preventDefault();
      onErase();
    }
  };

  const items: ReactNode[] = [];
  for (let r = 0; r < 9; r++) {
    const row: ReactNode[] = [];
    for (let c = 0; c < 9; c++) {
      const i = r * 9 + c;
      const v = values[i] ?? 0;
      const raw = marks?.[i];
      const ms: readonly CellMark[] = raw === undefined ? EMPTY : typeof raw === 'string' ? [raw] : raw;
      const isWrong = v > 0 && !!wrong?.has(i);
      const st: CellState = {
        value: v,
        given: !!given[i],
        wrong: isWrong,
        notes: v ? [] : cleanDigits(notes?.[i]),
        corner: v ? [] : cleanDigits(corner?.[i]),
        center: v ? [] : cleanDigits(center?.[i]),
        marks: ms,
      };
      const nm = noteMarks?.[i];
      const ghost = v ? 0 : (ghosts?.[i] ?? 0);
      if (ghost) st.ghost = ghost;
      if (nm) {
        const erase = DIGITS.filter((d) => nm[d] === 'red' || nm[d] === 'marked');
        if (erase.length) st.erase = erase;
        const linked = DIGITS.filter((d) => nm[d] === 'link');
        if (linked.length) st.linked = linked;
      }
      const k = ['board-cell'];
      if (v) k.push(st.given ? 'is-given' : 'is-user');
      if (isWrong) k.push('is-wrong');
      if (i === selected) k.push('is-sel');
      else if (highlightPeers && selected !== null && sees(i, selected)) k.push('is-peer');
      if (highlightSame && selV && !selWrong && v === selV && i !== selected && !isWrong) k.push('is-same');
      if (c === 2 || c === 5) k.push('board-br');
      if (r === 2 || r === 5) k.push('board-bb');
      for (const m of ms) k.push(`m-${m}`);

      if (ghost) k.push('has-ghost');
      let inner: ReactNode = null;
      if (v) inner = <span className="board-digit">{v}</span>;
      else if (ghost) inner = <span className="board-digit board-ghost">{ghost}</span>;
      else if (st.corner.length || st.center.length)
        inner = <Marks corner={st.corner} center={st.center} {...(nm ? { nm } : {})} />;
      else if (st.notes.length || nm) inner = <NotesGrid ds={st.notes} {...(nm ? { nm } : {})} />;

      if (readOnly) {
        row.push(
          <span key={i} className={k.join(' ')} data-i={i} style={{ '--k': r + c } as CSSProperties}>
            {inner}
          </span>,
        );
      } else {
        row.push(
          <button
            key={i}
            type="button"
            ref={(el) => {
              cells.current[i] = el;
            }}
            className={k.join(' ')}
            data-i={i}
            role="gridcell"
            tabIndex={i === stop ? 0 : -1}
            aria-label={cellLabel(i, st)}
            aria-selected={i === selected}
            onClick={() => {
              setFocusIdx(i);
              onSelect?.(i);
            }}
          >
            {inner}
          </button>,
        );
      }
    }
    items.push(
      <div key={r} className="board-row" role={readOnly ? undefined : 'row'}>
        {row}
      </div>,
    );
  }

  const cls =
    'board' +
    (shapes ? ' board-shapes' : '') +
    (readOnly ? ' board-readonly' : '') +
    (dim ? ' board-dim' : '') +
    (className ? ' ' + className : '');
  if (readOnly)
    return (
      <div className={cls} role="img" aria-label={label} style={style}>
        {items}
        {overlay}
      </div>
    );
  return (
    <div className={cls} role="grid" aria-label={label} onKeyDown={onKeyDown} style={style}>
      {items}
      {overlay}
    </div>
  );
}
