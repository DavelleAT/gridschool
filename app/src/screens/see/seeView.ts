// What the board shows in "What do you see?": a move, as Spot draws it, with its notes struck as far as they are; and
// before one is found, the number that's lit and what a hint points to.
import { S, isAhead, lookDigit, lookUnit, seenQuestion, values, type Move, type SeeBoard } from '../../engine';
import type { BoardProps } from '../../ui/board/Board';
import type { CellMark, NoteMark } from '../../ui/board/boardLogic';
import { askView } from '../learn/askView';

type Line = readonly [number, number];
type NoteMarks = Record<number, Partial<Record<number, NoteMark>>>;
export interface SeeView extends Pick<BoardProps, 'beams'> {
  marks: Record<number, CellMark[]>;
  noteMarks: NoteMarks;
  /** each square's part, for a screen reader; nothing on this board is "yours" */
  says: Partial<Record<number, string>>;
  lines: readonly Line[];
  /** the lines are a strong link, behind the numbers */
  tie: boolean;
}

/** `struck`: the notes crossed out so far. */
export function moveView(at: SeeBoard, mv: Move, struck: (i: number, n: number) => boolean): SeeView {
  const marks: SeeView['marks'] = {};
  const noteMarks: NoteMarks = {};
  const says: SeeView['says'] = {};
  const say = (i: number, what: string) => {
    says[i] = says[i] ? `${says[i] ?? ''}, ${what}` : what;
  };
  const strike = () => {
    for (const [i, n] of mv.cut) {
      if (!struck(i, n)) continue;
      (noteMarks[i] ??= {})[n] = 'cut';
      say(i, `${String(n)} crossed out`);
    }
  };
  if (isAhead(mv)) {
    const { ring, unit } = mv.ahead;
    at.b.forEach((v, i) => {
      if (v) marks[i] = ['quiet'];
    });
    for (const i of mv.key) {
      marks[i] = ['proof'];
      say(i, 'green');
    }
    for (const i of ring) {
      marks[i] = ['ring'];
      say(i, 'outlined');
    }
    strike();
    return { marks, noteMarks, says, beams: unit < 0 ? [] : [{ unit, outline: true }], lines: [], tie: false };
  }
  const drawn = askView(seenQuestion(at, mv));
  for (const [i, ns] of Object.entries(drawn.noteMarks))
    noteMarks[Number(i)] = Object.fromEntries(Object.entries(ns ?? {}).filter(([, m]) => m !== 'cut'));
  // its notes to cross out are said as they go, never before
  for (const [i, part] of Object.entries(drawn.says)) {
    const own = part?.split(', ').filter((x) => !x.endsWith('to erase'));
    if (own?.length) says[Number(i)] = own.join(', ');
  }
  strike();
  // a hidden pair can be in a box and a line at once, and hold in only one of them
  const beams = mv.t === S.HIDDEN_SUBSET ? [{ unit: lookUnit(at, mv) }] : drawn.beams;
  return {
    marks: drawn.marks as SeeView['marks'],
    noteMarks,
    says,
    beams,
    lines: drawn.lines,
    tie: drawn.tie,
  };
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
  const none: SeeView = { marks: {}, noteMarks: {}, says: {}, lines: [], tie: false };
  const view = hint > 1 && about && !pen ? moveView(at, about, () => false) : none;
  if (pen)
    at.b.forEach((v, i) => {
      if (v) view.marks[i] = [v === pen ? 'proof' : 'quiet'];
      else if (values(at.m[i] ?? 0).includes(pen)) view.noteMarks[i] = { [pen]: 'seen' };
    });
  if (cut) {
    view.noteMarks[cut[0]] = { [cut[1]]: 'cut' };
    view.says[cut[0]] = `${String(cut[1])} crossed out`;
  }
  if (hint === 1 && about && !lookDigit(at, about)) view.beams = [{ unit: lookUnit(at, about), outline: true }];
  return view;
}
