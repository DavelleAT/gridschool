// Pointing pairs and triples, step by step: the 5s in the middle right box point along row 4, then a triple of 3s
// points up a column.
import { grid, type LessonBeam, type StepLesson } from './format';

const G = grid('267893514384125769900674328600008000000016083000009076020347691736981000149562837');
// prettier-ignore
const M = [0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,17,17,0,0,0,0,0,0,0,337,23,74,20,0,267,24,18,24,336,18,74,0,0,266,0,0,152,17,151,10,20,0,11,0,0,144,0,144,0,0,0,0,0,0,0,0,0,0,0,0,10,24,18,0,0,0,0,0,0,0,0,0];
/** the two pattern squares, and the 5s in the rest of their row */
const [LEFT, RIGHT] = [34, 35];
const PAIR = [LEFT, RIGHT];
const CUT = [28, 29, 31];
/** the square the proof tries out; the one that erasing leaves with one note */
const PRETEND = 29;
const NEXT = 31;
const ROW = Array.from({ length: 9 }, (_, i) => 27 + i);
const row: LessonBeam = [LEFT, 'row'];
const outlined: LessonBeam = [LEFT, 'rrail'];
const box: LessonBeam = [LEFT, 'box'];
/** a box whose 5s don't line up */
const LOOSE = 37;
const LOOSE5 = [36, 37, 38, 45, 46, 47];

/** a triple: the 3s in the bottom left box, all in column 1 */
const G3 = grid('827590064005846729000072805700425683263080547548637291080764052050210970072050400');
// prettier-ignore
const M3 = [0,0,0,0,0,5,5,0,0,5,5,0,0,0,0,0,0,0,301,261,297,5,0,0,0,5,0,0,257,257,0,0,0,0,0,0,0,0,0,257,0,257,0,0,0,0,0,0,0,0,0,0,0,0,261,0,257,0,0,0,5,0,0,44,0,40,0,0,132,0,0,160,293,0,0,260,0,388,0,5,160];
const TRIPLE = [54, 63, 72];
const CUT3 = [9, 18];

