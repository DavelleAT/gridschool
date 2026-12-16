import { S } from './curriculum';
import { findTarget, spotTaps } from './prompts';
import { hash, unitsOfCell } from './words';
import { candidates, values, sameSet } from './solver';
import type { Position, Question } from './question';
// The areas a why question's hint outlines: the pattern's areas; for a naked single, its row, column and box (the
// reason is all three together).
export const whyFocus = (x: Position) =>
  x.t === S.NAKED_SINGLE && x.move ? unitsOfCell(x.move.put?.[0] ?? x.cell) : (x.facts?.focus ?? []);
// The one square the last hint marks: a square of the pattern for Find questions (never when the answer is one
// square, as that would be the answer), a square with a note to erase when the erases span more than one square, a
// square of the pattern on Order questions. Never on Place questions. Picked per board, so it stays put.
export function hintCell(task: Question) {
  const { kind, x, mode } = task,
    t = x.t,
    mv = x.move;
  if (!mv) return -1;
  const pick = (a: number[]) => (a.length ? a[hash(x.id + 'one') % a.length] : -1);
  if (kind === 'find' || (kind === 'spot' && spotTaps(t))) {
    const k = findTarget(t, mv);
    return k.length > 1
      ? pick(
          k.filter(
            (i) =>
              !(
                mode === 'learn' &&
                task.example === 0 &&
                (((t === S.XYWING || t === S.XYZWING) && i === x.facts?.pivot) ||
                  (t === S.WWING && x.facts?.ww?.wings.includes(i)))
              ),
          ),
        )
      : -1;
  }
  // a Place question's square is its answer (a naked single) or the whole find (a hidden single): never marked
  if (kind === 'place') return -1;
  // a square with a note to erase, unless they're all purple already (hidden groups erase inside the group), and never
  // when the erase is in one square: that square would be the answer
  if (kind === 'cut') {
    const sq = [...new Set(mv.cut.map((c) => c[0]))];
    return sq.length > 1 ? pick(sq.filter((i) => !mv.key.includes(i))) : -1;
  }
  if (kind === 'order') return pick(mv.key);
  return -1;
}
// The first purple square whose notes are wrong or missing (in board order), or -1 when they're all right.
export const notesMultiTarget = (task: Question) => {
  const m = candidates(task.x.b);
  return task.cells?.find((i) => !sameSet(task.notesBy?.[i] ?? new Set<number>(), values(m[i] ?? 0))) ?? -1;
};
export const cellUnits = (i: number) => [
  Math.floor(i / 9),
  9 + (i % 9),
  18 + Math.floor(i / 27) * 3 + Math.floor((i % 9) / 3),
];
