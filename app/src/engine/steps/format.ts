// A lesson's steps, as data. This is the one source for every lesson (README.md says how): the
// words, the board of every step, and what Mastered and Today draw all come from the lesson's own file. The fields are
// the ones in DESIGN.md, section 8, with the same names, so a step from the approved mock can be pasted in.
//
// Squares are 0 to 80, row by row. Notes are the engine's masks (bit). Words mark what the board marks:
//   {open|corners}  a pink word for pink squares      {beam|row 2}     pale green, for a line that's looked along
//   {line|column}   outlined, for an outlined line    {lit|wings}      green, for green squares
//   {circle|...} and {diamond|...}  the two sets of a chain            <b>sees</b>  a new word, where it's explained
import type { CellDigit } from '../types';
import type { YourMove } from './your-move';

/** Which part of the lesson a step is in: the markers at the top are grouped by it. */
export type LessonPart = 'what' | 'why' | 'careful' | 'more' | 'tip' | 'short';
/** The part's name, for a screen reader. */
export const PART_NAMES: Record<LessonPart, string> = {
  what: 'What it is',
  why: 'Why it works',
  careful: 'Careful',
  more: 'More examples',
  tip: 'Tip',
  short: 'In short',
};

/** A row, column or box, by a square in it: filled ('row', 'col', 'box'), growing out from that square, or outlined
 *  ('rrail' a row, 'crail' a column). Then a delay in seconds. */
export type LessonBeam = readonly [square: number, line: 'row' | 'col' | 'box' | 'rrail' | 'crail', delay?: number];
/** Notes: a list of squares (then it's the lesson's number in each), or numbers square by square. */
export type LessonNotes = readonly number[] | Readonly<Partial<Record<number, readonly number[]>>>;
/** Numbers, square by square. */
export type LessonNumbers = Readonly<Partial<Record<number, number>>>;

export interface LessonBoard {
  /** 81 numbers, 0 for empty (use `grid`). */
  g: readonly number[];
  /** Notes, as the engine's masks. */
  m?: readonly number[];
  /** The number the lesson is about. */
  n?: number;
}

export interface LessonPush {
  /** The numbers that move together, each by its two squares: where it is the first way, then the second. The two are in
   *  one row or one column, and the number is pushed along it. The arrow is on the first number until another is pushed. */
  ends: readonly (readonly [first: number, second: number])[];
  /** The way this step's words are about: 0, the first; 1, the second. Pushing the other way turns to the step whose
   *  words match. Without it the words fit both, and you can push as often as you like. */
  way?: 0 | 1;
}

export interface WatchStep extends Partial<LessonBoard> {
  /** Saved as the place someone left off. Never change one that has shipped. */
  id: string;
  /** Older steps, by their ids: someone who left off there lands here. */
  was?: readonly string[];
  part: LessonPart;
  /** Shown only to someone who has watched that optional lesson. */
  after?: 'corner' | 'center';
  /** The step's name, and its explanation: one idea, up to 160 characters. */
  h: string;
  p: string;

  // ---- squares
  /** Green: part of the reason. */
  lit?: readonly number[];
  /** Pink: could be here, or what the words point at. */
  open?: readonly number[];
  /** What a pink square is in this step, for a screen reader, when it isn't what the lesson says. */
  pink?: string;
  /** With one pink square: it's the last one left, solid pink. */
  alone?: boolean;
  /** The square to tap. The button then says Show me. */
  tap?: number;
  /** The squares to tap, and what a wrong one says (your-move.ts). The button still says Next. */
  yours?: YourMove;
  /** A small x: this square can't be the number. */
  out?: readonly number[];
  /** An ink outline: the ends of a strong link, or a wing's pivot. */
  ring?: readonly number[];
  /** The two sets of a chain: green circles, pink diamonds. */
  markA?: readonly number[];
  markB?: readonly number[];
  /** Marks that aren't true in this case: they fade. */
  off?: readonly number[];
  /** Fade every other square's notes. */
  keep?: readonly number[];
  /** Fade every number on the board but this one. */
  dim?: number;

