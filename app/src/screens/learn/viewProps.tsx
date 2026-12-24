// The engine's lesson board views (Watch frames, warm-up, Practice and Spot questions) as the kit Board's props:
// areas tint, key squares pink, answers yellow-ringed, ruled out grey, notes to erase red and circled,
// Coloring's two colors, strong links as a blue badge on each linked note joined by a line. The engine decides what's
// marked; this only maps it.
import { units, values, type CellDigit } from '../../engine';
import type { BoardProps } from '../../ui/board/Board';
import { BADGE_R, apart, clearSegments, notePt, type CellMark, type NoteMark } from '../../ui/board/boardLogic';

type Many<T> = Iterable<T> | null | undefined;

/** The fields both view shapes share (sets in a question view, arrays in a Watch frame). */
export interface AnyView {
  b: readonly number[];
  m: readonly number[];
  given: readonly number[];
  corner: readonly number[] | null;
  center: readonly number[] | null;
  key: Many<number>;
  answer: Many<number>;
  picked: Many<number>;
  outline: readonly number[];
  links: readonly CellDigit[];
  clash?: readonly CellDigit[] | undefined;
  ruled: Many<number>;
  red: Many<string>;
  marked: Many<string>;
  bad: Many<number>;
  miss: Many<number>;
  badNotes: Many<string>;
  ghost: CellDigit | null;
  active: number;
  shade: Many<number>;
  gone?: Many<string>;
  hiNotes?: Many<string> | null;
  missingNotes?: Many<string>;
  markNew?: Many<string>;
  markCut?: Many<string>;
  markBad?: Many<string>;
  markMissing?: Many<string>;
  ghosts?: readonly CellDigit[] | null;
  chains?: readonly (readonly [number, number, number, string?])[];
  roles?: Iterable<readonly [number, string]> | null;
  only?: number;
  dim?: boolean;
  cutDone?: boolean;
}

const ROLE_MARK: Record<string, CellMark> = {
  cblue: 'blue',
  corange: 'orange',
  pivot: 'key',
  knot: 'key',
  link: 'key',
  bwing: 'blue',
  floor: 'blue',
  roof: 'orange',
  end: 'orange',
  boxn: 'shade',
};

export function viewProps(v: AnyView): Omit<BoardProps, 'onSelect' | 'onDigit' | 'onErase'> {
  const marks: Partial<Record<number, CellMark[]>> = {};
  const add = (i: number, m: CellMark) => {
    const list = (marks[i] ??= []);
    if (!list.includes(m)) list.push(m);
  };
  const noteMarks: Partial<Record<number, Partial<Record<number, NoteMark>>>> = {};
  const note = (id: string, m: NoteMark) => {
    const [i, d] = id.split(':').map(Number);
    if (i === undefined || d === undefined || Number.isNaN(i) || Number.isNaN(d)) return;
    (noteMarks[i] ??= {})[d] = m;
  };
  for (const u of v.outline) for (const i of units[u] ?? []) add(i, 'area');
  for (const i of v.shade ?? []) add(i, 'shade');
  for (const i of v.ruled ?? []) add(i, 'ruledout');
  for (const [i, r] of v.roles ?? []) {
    const m = ROLE_MARK[r];
    if (m) add(i, m);
  }
  for (const i of v.key ?? []) add(i, 'key');
  for (const i of v.picked ?? []) add(i, 'picked');
  for (const i of v.answer ?? []) add(i, 'answer');
  for (const i of v.miss ?? []) add(i, 'miss');
  for (const i of v.bad ?? []) add(i, 'bad');
  for (const id of v.gone ?? []) note(id, 'gone');
  for (const id of v.hiNotes ?? []) note(id, 'hi');
  for (const id of v.markNew ?? []) note(id, 'new');
  for (const id of v.red ?? []) note(id, v.cutDone ? 'gone' : 'red');
  for (const id of v.markCut ?? []) note(id, 'red');
  for (const id of v.marked ?? []) note(id, 'marked');
  for (const id of v.badNotes ?? []) note(id, 'bad');
  for (const id of v.markBad ?? []) note(id, 'bad');
  for (const id of v.missingNotes ?? []) note(id, 'missing');
  for (const id of v.markMissing ?? []) note(id, 'missing');
  // a strong link's two notes wear the badge; their squares lose the key fill, so one note never carries a fill, a
  // badge and a line at once (D1)
  for (const [a, b, d] of v.chains ?? []) {
    for (const i of [a, b]) {
      note(`${String(i)}:${String(d)}`, 'link');
      const list = marks[i];
      if (list) marks[i] = list.filter((m) => m !== 'key');
    }
  }

  // a wrong try's clash shows as Play shows it, the one way everywhere (D1): the number tried, struck in its square, and
  // the numbers it repeats looking at it along the lines they share. [cause, wrong square]; a clash at another square
  // (rare) keeps the lesson's own line.
  const sq = v.clash?.[0]?.[1];
  const causes = (v.clash ?? []).flatMap(([cause, at]) => (at === sq && cause !== at && v.b[cause] ? [cause] : []));
  let shown = v.b;
  let wrong: Set<number> | undefined;
  let clash: { at: number; by: number[] } | null = null;
  if (sq !== undefined && causes[0] !== undefined) {
    const d = v.b[causes[0]] ?? 0;
    if (!v.b[sq]) shown = v.b.map((x, i) => (i === sq ? d : x));
    wrong = new Set([sq]);
    clash = { at: sq, by: [...new Set(causes)].sort((a, b) => apart(a, sq) - apart(b, sq)) };
    for (const cause of causes) {
      const c = marks[cause];
      if (c) marks[cause] = c.filter((m) => m !== 'key');
    }
    // Play's wrong square, not the pick's pink
    const w = marks[sq];
    if (w) marks[sq] = w.filter((m) => m !== 'bad' && m !== 'picked');
  }

  const only = v.only ?? 0;
  const notes = v.m.map((mask, i) =>
    v.b[i] || v.corner || v.center ? [] : values(mask).filter((d) => !only || d === only),
  );
  const ghosts: Partial<Record<number, number>> = {};
  if (v.ghost) ghosts[v.ghost[0]] = v.ghost[1];
  for (const [i, d] of v.ghosts ?? []) ghosts[i] = d;

  return {
    values: shown,
    given: v.given.map((g) => g > 0),
    ...(wrong ? { wrong } : {}),
    clash,
    notes,
    ...(v.corner ? { corner: v.corner.map((x, i) => (v.b[i] ? [] : values(x))) } : {}),
    ...(v.center ? { center: v.center.map((x, i) => (v.b[i] ? [] : values(x))) } : {}),
    marks,
    noteMarks,
    ghosts,
    selected: v.active >= 0 ? v.active : null,
    dim: !!v.dim,
    overlay: overlay({
      links: v.links,
      clash: clash ? (v.clash ?? []).filter(([, at]) => at !== sq) : (v.clash ?? []),
      chains: v.chains ?? [],
      outline: v.outline,
      // a number a step tries out is in the way too: its square shows it in place of its notes
      filled: v.b.map((x, i) => x || (ghosts[i] ?? 0)),
      notes,
    }),
    highlightPeers: false,
    highlightSame: false,
  };
}

