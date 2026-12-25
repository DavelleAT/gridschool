// What the board shows in "What do you see?": a move, as Spot draws it, with its notes struck as far as they are; and
// before one is found, the number that's lit and what a hint points to.
import { isAhead, lookDigit, lookUnit, seenQuestion, values, type Move, type SeeBoard } from '../../engine';
import type { BoardProps } from '../../ui/board/Board';
import type { CellMark, NoteMark } from '../../ui/board/boardLogic';
import { askView } from '../learn/askView';

type Line = readonly [number, number];
type NoteMarks = Record<number, Partial<Record<number, NoteMark>>>;
export interface SeeView extends Pick<BoardProps, 'beams' | 'says'> {
  marks: Record<number, CellMark[]>;
  noteMarks: NoteMarks;
  lines: readonly Line[];
  /** the lines are a strong link, behind the numbers */
  tie: boolean;
}

/** `struck`: the notes crossed out so far. */
export function moveView(at: SeeBoard, mv: Move, struck: (i: number, n: number) => boolean): SeeView {
  const marks: SeeView['marks'] = {};
  const noteMarks: NoteMarks = {};
  const strike = () => {
    for (const [i, n] of mv.cut) if (struck(i, n)) (noteMarks[i] ??= {})[n] = 'cut';
  };
  if (isAhead(mv)) {
    const { ring, unit } = mv.ahead;
    at.b.forEach((v, i) => {
      if (v) marks[i] = ['quiet'];
    });
    for (const i of mv.key) marks[i] = ['proof'];
    for (const i of ring) marks[i] = ['ring'];
    strike();
    return { marks, noteMarks, beams: unit < 0 ? [] : [{ unit, outline: true }], lines: [], tie: false };
  }
  const drawn = askView(seenQuestion(at, mv));
  for (const [i, ns] of Object.entries(drawn.noteMarks))
    noteMarks[Number(i)] = Object.fromEntries(Object.entries(ns ?? {}).filter(([, m]) => m !== 'cut'));
  strike();
  return { marks: drawn.marks as SeeView['marks'], noteMarks, beams: drawn.beams, lines: drawn.lines, tie: drawn.tie };
}

/**
 * Still looking. `pen`: the number that's lit, on the board and in the notes. `cut`: the note just crossed out.
 * `hint` is how far the hint has gone: at Where? its squares light up, unless a number does.
 */
export function lookView(
  at: SeeBoard,
  { pen, hint, cut }: { pen: number; hint: number; cut: readonly [i: number, n: number] | null },
  about: Move | undefined,
): SeeView {
  const none: SeeView = { marks: {}, noteMarks: {}, lines: [], tie: false };
  const view = hint > 1 && about && !pen ? moveView(at, about, () => false) : none;
  if (pen)
    at.b.forEach((v, i) => {
      if (v) view.marks[i] = [v === pen ? 'proof' : 'quiet'];
      else if (values(at.m[i] ?? 0).includes(pen)) view.noteMarks[i] = { [pen]: 'seen' };
    });
  if (cut) view.noteMarks[cut[0]] = { [cut[1]]: 'cut' };
  if (hint === 1 && about && !lookDigit(at, about)) view.beams = [{ unit: lookUnit(about), outline: true }];
  return view;
}
