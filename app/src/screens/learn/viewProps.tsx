// The engine's lesson board views (Watch frames, warm-up, Practice and Spot questions) as the kit Board's props:
// areas tint (D-screens), key squares sun, answers yellow-ringed, ruled out grey, notes to erase red and circled,
// Coloring's two colors, strong links as a blue badge on each linked note joined by a line. The engine decides what's
// marked; this only maps it.
import { units, values, type CellDigit } from '../../engine';
import type { BoardProps } from '../../ui/board/Board';
import type { CellMark, NoteMark } from '../../ui/board/boardLogic';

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

  const only = v.only ?? 0;
  const notes = v.m.map((mask, i) =>
    v.b[i] || v.corner || v.center ? [] : values(mask).filter((d) => !only || d === only),
  );
  const ghosts: Partial<Record<number, number>> = {};
  if (v.ghost) ghosts[v.ghost[0]] = v.ghost[1];
  for (const [i, d] of v.ghosts ?? []) ghosts[i] = d;

  return {
    values: v.b,
    given: v.given.map((g) => g > 0),
    notes,
    ...(v.corner ? { corner: v.corner.map((x, i) => (v.b[i] ? [] : values(x))) } : {}),
    ...(v.center ? { center: v.center.map((x, i) => (v.b[i] ? [] : values(x))) } : {}),
    marks,
    noteMarks,
    ghosts,
    selected: v.active >= 0 ? v.active : null,
    dim: !!v.dim,
    overlay: overlay({ links: v.links, chains: v.chains ?? [], outline: v.outline }),
    highlightPeers: false,
    highlightSame: false,
  };
}

const rowOf = (i: number) => Math.floor(i / 9);
const colOf = (i: number) => i % 9;
/** Where digit d's note sits in square i, in board units (0-9): the notes grid is the square less 1px a side. */
const notePt = (i: number, d: number): [number, number] => [
  colOf(i) + 0.025 + (0.95 * (((d - 1) % 3) + 0.5)) / 3,
  rowOf(i) + 0.025 + (0.95 * (Math.floor((d - 1) / 3) + 0.5)) / 3,
];
/** A link badge's radius, in board units (half a note slot), and a hair of air. */
const BADGE_R = 0.95 / 6 + 0.02;

function overlay({
  links,
  chains,
  outline,
}: {
  links: readonly CellDigit[];
  chains: readonly (readonly [number, number, number, string?])[];
  outline: readonly number[];
}) {
  if (!links.length && !chains.length && !outline.length) return null;
  return (
    <svg className="board-overlay lesson-overlay" viewBox="0 0 9 9" aria-hidden="true" preserveAspectRatio="none">
      {[...new Set(outline)].map((u) => {
        const cs = units[u];
        if (!cs) return null;
        const x = Math.min(...cs.map(colOf)),
          y = Math.min(...cs.map(rowOf));
        // on the grid lines, so it never runs over a note; pulled in at the board's edge so the frame doesn't hide it
        const x1 = Math.max(x, 0.04),
          y1 = Math.max(y, 0.04),
          x2 = Math.min(Math.max(...cs.map(colOf)) + 1, 8.96),
          y2 = Math.min(Math.max(...cs.map(rowOf)) + 1, 8.96);
        return <rect key={`u${u}`} className="lesson-band" x={x1} y={y1} width={x2 - x1} height={y2 - y1} rx={0.12} />;
      })}
      {links.map(([a, b], k) => {
        const dx = colOf(b) - colOf(a),
          dy = rowOf(b) - rowOf(a),
          len = Math.hypot(dx, dy) || 1;
        const ox = (0.3 * dx) / len,
          oy = (0.3 * dy) / len;
        return (
          <line
            key={`l${k}`}
            className="lesson-link"
            x1={colOf(a) + 0.5 + ox}
            y1={rowOf(a) + 0.5 + oy}
            x2={colOf(b) + 0.5 - ox}
            y2={rowOf(b) + 0.5 - oy}
          />
        );
      })}
      {chains.map(([a, b, d], k) => {
        const [x1, y1] = notePt(a, d),
          [x2, y2] = notePt(b, d);
        // the line runs badge edge to badge edge, never over either note (D1)
        const len = Math.hypot(x2 - x1, y2 - y1) || 1;
        const ux = ((x2 - x1) / len) * BADGE_R,
          uy = ((y2 - y1) / len) * BADGE_R;
        return <line key={`c${k}`} className="lesson-chain" x1={x1 + ux} y1={y1 + uy} x2={x2 - ux} y2={y2 - uy} />;
      })}
    </svg>
  );
}