const rowOf = (i: number) => Math.floor(i / 9);
const colOf = (i: number) => i % 9;
/** Half the width and height of a square's number, with a little air, in board units; the shortest piece of a
 * broken line worth drawing. */
const DIGIT_W = 0.26,
  DIGIT_H = 0.34;
const MIN_PIECE = 0.2;

/** Pulled in at the board's edge, so the frame doesn't hide a line drawn on it. */
const edge = (x: number) => Math.min(Math.max(x, 0.04), 8.96);

/** The outline of a set of squares: each square side with no square of the set beyond it, as one path (D14). */
export function unionOutline(cells: ReadonlySet<number>): string {
  const segs: string[] = [];
  const has = (r: number, c: number) => r >= 0 && r < 9 && c >= 0 && c < 9 && cells.has(r * 9 + c);
  for (const i of cells) {
    const r = rowOf(i),
      c = colOf(i);
    const [x0, x1, y0, y1] = [edge(c), edge(c + 1), edge(r), edge(r + 1)];
    if (!has(r - 1, c)) segs.push(`M${String(x0)} ${String(y0)}H${String(x1)}`);
    if (!has(r + 1, c)) segs.push(`M${String(x0)} ${String(y1)}H${String(x1)}`);
    if (!has(r, c - 1)) segs.push(`M${String(x0)} ${String(y0)}V${String(y1)}`);
    if (!has(r, c + 1)) segs.push(`M${String(x1)} ${String(y0)}V${String(y1)}`);
  }
  return segs.join('');
}

/**
 * A "sees" line from a digit to the area it rules out, broken at every number and note it passes, so nothing looks
 * crossed out (D14, D9). It starts at its own number, as Play's clash line does, and ends at the area's square; a
 * piece under half a square between two things in the way is left out, so side-by-side numbers show no stub. Any
 * direction; the pieces in board units.
 */
