// The board: 81 squares, 9 box backgrounds and a layer for beams, for puzzles, lessons and Practice alike.
// From the back: box, beam, square, outlined line, a lesson's drawing, raised square. A strong link's line (`behind`) goes
// between the squares and what's written in them.
//
// A square is: given, yours, open (an empty one you picked), around it (peer), green (a number you tapped, or part of a
// reason), awake (green, raised, with eyes), the same number (outlined), wrong (flipped, with a pink strike), or one of
// a lesson's marks. Which numbers get eyes, and never more than two, is openEyes in boardLogic.ts.
// Color-blind shapes (the Setting) add a small shape to right and wrong squares.
//
// Keyboard: the board is ONE Tab stop. Arrow keys move between squares (and select), Home/End go
// to the row's ends, Ctrl+Home/End to the board's corners. Typing 1-9 calls onDigit, Backspace/Delete/0 onErase.
// Each square's name says where it is in words and what's in it ("Row 3, column 7, 5, given").
//
// Props are plain: 81 values, 81 given flags, notes as arrays per square. Screens wire the engine to these.
import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
  type Ref,
} from 'react';
import { Eyes, ClosedEyes } from './Eyes';
import { BigNote, CornerCenterNotes, FullNotes } from './Notes';
import { drop, hop, shake } from './boardMotion';
import {
  DIGITS,
  beamTo,
  beamsOf,
  box3,
  cellEdge,
  cellLabel,
  cellPlace,
  cleanDigits,
  colOf,
  lookTo,
  moveIndex,
  openEyes,
  rowOf,
  sees,
  type Beam,
  type CellMark,
  type CellState,
  type Look,
  type NoteMark,
  type Seer,
} from './boardLogic';
import './Board.css';

type Digits = readonly number[] | undefined;

export interface BoardFlash {
  cell: number;
  /** pop: a number lands. right: and it turns green for a moment. wrong: its square shakes. */
  kind: 'pop' | 'right' | 'wrong';
  /** Change it to play the same motion again. */
  id: number;
  /** The squares of a finished row, column or box: their numbers jump in turn, away from `cell`. */
  sweep?: readonly number[];
}

export interface BoardProps {
  /** 81 digits, 0 for empty. */
  values: readonly number[];
  /** 81 flags: true for the puzzle's own digits. */
  given: readonly boolean[];
  /** Full notes per square (81 entries, each a list of digits). */
  notes?: readonly Digits[];
  /** Each square's one note stands large (a lesson about a single number). */
  bigNotes?: boolean;
  /** Corner and center notes per square (the other note style). */
  corner?: readonly Digits[];
  center?: readonly Digits[];
  /** Squares showing a wrong digit. */
  wrong?: ReadonlySet<number>;
  /** Marks per square: a lesson's, or a hint's. */
  marks?: Readonly<Partial<Record<number, CellMark | readonly CellMark[]>>>;
  /** Marks on single notes: square → digit → mark. */
  noteMarks?: Readonly<Partial<Record<number, Readonly<Partial<Record<number, NoteMark>>>>>>;
  /** A lesson step's own words for its squares, read out after what's in them. Giving any (or an empty object) makes
   *  this a lesson's board: the marks' own words, and "yours" and "mistake", are left out. */
  says?: Readonly<Partial<Record<number, string>>>;
  /** A digit shown faint in an empty square (a lesson's proposed answer). */
  ghosts?: Readonly<Partial<Record<number, number>>>;
  /** The numbers that explain a square, the nearest first. The first two open their eyes; the rest turn green. */
  awake?: readonly Seer<Look>[];
  /** Rows, columns and boxes being looked along. */
  beams?: readonly Beam[];
  /** Drawn over the squares (an svg with viewBox 0 0 9 9: a lesson's links and outlines). Decorative. */
  overlay?: ReactNode;
  /** Drawn over the squares' lines and fills, but behind their numbers and notes. Decorative. */
  behind?: ReactNode;
  /** Fades everything but the marked squares (a Watch step). */
  dim?: boolean;
  selected?: number | null;
  onSelect?: (i: number) => void;
  /** A square tapped or pressed, but not one the arrow keys only pass through (a lesson). */
  onPress?: (i: number) => void;
  onDigit?: (d: number) => void;
  onErase?: () => void;
  /** Sliding a finger over the board moves the square (a puzzle, where the page itself doesn't scroll). */
  slide?: boolean;
  /** The row, column and box of what you picked: a quiet tint round an empty square, beams from a number (a Setting). */
  highlightPeers?: boolean;
  /** Outline the picked number's twins, and light it in the notes (a Setting). */
  highlightSame?: boolean;
  /** Color-blind shapes (a Setting). */
  shapes?: boolean;
  /** The feedback for the number just entered. */
  flash?: BoardFlash | null;
  /** A wrong number and the ones it clashes with, the nearest first: they look at it, along the lines they share. The
   *  one way a clash shows, everywhere. */
  clash?: { at: number; by: readonly number[] } | null;
  /** A solved board: green, with every `star` lit and the last square raised, smiling. */
  solved?: { last: number; star: number } | null;
  label?: string;
  /** A picture of a board (thumbnails, a finished lesson): no buttons, one spoken name. */
  readOnly?: boolean;
  ref?: Ref<HTMLDivElement>;
  className?: string;
  style?: CSSProperties;
}

