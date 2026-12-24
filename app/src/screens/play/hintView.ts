// How a hint looks on the board. The engine says what to show (game.marks) and what the move is (game.shown); this
// turns it into beams, green numbers, the square that's left and struck notes. Nothing here decides a hint.
//  - Hint: the row, column or box to look in, in green.
//  - Where?: the same, outlined ("(outlined)" in the words).
//  - Show me, a number: the numbers that prove it, looking at the squares they rule out, and the one square left.
//  - Show me, a pattern: its squares in green on their outlined lines, and the notes it takes out, struck
//    ("(crossed out)"). Simple Coloring's two sets are green circles and pink diamonds.
import { S, facts, logicalNotes, units, type Move, type PlayGame } from '../../engine';
import {
  apart,
  beamTo,
  lineOf,
  sees,
  unitOf,
  type Beam,
  type CellMark,
  type NoteMark,
  type Seer,
} from '../../ui/board/boardLogic';

export interface HintView {
  awake: Seer[];
  beams: Beam[];
  marks: Partial<Record<number, CellMark[]>>;
  noteMarks: Partial<Record<number, Partial<Record<number, NoteMark>>>>;
}

/** The numbers that prove `n` goes in square `i`, each looking at the square it rules out (or at `i`), nearest first. */
export function proofOf(b: readonly number[], mv: Move, unit: number | undefined): Seer[] {
  if (!mv.put) return [];
  const [i, n] = mv.put;
  const near = (x: number, y: number) => apart(x, i) - apart(y, i);
  if (mv.t === S.NAKED_SINGLE)
    // one of each other number, the nearest that sees it
    return [1, 2, 3, 4, 5, 6, 7, 8, 9]
      .flatMap((d) =>
        d === n
          ? []
          : b
              .flatMap((v, j) => (v === d && sees(i, j) ? [j] : []))
              .sort(near)
              .slice(0, 1),
      )
      .sort(near)
      .map((cell) => ({ cell, at: i }));
  // the fewest n's that between them see every other empty square of the row, column or box
  let left = (units[unit ?? -1] ?? []).filter((j) => j !== i && !b[j]);
  const all = b.flatMap((v, j) => (v === n ? [j] : [])).sort(near);
  const out: Seer[] = [];
  while (left.length) {
    const covers = (j: number) => left.filter((k) => sees(j, k)).length;
    const best = all.reduce((a, j) => (covers(j) > covers(a) ? j : a), all[0] ?? -1);
    const at = left.filter((k) => best >= 0 && sees(best, k)).sort((x, y) => apart(x, best) - apart(y, best))[0];
    if (at === undefined) break;
    out.push({ cell: best, at });
    left = left.filter((k) => !sees(best, k));
  }
  return out.sort((x, y) => near(x.cell, y.cell));
}

const blank = (): HintView => ({ awake: [], beams: [], marks: {}, noteMarks: {} });
const outlined = (units: readonly number[]): Beam[] => units.map((unit) => ({ unit, outline: true }));

/** Where to look: the rows, columns and boxes, outlined. */
export const whereView = (outline: readonly number[]): HintView => ({ ...blank(), beams: outlined(outline) });

/** A move, shown: a number with what proves it, or a pattern with the notes it takes out. `b` and `notes` are the board
 *  it's played on. */
export function moveView(
  b: readonly number[],
  notes: readonly number[],
  mv: Move,
  { key, outline = [] }: { key: readonly number[]; outline?: readonly number[] | undefined },
): HintView {
  const view = blank();
  const quiet = (keep: ReadonlySet<number>) => {
    b.forEach((v, i) => {
      if (v && !keep.has(i)) view.marks[i] = ['quiet'];
    });
  };
  if (mv.put) {
    view.awake = proofOf(b, mv, outline[0]);
    const drawn = new Set<number>();
    view.beams = view.awake.flatMap(({ cell, at }, k) => {
      const beam = beamTo(cell, at, k * 0.12);
      // squares along one line are looked along once
      const u = unitOf(cell, lineOf(cell, at));
      if (drawn.has(u)) return [];
      drawn.add(u);
      return [beam];
    });
    quiet(new Set(view.awake.map((s) => s.cell)));
    view.marks[mv.put[0]] = ['alone'];
    return view;
  }
  quiet(new Set());
  view.beams = outlined(outline);
  const sets = mv.t === S.COLORING ? facts(mv, [...b], [...notes]).colour?.side : undefined;
  for (const i of key) view.marks[i] = [sets ? (sets.get(i) ? 'diamond' : 'circle') : 'proof'];
  for (const [i, d] of mv.cut) (view.noteMarks[i] ??= {})[d] = 'cut';
  return view;
}

/** The board while a hint is up, or null. */
export function hintView(g: PlayGame): HintView | null {
  const M = g.marks as { tint?: number[]; outline?: number[]; key?: number[]; red?: string[] };
  if (g.data.finished) return null;
  if (M.tint?.length) return { ...blank(), beams: M.tint.map((unit) => ({ unit })) };
  if (!M.key) return M.outline?.length ? whereView(M.outline) : null;
  return g.shown ? moveView(g.data.b, logicalNotes(g), g.shown, { key: M.key, outline: M.outline }) : null;
}