export function seesSegments(
  a: number,
  b: number,
  filled: readonly number[],
  notes: readonly (readonly number[])[] = [],
): [number, number, number, number][] {
  const x1 = colOf(a) + 0.5,
    y1 = rowOf(a) + 0.5;
  // what's in the way, each as a box round it (centre, half sizes): the numbers between, and every note
  const boxes: [number, number, number, number][] = [];
  for (let i = 0; i < 81; i++) {
    if (i === a) continue;
    if (filled[i]) {
      // a number keeps the clash line's clearance, a little wider than a chain's
      if (i !== b) boxes.push([colOf(i) + 0.5, rowOf(i) + 0.5, 0.32, 0.32]);
    } else for (const n of notes[i] ?? []) boxes.push([...notePt(i, n), BADGE_R, BADGE_R]);
  }
  return clearSegments([x1, y1], [colOf(b) + 0.5, rowOf(b) + 0.5], boxes, {
    startGap: 0.3,
    endGap: 0.3,
    minEdge: 0.05,
    minMiddle: 0.5,
  });
}

/**
 * A strong link's line, note d in square a to note d in square b: from badge edge to badge edge, broken wherever it
 * would cross a number or another note on the way, so nothing it passes looks struck through (review2 #3). The
 * pieces in board units; one under a fifth of a square is left out.
 */
export function chainSegments(
  a: number,
  b: number,
  d: number,
  filled: readonly number[],
  notes: readonly (readonly number[])[],
  { digitWidth = DIGIT_W, minPiece = MIN_PIECE } = {},
): [number, number, number, number][] {
  const [x1, y1] = notePt(a, d),
    [x2, y2] = notePt(b, d);
  // what's in the way: each filled square's number, and every other note, as a box round it (centre, half sizes)
  const boxes: [number, number, number, number][] = [];
  for (let i = 0; i < 81; i++) {
    if (filled[i]) boxes.push([colOf(i) + 0.5, rowOf(i) + 0.5, digitWidth, DIGIT_H]);
    else
      for (const n of notes[i] ?? [])
        if (!(n === d && (i === a || i === b))) boxes.push([...notePt(i, n), BADGE_R, BADGE_R]);
  }
  return clearSegments([x1, y1], [x2, y2], boxes, {
    startGap: BADGE_R,
    endGap: BADGE_R,
    minEdge: minPiece,
    minMiddle: minPiece,
  });
}

function overlay({
  links,
  clash,
  chains,
  outline,
  filled,
  notes,
}: {
  links: readonly CellDigit[];
  clash: readonly CellDigit[];
  chains: readonly (readonly [number, number, number, string?])[];
  outline: readonly number[];
  filled: readonly number[];
  notes: readonly (readonly number[])[];
}) {
  if (!links.length && !clash.length && !chains.length && !outline.length) return null;
  const areas = [...new Set(outline)];
  // areas that share squares (a square's row, column and box) are one shaded shape with one outline, not three
  // stacked frames (D14); areas apart keep their own rounded frames
  const cellsOf = (u: number) => units[u] ?? [];
  const overlaps = areas.some((u, k) => areas.slice(k + 1).some((w) => cellsOf(u).some((i) => cellsOf(w).includes(i))));
  return (
    <svg className="board-overlay lesson-overlay" viewBox="0 0 9 9" aria-hidden="true" preserveAspectRatio="none">
      {overlaps ? (
        <path className="lesson-band lesson-band-union" d={unionOutline(new Set(areas.flatMap(cellsOf)))} />
      ) : null}
      {(overlaps ? [] : areas).map((u) => {
        const cs = units[u];
        if (!cs) return null;
        const x = Math.min(...cs.map(colOf)),
          y = Math.min(...cs.map(rowOf));
        // on the grid lines, so it never runs over a note; pulled in at the board's edge so the frame doesn't hide it
        const x1 = edge(x),
          y1 = edge(y),
          x2 = edge(Math.max(...cs.map(colOf)) + 1),
          y2 = edge(Math.max(...cs.map(rowOf)) + 1);
        return <rect key={`u${u}`} className="lesson-band" x={x1} y={y1} width={x2 - x1} height={y2 - y1} rx={0.12} />;
      })}
      {/* the why in purple (look here); red only for a wrong try's conflict, so it never lingers as one */}
      {[
        ...links.map((l) => [l, 'lesson-link'] as const),
        ...clash.map((l) => [l, 'lesson-link lesson-clash'] as const),
      ].flatMap(([[a, b], cls], k) =>
        seesSegments(a, b, filled, notes).map(([x1, y1, x2, y2], j) => (
          <line key={`l${String(k)}-${String(j)}`} className={cls} x1={x1} y1={y1} x2={x2} y2={y2} />
        )),
      )}
      {chains.flatMap(([a, b, d], k) =>
        // badge edge to badge edge (D1), broken round any number or note on the way (review2 #3)
        chainSegments(a, b, d, filled, notes).map(([x1, y1, x2, y2], j) => (
          <line key={`c${String(k)}-${String(j)}`} className="lesson-chain" x1={x1} y1={y1} x2={x2} y2={y2} />
        )),
      )}
    </svg>
  );
}
