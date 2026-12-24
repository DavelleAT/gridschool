import type { Technique } from './curriculum';
import type { Facts, scanEvidence } from './facts';
import type { Board, CellDigit, Move, Notes, PoolKind, Puzzle, Stage } from './types';

export interface Position {
  t: Technique;
  p: Puzzle;
  kind: PoolKind;
  b: Board;
  m: Notes | null;
  move: Move | null;
  unit: number;
  digit: number;
  cell: number;
  id: string;
  open?: number[];
  notes?: number[];
  missing?: number[];
  cutAt?: number[];
  land?: CellDigit[];
  evidence?: ReturnType<typeof scanEvidence>;
  placed?: number;
  answer?: Technique | null;
  single?: Move | null;
  facts?: Facts;
  anyLink?: boolean;
  shownNotes?: number[];
  wrongNote?: number | undefined;
  askDigit?: number | undefined;
  cells?: number[];
}

export interface FeedbackMarks {
  outline?: number[];
  /** areas lit without an outline (Play's first hint, C6) */
  tint?: number[];
  bad?: number[];
  miss?: number[];
  key?: (number | undefined)[];
  ruled?: number[];
  links?: CellDigit[];
  badNotes?: string[];
  missNotes?: string[];
  missingNotes?: string[];
  markBad?: string[];
  stale?: string[];
  red?: string[];
  answer?: number[];
  keyLabel?: string;
}

export interface Feedback {
  ok: boolean;
  title: string;
  text?: string | undefined;
  marks: FeedbackMarks;
}
/** What the green area says: a headline, and often a line under it. */
export type Words = readonly [head: string, line?: string];
export interface AnswerOption {
  text: string;
  right?: boolean;
  /** why it's wrong */
  say?: Words;
  marks?: FeedbackMarks;
}
export type QuestionKind = 'find' | 'cut' | 'place' | 'notes' | 'notesMulti' | 'explain' | 'spot' | 'order';
export type QuestionAction = QuestionKind | 'act';
export type QuestionMode = Exclude<Stage, 'done'>;
export type QuestionState = 'open' | 'right' | 'wrong' | 'shown';
export type Hint = 'look' | 'area' | 'one' | 'why';
export interface Question {
  kind: QuestionKind;
  x: Position;
  mode: QuestionMode;
  state: QuestionState;
  readonly sel: ReadonlySet<number>;
  cell: number;
  digit: number;
  readonly notes: ReadonlySet<number>;
  readonly cuts: ReadonlySet<string>;
  choice: number | null;
  yes: number | null;
  pick: Technique | null;
  fb: Feedback | null;
  hint: number;
  tries: number;
  example: number;
  opts?: { q: string; all: AnswerOption[] };
  cells?: number[];
  readonly notesBy?: Readonly<Record<number, ReadonlySet<number>>>;
  only?: number;
  /** "What's next?" shows this many sections of the list (a checkpoint: only what's taught by then) */
  sections?: number;
  how?: boolean;
  retry?: boolean;
  counted?: boolean;
  issue?: string;
  hints?: number;
  /** a why-question's options already picked wrong: each shows its reason on its own row (review2 #6) */
  missed?: number[];
  /** Name the skill's four choices, and the ones already picked wrong */
  skills?: Technique[];
  tried?: Technique[];
}
