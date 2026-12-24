// What a lesson's own steps give the two pictures drawn from them: Mastered's replay (screens/learn/replayModel.ts) and
// Today's "Next up" board (screens/today/miniModel.ts). One entry for each step, with the pattern on its board and the
// notes it erases. A step's "say this were 1" isn't real, so nothing it crosses out counts.
import { bit, peers } from '../solver';
import type { CellDigit } from '../types';
import { boxOf, colOf, rowOf } from '../words';
import {
  boardOf,
  notePairs,
  whatIf,
  type LessonBeam,
  type LessonNumbers,
  type LessonPart,
  type StepLesson,
  type WatchStep,
} from './format';

/** What a square is in its pattern: the two sets of a chain, or a wing. */
export type PatternRole = 'circle' | 'diamond' | 'wing';

export interface StepPicture {
  id: string;
  part: LessonPart;
  /** The numbers on the board, and the ones it started with. */
  b: readonly number[];
  given: readonly number[];
  /** Notes, as the engine's masks; corner and center notes only in the lessons about them. */
  m: readonly number[];
  corner: readonly number[] | null;
  center: readonly number[] | null;
  /** The number the step places. */
  placed: CellDigit | null;
  /** The pattern's squares, the one square left, and the squares with a role. */
  key: readonly number[];
  answer: readonly number[];
  roles: readonly (readonly [square: number, role: PatternRole])[];
  /** Strong links, with the number they're on. */
  chains: readonly (readonly [number, number, number])[];
  /** Rows, columns and boxes looked along (0 to 26). */
  outline: readonly number[];
  /** From a number to the squares it rules out, and those squares. */
  links: readonly CellDigit[];
  ruled: readonly number[];
  /** "square:number": notes about to go, notes gone, green notes, and corner or center notes that go. */
  red: readonly string[];
  gone: readonly string[];
  hiNotes: readonly string[];
  markCut: readonly string[];
  /** The one number whose notes are showing. */
  only?: number;
}

const unitOf = ([i, line]: LessonBeam) =>
  line === 'box' ? boxOf(i) : line === 'row' || line === 'rrail' ? rowOf(i) : colOf(i);
const sees = (a: number, b: number) => !!peers[a]?.includes(b);
const inLine = (a: number, b: number) => rowOf(a) === rowOf(b) || colOf(a) === colOf(b);
const entries = (r: LessonNumbers | undefined): [number, number][] =>
  Object.entries(r ?? {}).map(([i, d]) => [Number(i), d ?? 0]);
const uniq = <T>(xs: Iterable<T>): T[] => [...new Set(xs)];
const id = ([i, d]: readonly [number, number]) => `${String(i)}:${String(d)}`;

/** Corner or center notes, as masks. */
const small = (notes: WatchStep['corner']) =>
  Array.from({ length: 81 }, (_, i) => (notes?.[i] ?? []).reduce<number>((x, d) => x | bit(d), 0));

export function picturesOf(lesson: StepLesson): StepPicture[] {
  // the lesson is about corner or center notes (one with full notes may show them in a step of its own)
  const own = !lesson.m && lesson.steps.some((s) => s.corner ?? s.center);
  // in a lesson with wings the pattern is green and outlined: a pink square is one that loses a note, or a look-alike
  const wings = !!lesson.green;
  // a number that's there in every step is part of the board (Elimination starts just after one went in)
  const always = entries(lesson.steps[0]?.put).filter(([i]) => lesson.steps.every((s) => s.put?.[i]));
  let dropped = -1;
  return lesson.steps.map((s): StepPicture => {
    const { g, m, n } = boardOf(lesson, s);
    if (s.drop !== undefined) dropped = s.drop;
    const given = [...g];
    for (const [i, d] of always) given[i] = d;
    // the number this step is about goes in last; any before it are on the board already
    const put = whatIf(lesson, s) ? [] : entries(s.put).filter(([i]) => !given[i]);
    const placed = put.find(([i]) => i === dropped) ?? put[0] ?? null;
    const b = [...given];
    for (const [i, d] of put) if (i !== placed?.[0]) b[i] = d;
    const on = (i: number) => !!b[i] || i === placed?.[0];
    // what a "say this were 1" rules out isn't erased
    const cut = whatIf(lesson, s) ? [] : notePairs(s.cut, n);
    // the numbers on the board that do the ruling out, and the squares each one sees
    const seers = uniq([...(s.lit ?? []), ...Object.keys(s.eyes ?? {}).map(Number)]).filter(on);
    const out = [...(s.out ?? []), ...(own ? cut.map(([i]) => i) : [])];
    const role = (r: PatternRole, squares: readonly number[] = []) => squares.map((i) => [i, r] as const);
    const pattern = [
      ...[...always, ...put].map(([i]) => i),
      ...(s.alone || wings ? [] : (s.open ?? [])),
      ...(s.ring ?? []),
    ];
    return {
      id: s.id,
      part: s.part,
      b,
      given,
      m: m ?? given.map(() => 0),
      corner: own ? small(s.corner) : null,
      center: own ? small(s.center) : null,
      placed,
      key: m ? uniq(pattern) : seers,
      answer: s.alone ? (s.open ?? []) : [],
      roles: [...role('circle', s.markA), ...role('diamond', s.markB), ...(wings ? role('wing', s.lit) : [])],
      chains: s.tie || s.markA ? (s.lines ?? []).map(([x, y]) => [x, y, s.hn ?? n] as const) : [],
      outline: uniq((s.beams ?? []).map(unitOf)),
      // a line along a row or column says it; a slanted one, across a box, is only for a square with no other
      links: seers.flatMap((i) =>
        out
          .filter((j) => sees(i, j) && (inLine(i, j) || !seers.some((k) => k !== i && inLine(k, j))))
          .map((j): CellDigit => [i, j]),
      ),
      ruled: s.out ?? [],
      red: s.pop || own ? [] : cut.map(id),
      gone: [...notePairs(s.gone, n), ...(s.pop && !own ? cut : [])].map(id),
      // the notes a pattern keeps: a hidden pair's own two numbers, the ends of a strong link
      hiNotes: notePairs(s.hi, s.hn ?? n).map(id),
      markCut: own ? cut.map(id) : [],
      ...(typeof s.solo === 'number' ? { only: s.solo } : {}),
    };
  });
}