const EMPTY: readonly CellMark[] = [];
const NO_BEAMS: readonly Beam[] = [];
/** A right number stays green this long, longer when it finished something. */
const GLANCE_MS = 800,
  GLANCE_UNIT_MS = 1300;
const BEAM_OUT_MS = 260;

/** The nine box backgrounds; what shows between them is the box lines. */
export const BoardBoxes = () => (
  <>
    {DIGITS.map((d) => (
      <span
        key={d}
        className="board-box"
        aria-hidden="true"
        style={cellPlace(Math.floor((d - 1) / 3) * 27 + ((d - 1) % 3) * 3)}
      />
    ))}
  </>
);

const beamKey = (b: Beam) => `${String(b.unit)}:${String(b.from ?? '')}${b.outline ? 'o' : ''}`;

function beamStyle({ unit, from, delay = 0 }: Beam): CSSProperties {
  const d = { '--beam-delay': `${String(delay)}s` };
  if (unit >= 18) {
    const top = box3(unit - 18) * 27 + ((unit - 18) % 3) * 3;
    const at = (k: number) => `${String(((k + 0.5) / 3) * 100)}%`;
    return {
      ...cellPlace(top),
      '--ox': from === undefined ? '50%' : at(colOf(from) % 3),
      '--oy': from === undefined ? '50%' : at(rowOf(from) % 3),
      ...d,
    } as CSSProperties;
  }
  const row = unit < 9;
  const k = from === undefined ? 4 : row ? colOf(from) : rowOf(from);
  return { ...cellPlace(row ? unit * 9 : unit - 9), '--o': k, '--go': box3(k), ...d } as CSSProperties;
}

/** The beam layer. A beam grows out from its number, and fades when it's no longer wanted. */
function Beams({ beams }: { beams: readonly Beam[] }) {
  const [shown, setShown] = useState<{ want: string; list: { beam: Beam; off: boolean }[] }>({ want: '', list: [] });
  const want = beams.map(beamKey).join();
  if (want !== shown.want) {
    const keys = new Set(beams.map(beamKey));
    const kept = new Map(shown.list.map((x) => [beamKey(x.beam), x.beam]));
    setShown({
      want,
      list: [
        ...shown.list.filter((x) => !keys.has(beamKey(x.beam))).map((x) => ({ beam: x.beam, off: true })),
        ...beams.map((b) => ({ beam: kept.get(beamKey(b)) ?? b, off: false })),
      ],
    });
  }
  const leaving = shown.list.some((x) => x.off);
  useEffect(() => {
    if (!leaving) return;
    const t = window.setTimeout(() => {
      setShown((s) => ({ ...s, list: s.list.filter((x) => !x.off) }));
    }, BEAM_OUT_MS);
    return () => {
      window.clearTimeout(t);
    };
  }, [leaving, want]);
  return (
    <>
      {shown.list.map(({ beam, off }) => (
        <span
          key={beamKey(beam)}
          aria-hidden="true"
          className={
            'board-beam board-beam-' +
            (beam.unit < 9 ? 'row' : beam.unit < 18 ? 'col' : 'box') +
            (beam.outline ? ' is-outline' : '') +
            (off ? ' is-off' : '')
          }
          style={beamStyle(beam)}
        />
      ))}
    </>
  );
}

/** The square a right number just went into, while it's still green. */
function useGlance(flash: BoardFlash | null | undefined): number | null {
  const id = flash?.kind === 'right' ? flash.id : null;
  const [seen, setSeen] = useState<{ id: number | null; over: boolean }>({ id, over: true });
  if (seen.id !== id) setSeen({ id, over: false });
  const long = !!flash?.sweep?.length;
  useEffect(() => {
    if (id === null) return;
    const t = window.setTimeout(
      () => {
        setSeen({ id, over: true });
      },
      long ? GLANCE_UNIT_MS : GLANCE_MS,
    );
    return () => {
      window.clearTimeout(t);
    };
  }, [id, long]);
  return flash && id !== null && seen.id === id && !seen.over ? flash.cell : null;
}