export const lesson: StepLesson = {
  g: G,
  m: M,
  n: 5,
  quiet: true,
  end: 'Find a pointing pair',
  pink: 'pattern square',
  steps: [
    {
      id: 'one-digit',
      part: 'what',
      h: 'One number at a time',
      p: 'Pick one number. Here it’s 5, so only the 5s in the notes are showing. Each small 5 is a square that could still be 5.',
      solo: 5,
    },
    {
      id: 'start-area',
      part: 'what',
      h: 'Look at one box',
      p: 'This {beam|box} still needs a 5. Only two {open|squares} in it could be 5, so its 5 goes in one of them.',
      solo: 5,
      beams: [box],
      open: PAIR,
      keep: PAIR,
    },
    {
      id: 'second-area',
      part: 'what',
      h: 'They’re in one row',
      p: 'Now see where those two {open|squares} are. They’re both in the same {line|row}.',
      solo: 5,
      beams: [box, outlined],
      open: PAIR,
      keep: PAIR,
    },
    {
      id: 'pattern-squares',
      part: 'what',
      h: 'A pointing pair',
      p: 'When a box’s only two places line up like this, they’re a <b>pointing pair</b>: they point along the {line|row}. We call them the {open|pattern squares}.',
      solo: 5,
      beams: [box, outlined],
      open: PAIR,
      keep: PAIR,
    },
    {
      id: 'position-0',
      part: 'why',
      h: 'If the left one is 5',
      p: 'Say the left one is 5. Then no other square in its {beam|row} can be 5, so the other 5s there would have to go.',
      solo: 5,
      put: { [LEFT]: 5 },
      eyes: { [LEFT]: NEXT },
      beams: [row],
      keep: ROW,
    },
    {
      id: 'position-1',
      part: 'why',
      h: 'If the right one is 5',
      p: 'Now say it’s the right one. It’s in the same {beam|row}, so the other 5s there would have to go this way too.',
      solo: 5,
      put: { [RIGHT]: 5 },
      eyes: { [RIGHT]: NEXT },
      beams: [row],
      keep: ROW,
    },
    {
      id: 'digit-in-intersection',
      was: ['notes-back'],
      part: 'why',
      h: 'The same row both ways',
      p: 'We don’t know which {open|square} it is, but the {beam|box} needs a 5 and has no other place for it. So the 5 for this {line|row} will be inside the box.',
      solo: 5,
      beams: [box, outlined],
      open: PAIR,
      keep: PAIR,
    },
    {
      id: 'contradiction',
      part: 'why',
      h: 'Try a square outside the box',
      p: 'Pretend {open|this square} is 5. A {beam|row} can have only one 5, so now neither pattern square can be 5.',
      solo: 5,
      trial: { [PRETEND]: 5 },
      eyes: { [PRETEND]: LEFT },
      beams: [row],
      cut: PAIR,
      keep: [PRETEND, ...PAIR],
    },
    {
      id: 'breaks-a-rule',
      part: 'why',
      h: 'The box is left without a 5',
      p: 'Those two were the only places for a 5 in this {beam|box}, and every box needs one. So {open|this square} can’t be 5.',
      solo: 5,
      trial: { [PRETEND]: 5 },
      beams: [box],
      out: PAIR,
      keep: [PRETEND],
    },
    {
      id: 'your-move',
      part: 'why',
      h: 'Your move',
      p: 'One of the {open|pattern squares} is 5, and they’re both in this {beam|row}. Tap every 5 that has to go.',
      solo: 5,
      beams: [row],
      open: PAIR,
      yours: {
        cut: CUT,
        pattern: PAIR,
        no: {
          pattern: 'This 5 is in a {open|pattern square}, so it stays.',
          outside: 'This square isn’t in the {beam|row}, so its 5 can stay.',
        },
        right: 'One {open|pattern square} is 5, so no other square in the {beam|row} can be 5.',
      },
    },
    {
      id: 'erase-zone',
      part: 'why',
      h: 'The erase zone',
      p: 'It’s the same for every square in the {beam|row} that’s outside the box. That’s the erase zone here. Left or right, the same three 5s have to go.',
      solo: 5,
      beams: [row],
      open: PAIR,
      cut: CUT,
      keep: ROW,
    },
    {
      id: 'erase',
      part: 'why',
      h: 'Erase three 5s',
      p: 'Here are all the notes again. Three squares in the {beam|erase zone} still have a 5. Erase those 5s and keep the other notes.',
      beams: [row],
      open: PAIR,
      hi: PAIR,
      cut: CUT,
      pop: true,
      keep: ROW,
    },
    {
      id: 'new-single',
      part: 'why',
      h: 'Now one square is solved',
      p: 'This {open|square} had 3 and 5 in its notes. Now only the 3 is left, so it’s a naked single and the 3 goes in.',
      beams: [row],
      gone: CUT,
      open: [NEXT],
      pink: 'naked single',
      hi: { [NEXT]: [3] },
      keep: ROW,
    },
    {
      id: 'corner-marks-connection',
      part: 'more',
      after: 'corner',
      h: 'With corner notes',
      p: 'If you use corner notes, look for a {beam|box} where a number’s corner notes are all in one {line|row} or column. The rest of that line can’t be that number.',
      g: G,
      beams: [box, outlined],
      open: PAIR,
      corner: { [LEFT]: [5], [RIGHT]: [5] },
      out: CUT,
    },
    {
      id: 'triple',
      was: ['turned-board'],
      part: 'more',
      h: 'Three can point too',
      p: 'On this board the number is 3. This {beam|box} has three {open|places} for it, all in one {line|column}. That’s a <b>pointing triple</b>.',
      g: G3,
      m: M3,
      n: 3,
      solo: 3,
      beams: [
        [TRIPLE[0] ?? 0, 'box'],
        [TRIPLE[0] ?? 0, 'crail'],
      ],
      open: TRIPLE,
      keep: TRIPLE,
    },
    {
      id: 'triple-erase',
      part: 'more',
      h: 'Erase along the column',
      p: 'One of those three will be 3. They’re all in this {beam|column}, so no square outside the box can be 3 there. Two more 3s to erase.',
      g: G3,
      m: M3,
      n: 3,
      solo: 3,
      beams: [[TRIPLE[0] ?? 0, 'col']],
      open: TRIPLE,
      cut: CUT3,
      pop: true,
      keep: [...TRIPLE, ...CUT3],
    },
    {
      id: 'find-one',
      was: ['look-alike'],
      part: 'tip',
      h: 'They must all line up',
      p: 'Take one number and check it box by box. In this {beam|box}, the 5s are in more than one row and more than one column, so they don’t point anywhere.',
      solo: 5,
      gone: CUT,
      beams: [[LOOSE, 'box']],
      keep: LOOSE5,
    },
    {
      id: 'tip',
      part: 'tip',
      h: 'Erase only outside the box',
      p: 'The {open|pattern squares} keep their notes, because one of them is the right place. Erase only from the rest of the {beam|row}, never inside the box.',
      solo: 5,
      gone: CUT,
      beams: [row],
      open: PAIR,
      keep: PAIR,
    },
    {
      id: 'in-short',
      part: 'short',
      h: 'In short',
      p: 'If all of a number’s {open|places} in a box are in one row or column, erase that number from the rest of the {beam|row} or column.',
      solo: 5,
      beams: [row],
      open: PAIR,
      cut: CUT,
      keep: ROW,
    },
  ],
};