  // ---- numbers
  /** The numbers with open eyes, and the square each looks at ('around': along its row, column and box). Two at most. */
  eyes?: Readonly<Partial<Record<number, number | 'around'>>>;
  /** Numbers placed in this step, and the one that falls in. */
  put?: LessonNumbers;
  drop?: number;
  /** A number we only pretend is there. */
  trial?: LessonNumbers;
  /** Numbers that break a rule. */
  bad?: LessonNumbers;
  /** Numbers you can push to their other square. They all move at once. */
  push?: LessonPush;

  // ---- notes
  /** Show only this number's notes, large; or only these numbers', in their places. */
  solo?: number | readonly number[];
  /** Green notes, and the number they mean when it isn't the lesson's. */
  hi?: LessonNotes;
  hn?: number;
  /** Struck notes, whether they then fly off, and notes already gone. */
  cut?: LessonNotes;
  pop?: boolean;
  gone?: LessonNotes;
  /** Corner and center notes, square by square. */
  corner?: Readonly<Partial<Record<number, readonly number[]>>>;
  center?: Readonly<Partial<Record<number, readonly number[]>>>;

  // ---- lines
  beams?: readonly LessonBeam[];
  /** Straight lines between squares, and whether they're one thick pink strong link. */
  lines?: readonly (readonly [number, number])[];
  tie?: boolean;
}

export interface StepLesson extends LessonBoard {
  /** The numbers on the board are only background: they fade (a lesson about one number's notes). */
  quiet?: boolean;
  /** The last button: what Practice opens with. */
  end: string;
  /** What a pink, an outlined and a green empty square are, for a screen reader: "could be here", "strong link" and
   *  "green" without them. */
  pink?: string;
  ringed?: string;
  green?: string;
  steps: readonly WatchStep[];
}

/** "53..7...." (81 characters, 0 or . for empty) as numbers. */
export const grid = (s: string): number[] => {
  if (s.length !== 81) throw new Error(`a board needs 81 squares, got ${String(s.length)}`);
  return Array.from(s, (c) => (c === '.' ? 0 : Number(c)));
};

/** Notes as [square, number] pairs; a plain list of squares means number `n`. */
export function notePairs(notes: LessonNotes | undefined, n: number): CellDigit[] {
  if (!notes) return [];
  if (Array.isArray(notes)) return (notes as readonly number[]).map((i) => [i, n]);
  return Object.entries(notes as Readonly<Record<string, readonly number[]>>).flatMap(([i, ds]) =>
    ds.map((d): CellDigit => [Number(i), d]),
  );
}

/** The board a step is on: its own, or the lesson's. A step with its own board doesn't take the lesson's notes. */
export function boardOf(
  lesson: StepLesson,
  step: WatchStep,
): { g: readonly number[]; m?: readonly number[]; n: number } {
  const m = step.m ?? (step.g ? undefined : lesson.m);
  return { g: step.g ?? lesson.g, ...(m ? { m } : {}), n: step.n ?? lesson.n ?? 0 };
}

/** The numbers a step puts on the board are only to see what would follow: "say this were 1". One that has dropped in,
 *  in this step or an earlier one, is really there. */
export function whatIf({ steps }: StepLesson, s: WatchStep): boolean {
  if (s.trial ?? s.push) return true;
  const real = steps.slice(0, steps.indexOf(s) + 1).some((x) => x.drop !== undefined && !x.push && s.put?.[x.drop]);
  return s.part === 'why' && !!s.put && !real;
}

/** The pushed numbers one way: where each is, where each can go, and the empty squares that are ruled out. The one the
 *  held number can go to stays open, unless it's the only number: then its other square is the one ruled out. */
export function pushed({ ends }: LessonPush, way: 0 | 1, held: number) {
  const now = ends.map((e) => e[way]),
    to = ends.map((e) => e[way ? 0 : 1]);
  const alone = ends.length === 1;
  return {
    now,
    to,
    open: alone ? [] : to.filter((_, k) => k === held),
    out: alone ? to : to.filter((_, k) => k !== held),
  };
}
