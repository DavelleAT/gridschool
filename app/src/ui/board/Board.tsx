// The board (D-screens sheet, "Board squares"; D-blend: A's board).
// 9x9, box lines 2.5px, square lines 1px. Square = (board width - 6) / 9: 40 at 402, 37 at 375.
// States: given (ink), yours (violet, heavier), selected (sun fill + 2.5px ring), its row/column/box (tint),
// the same digit (deeper tint), wrong (tomato on pale tomato, with a nudge), notes (3x3, or corner and center
// marks), and the lesson marks (area, key digit, answer, ruled out, right, gap). A placed digit pops in.
// Color-blind shapes (the Setting) add a small shape to right and wrong squares, so color never carries it alone.
//
// Keyboard: the board is ONE Tab stop. Arrow keys move between squares (and select, as in D-screens), Home/End go
// to the row's ends, Ctrl+Home/End to the board's corners. Typing 1-9 calls onDigit, Backspace/Delete/0 onErase.
// Each square's name says where it is in words and what's in it ("Row 3, column 7, 5, given").
//
// Props are plain: 81 values, 81 given flags, notes as arrays per square. Screens wire the engine to these.
import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode, type Ref } from 'react';
import { motionOn, play } from '../motion';
import {
  DIGITS,
  cellLabel,
  clashSegments,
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
  /** pop: a digit placed. right: and a mint flash. wrong: it nudges (and the clash, if any, draws). */
  kind: 'pop' | 'right' | 'wrong';
  /** Change it to play the same motion again. */
  id: number;
  /** A finished row, column or box: a mint sweep along it, outward from `cell`. */
  sweep?: readonly number[];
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
  /** The feedback for the number just entered. */
  flash?: BoardFlash | null;
  /** A wrong number and the one it clashes with: a dashed line between them, while the square stays wrong. The one
   *  way a clash shows, everywhere (D1): the wrong number red, a red ring on the number it clashes with, the line. */
  clash?: { from: number; to: number } | null;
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

/** The mint on a right number's square, or running along what it finished (opacity and transform only). */
function sweep(cells: readonly (HTMLElement | null)[], flash: BoardFlash) {
  const full = motionOn();
  const swept = new Set(flash.sweep);
  cells.forEach((cell, i) => {
    const fx = cell?.querySelector('.board-fx');
    if (!fx || typeof fx.animate !== 'function') return;
    const dist = Math.max(
      Math.abs(Math.floor(i / 9) - Math.floor(flash.cell / 9)),
      Math.abs((i % 9) - (flash.cell % 9)),
    );
    // a single right square: a subtle flash (it happens dozens of times a puzzle). A sweep is stronger and travels
    const along = swept.has(i);
    const peak = along ? 0.95 : 0.55;
    const delay = along && full ? 120 + dist * 34 : 0;
    fx.animate([{ opacity: 0 }, { opacity: peak, offset: 0.25 }, { opacity: 0 }], {
      duration: along && full ? 620 : 700,
      delay,
      easing: 'ease-out',
      fill: 'backwards',
    });
    if (along && full)
      cell
        ?.querySelector('.board-digit')
        ?.animate(
          [{ transform: 'none' }, { transform: 'translateY(-3px) scale(1.06)', offset: 0.35 }, { transform: 'none' }],
          { duration: 420, delay, easing: 'ease-out' },
        );
  });
}

/** The dashed line from a wrong number to the one it clashes with, ringed, on the 9x9 grid. It breaks around any
 *  number it would cross, so it never strikes through a number between them (Codex C14, as Watch's links do). */
function Clash({
  from,
  to,
  notes,
  values,
  ref,
}: {
  from: number;
  to: number;
  notes: BoardProps['notes'];
  values: readonly number[];
  ref: Ref<SVGSVGElement>;
}) {
  return (
    <svg ref={ref} className="board-overlay board-clash" viewBox="0 0 9 9" aria-hidden="true">
      {clashSegments(from, to, values, 9, notes).map(([a, b, c, d], k) => (
        <line key={k} x1={a} y1={b} x2={c} y2={d} />
      ))}
      <circle cx={(to % 9) + 0.5} cy={Math.floor(to / 9) + 0.5} r="0.4" />
    </svg>
  );
}

/** The cause pulses, then the line draws to it, so the eye goes from the mistake to why. */
function drawClash(svg: SVGSVGElement | null, cause: HTMLElement | null | undefined) {
  if (!svg || typeof svg.animate !== 'function') return;
  if (!motionOn()) {
    svg.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 180, easing: 'ease-out' });
    return;
  }
  cause
    ?.querySelector('.board-digit')
    ?.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.18)', offset: 0.4 }, { transform: 'scale(1)' }], {
      duration: 320,
      delay: 140,
      easing: 'ease-out',
    });
  svg
    .querySelector('circle')
    ?.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 200, delay: 140, fill: 'backwards' });
  for (const line of svg.querySelectorAll('line')) {
    const long = Math.hypot(
      line.x2.baseVal.value - line.x1.baseVal.value,
      line.y2.baseVal.value - line.y1.baseVal.value,
    );
    // solid while it draws, dashed once there
    line.style.strokeDasharray = `${String(long)} ${String(long)}`;
    const draw = line.animate([{ strokeDashoffset: long }, { strokeDashoffset: 0 }], {
      duration: 220,
      delay: 340,
      easing: 'ease-out',
      fill: 'backwards',
    });
    draw.onfinish = () => {
      line.style.strokeDasharray = '';
    };
  }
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
  clash,
  label = 'Sudoku board',
  readOnly = false,
  className,
  style,
}: BoardProps) {
  const cells = useRef<(HTMLElement | null)[]>([]);
  const [focusIdx, setFocusIdx] = useState(0);
  const stop = selected ?? focusIdx;

  // the feedback for a number just entered
  const flashId = flash?.id;
  const clashLine = useRef<SVGSVGElement>(null);
  useEffect(() => {
    if (!flash) return;
    const el = cells.current[flash.cell];
    const digit = el?.querySelector('.board-digit');
    if (flash.kind === 'wrong') {
      play(digit ?? el, 'nudge');
      drawClash(clashLine.current, clash ? cells.current[clash.to] : null);
      return;
    }
    play(digit, 'pop');
    sweep(cells.current, flash);
    // only when a new flash arrives
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [flashId]);
  const lit = new Set(flash && flash.kind !== 'wrong' ? (flash.sweep ?? []) : []);
  if (flash?.kind === 'right') lit.add(flash.cell);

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
          <span
            key={i}
            ref={(el) => {
              cells.current[i] = el;
            }}
            className={k.join(' ')}
            data-i={i}
            style={{ '--k': r + c } as CSSProperties}
          >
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
            {lit.has(i) ? <span key={flash?.id} className="board-fx" aria-hidden="true" /> : null}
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
        {clash ? <Clash ref={clashLine} {...clash} notes={notes} values={values} /> : null}
      </div>
    );
  return (
    <div className={cls} role="grid" aria-label={label} onKeyDown={onKeyDown} style={style}>
      {items}
      {overlay}
      {clash ? <Clash ref={clashLine} {...clash} notes={notes} values={values} /> : null}
    </div>
  );
}