export function Board({
  values,
  given,
  notes,
  bigNotes = false,
  corner,
  center,
  wrong,
  marks,
  noteMarks,
  says,
  ghosts,
  awake,
  beams,
  overlay,
  behind,
  dim = false,
  selected = null,
  onSelect,
  onPress,
  onDigit,
  onErase,
  slide = false,
  highlightPeers = true,
  highlightSame = true,
  shapes = false,
  flash,
  clash,
  solved,
  label = 'Sudoku board',
  readOnly = false,
  ref,
  className,
  style,
}: BoardProps) {
  const cells = useRef<(HTMLElement | null)[]>([]);
  const [focusIdx, setFocusIdx] = useState(0);
  const stop = selected ?? focusIdx;

  // the feedback for a number just entered
  const flashId = flash?.id;
  useEffect(() => {
    if (!flash) return;
    const el = cells.current[flash.cell];
    if (flash.kind === 'wrong') {
      shake(el);
      return;
    }
    drop(el);
    if (flash.sweep?.length) hop(cells.current, [...new Set(flash.sweep)], flash.cell, 380);
    // only when a new flash arrives
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [flashId]);
  const glance = useGlance(flash);

  const selV = selected !== null ? (values[selected] ?? 0) : 0;
  const selWrong = selected !== null && !!wrong?.has(selected);
  // a number you tapped, or a right one that just landed: green, looking along its row, column and box
  const seen = clash ? null : (glance ?? (selV && !selWrong ? selected : null));
  const same = clash || !highlightSame ? 0 : selV && !selWrong ? selV : 0;
  const { eyes, green } = openEyes<Look>(
    [...(clash ? clash.by.map((cell) => ({ cell, at: clash.at })) : []), ...(awake ?? [])],
    solved ? 1 : 0,
  );
  const lines: readonly Beam[] = clash
    ? clash.by.map((j) => beamTo(j, clash.at))
    : (beams ?? (seen !== null && highlightPeers ? beamsOf(seen) : NO_BEAMS));

  const go = (j: number) => {
    setFocusIdx(j);
    onSelect?.(j);
    cells.current[j]?.focus();
  };

  // the finger slides: the square under it is the one picked
  const finger = useRef<number | null>(null);
  const onPointerDown = (e: PointerEvent) => {
    const at = (e.target as HTMLElement).closest<HTMLElement>('.board-cell')?.dataset.i;
    finger.current = slide && e.button === 0 && at !== undefined ? Number(at) : null;
  };
  const onPointerMove = (e: PointerEvent) => {
    if (finger.current === null || !e.buttons) return;
    const el = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>('.board-cell');
    const i = el && e.currentTarget.contains(el) ? Number(el.dataset.i) : finger.current;
    if (i === finger.current) return;
    finger.current = i;
    setFocusIdx(i);
    onSelect?.(i);
  };
  const lift = () => {
    finger.current = null;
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

  const hasNotes = (i: number) => !values[i] && !!(notes?.[i]?.length || corner?.[i]?.length || center?.[i]?.length);
  /** a raised square rises less with notes beside it, so it never covers one */
  const crowded = (i: number) =>
    [-1, 0, 1].some((r) =>
      [-1, 0, 1].some((c) => {
        const x = colOf(i) + c,
          y = rowOf(i) + r;
        return x >= 0 && x < 9 && y >= 0 && y < 9 && hasNotes(y * 9 + x);
      }),
    );

  const items: ReactNode[] = [];
  for (let r = 0; r < 9; r++) {
    const row: ReactNode[] = [];
    for (let c = 0; c < 9; c++) {
      const i = r * 9 + c;
      const v = values[i] ?? 0;
      const raw = marks?.[i];
      const ms: readonly CellMark[] = raw === undefined ? EMPTY : typeof raw === 'string' ? [raw] : raw;
      const isWrong = v > 0 && !!wrong?.has(i);
      const at = v ? eyes.get(i) : undefined;
      const proves = at !== undefined || (v > 0 && green.has(i));
      const st: CellState = {
        value: v,
        given: !!given[i],
        wrong: isWrong,
        notes: v ? [] : cleanDigits(notes?.[i]),
        corner: v ? [] : cleanDigits(corner?.[i]),
        center: v ? [] : cleanDigits(center?.[i]),
        marks: proves && !ms.includes('proof') ? [...ms, 'proof'] : ms,
      };
      if (says) st.say = says[i] ?? '';
      const nm = noteMarks?.[i];
      const ghost = v ? 0 : (ghosts?.[i] ?? 0);
      if (ghost) st.ghost = ghost;
      if (nm) {
        const erase = DIGITS.filter((d) => nm[d] === 'red' || nm[d] === 'marked' || nm[d] === 'cut');
        if (erase.length) st.erase = erase;
        const linked = DIGITS.filter((d) => nm[d] === 'link');
        if (linked.length) st.linked = linked;
      }
      const picked = i === selected;
      const k = ['board-cell' + cellEdge(i)];
      if (v) k.push(st.given ? 'is-given' : 'is-user');
      if (isWrong) k.push('is-wrong');
      if (picked) k.push('is-sel');
      if ((picked && !v) || ms.includes('open')) k.push('is-open');
      else if (highlightPeers && !clash && selected !== null && !selV && sees(i, selected)) k.push('is-peer');
      if (same && v === same && !picked && i !== seen && !isWrong) k.push('is-same');
      if (at !== undefined) k.push('is-awake', ...(!bigNotes && crowded(i) ? ['is-low'] : []));
      else if (proves || ms.includes('proof') || i === seen) k.push('is-lit');
      if (solved) k.push(i === solved.last ? 'is-last' : v === solved.star ? 'is-star' : 'is-done');
      for (const m of ms) k.push(`m-${m}`);
      if (ghost) k.push('has-ghost');

      const noteClass = (d: number) => {
        const m = nm?.[d] ?? (same === d ? 'seen' : undefined);
        return m ? `n-${m}` : undefined;
      };
      let inner: ReactNode = null;
      if (v)
        inner = (
          <span className="board-digit">
            {v}
            {at !== undefined ? <Eyes d={v} look={at === 'around' ? at : lookTo(i, at)} /> : null}
            {solved?.last === i ? <ClosedEyes d={v} mood="happy" /> : null}
          </span>
        );
      else if (ghost) inner = <span className="board-digit board-ghost">{ghost}</span>;
      else if (st.corner.length || st.center.length)
        inner = <CornerCenterNotes corner={st.corner} center={st.center} classOf={noteClass} />;
      else if (bigNotes) inner = st.notes[0] ? <BigNote d={st.notes[0]} classOf={noteClass} /> : null;
      else if (st.notes.length || nm)
        inner = <FullNotes has={(d) => st.notes.includes(d) || nm?.[d] === 'missing'} classOf={noteClass} />;
      if (shapes && (isWrong || ms.includes('right')))
        inner = (
          <>
            {inner}
            <i className="board-shape" aria-hidden="true" />
          </>
        );

      const cell = {
        ref: (el: HTMLElement | null) => {
          cells.current[i] = el;
        },
        className: k.join(' '),
        'data-i': i,
        style: solved
          ? ({ ...cellPlace(i), '--far': Math.hypot(r - rowOf(solved.last), c - colOf(solved.last)) } as CSSProperties)
          : cellPlace(i),
      };
      row.push(
        readOnly ? (
          <span key={i} {...cell}>
            {inner}
          </span>
        ) : (
          <button
            key={i}
            type="button"
            {...cell}
            role="gridcell"
            tabIndex={i === stop ? 0 : -1}
            aria-label={cellLabel(i, st)}
            aria-selected={picked}
            onClick={() => {
              setFocusIdx(i);
              onSelect?.(i);
              onPress?.(i);
            }}
          >
            {inner}
          </button>
        ),
      );
    }
    items.push(
      <div key={r} className="board-row" role={readOnly ? undefined : 'row'}>
        {row}
      </div>,
    );
  }

  const cls =
    'board' +
    (readOnly ? ' board-readonly' : '') +
    (slide ? ' board-slide' : '') +
    (dim ? ' board-dim' : '') +
    (behind ? ' board-has-behind' : '') +
    (solved ? ' board-solved' : '') +
    (className ? ' ' + className : '');
  const all = (
    <>
      <BoardBoxes />
      <Beams beams={lines} />
      {items}
      {behind}
      {overlay}
    </>
  );
  if (readOnly)
    return (
      <div ref={ref} className={cls} role="img" aria-label={label} style={style}>
        {all}
      </div>
    );
  return (
    <div
      ref={ref}
      className={cls}
      role="grid"
      aria-label={label}
      onKeyDown={onKeyDown}
      {...(slide ? { onPointerDown, onPointerMove, onPointerUp: lift, onPointerCancel: lift } : {})}
      style={style}
    >
      {all}
    </div>
  );
}
