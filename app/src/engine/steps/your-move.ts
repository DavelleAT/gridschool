// "Your move": the step where the learner taps the squares, just before the lesson shows them. A wrong tap says why that
// square isn't one, worked out from the board: the first reason below that's true of it and that the step has words for.
// steps.test.ts checks every square of the board against the solver.
import { bit, peers } from '../solver';
import { boardOf, notePairs, type StepLesson, type WatchStep } from './format';

/** Why a square isn't one to tap.
 *  - number: it has its number already
 *  - placed: the number that has just gone in
 *  - pattern: one of the pattern's own squares
 *  - no-note: nothing in its notes that could go (or the number that goes in isn't there)
 *  - one: it sees only one of the two squares, or of the two colors, that rule a number out
 *  - outside: it's in none of the rows, columns or boxes the move is about, or it sees neither of the two */
export type Reason = 'number' | 'placed' | 'pattern' | 'no-note' | 'one' | 'outside';

export interface YourMove {
  /** Tap every square that loses a note: the notes, as in `cut`. */
  cut?: WatchStep['cut'];
  /** Or tap the one square the lesson's number goes in. */
  put?: number;
  /** Or find the pattern: tap each of these squares, which have these numbers in their notes. Nothing is erased. */
  find?: Readonly<Partial<Record<number, readonly number[]>>>;
  /** The pattern's own squares: they keep their notes. */
  pattern?: readonly number[];
  /** What rules the notes out: seeing both of these two squares, or a square of each of these two colors. Without it,
   *  being in one of the step's lines (`beams`). */
  both?: readonly [number, number] | readonly [readonly number[], readonly number[]];
  /** What a wrong tap says. `number` and `no-note` have words of their own when these leave them out. */
  no: Partial<Record<Reason, string>>;
  /** What it says once every square is tapped, and what the step then draws over what it had. */
  right: string;
  then?: Partial<WatchStep>;
}

/** What's been tapped: the right squares, and the last wrong one (-1 for none). */
export interface Taps {
  did: readonly number[];
  no: number;
}
export const NO_TAPS: Taps = { did: [], no: -1 };

/** The notes the taps are about, as [square, number] pairs: the ones to take out, or the ones to find. */
const asked = (lesson: StepLesson, step: WatchStep) =>
  notePairs(step.yours?.cut ?? step.yours?.find, boardOf(lesson, step).n);

/** The squares to tap. */
export const yourSquares = (lesson: StepLesson, step: WatchStep): number[] =>
  step.yours?.put === undefined ? [...new Set(asked(lesson, step).map(([i]) => i))] : [step.yours.put];

/** Every square of these lines, each named by a square in it. */
const inLines = (step: WatchStep, i: number): boolean =>
  (step.beams ?? []).some(([from, line]) =>
    line === 'box'
      ? Math.floor(from / 27) === Math.floor(i / 27) && Math.floor((from % 9) / 3) === Math.floor((i % 9) / 3)
      : line.startsWith('r')
        ? Math.floor(from / 9) === Math.floor(i / 9)
        : from % 9 === i % 9,
  );

/** Why square `i` isn't one to tap, and the words for it; null for a square that is. */
export function wrongTap(lesson: StepLesson, step: WatchStep, i: number): { why: Reason; p: string } | null {
  const yours = step.yours;
  if (!yours || yourSquares(lesson, step).includes(i)) return null;
  const { g, m, n } = boardOf(lesson, step);
  const numbers = yours.put === undefined ? asked(lesson, step).map(([, d]) => d) : [n];
  const seen = yours.both?.filter((js) => [js].flat().some((j) => peers[i]?.includes(j))).length;
  const true_: Record<Reason, boolean> = {
    number: !!g[i],
    placed: !!step.put?.[i],
    pattern: !!yours.pattern?.includes(i),
    'no-note': !numbers.some((d) => (m?.[i] ?? 0) & bit(d)),
    one: seen === 1,
    outside: seen === undefined ? !inLines(step, i) : seen === 0,
  };
  const words: YourMove['no'] = {
    number: 'This square has its number already.',
    ...(n ? { 'no-note': `This square has no ${String(n)} in its notes.` } : {}),
    ...yours.no,
  };
  // where there's a square to find, "look in the column" comes before what's in the square's notes
  const order: Reason[] = yours.cut
    ? ['number', 'placed', 'pattern', 'no-note', 'one', 'outside']
    : ['number', 'placed', 'pattern', 'outside', 'no-note'];
  for (const why of order) {
    const p = words[why];
    if (true_[why] && p) return { why, p };
  }
  throw new Error(`${step.id}: no reason for square ${String(i)}`);
}

/** The step as it is after these taps: its words, and what the board shows. */
export function yourStep(lesson: StepLesson, step: WatchStep, { did, no }: Taps): { step: WatchStep; over: boolean } {
  const yours = step.yours;
  if (!yours) return { step, over: true };
  const over = yourSquares(lesson, step).every((i) => did.includes(i));
  const notes: Record<number, number[]> = {};
  for (const [i, d] of asked(lesson, step)) if (did.includes(i)) (notes[i] ??= []).push(d);
  const drawn = yours.cut ? { cut: notes } : yours.find ? { open: did, hi: notes } : {};
  const now = did.length ? { ...step, ...drawn } : step;
  if (over) return { step: { ...now, ...yours.then, id: `${step.id}-right`, h: 'Right.', p: yours.right }, over };
  const wrong = no < 0 ? null : wrongTap(lesson, step, no);
  return { step: wrong ? { ...now, id: `${step.id}-${wrong.why}`, p: wrong.p } : now, over };
}

/** Everything a step can say, to size its words by: the question, each reason and the last line. */
export function sayings(lesson: StepLesson, step: WatchStep): WatchStep[] {
  if (!step.yours) return [step];
  const told = new Map<string, WatchStep>();
  for (let i = 0; i < 81; i++) {
    const wrong = wrongTap(lesson, step, i);
    if (wrong) told.set(wrong.why, yourStep(lesson, step, { did: [], no: i }).step);
  }
  return [step, ...told.values(), yourStep(lesson, step, { did: yourSquares(lesson, step), no: -1 }).step];
}
