// Corner notes, step by step. The step that writes them is the approved mock's.
import { grid, type LessonBeam, type StepLesson } from './format';

const G = grid('279003004804000700506472000400060097900007406760040031345006070000734009007020040');
/** the two 2s that help, and the empty squares of the top-right box */
const [TOP, LOW] = [0, 23];
const [A, B] = [16, 17];
const BY_TOP = [6, 7];
const BY_LOW = [24, 25, 26];
const RULED = [...BY_TOP, ...BY_LOW];
/** the 2 that goes in later */
const LATER = 62;
const both = { [A]: [2], [B]: [2] };
const rows: LessonBeam[] = [
  [TOP, 'row'],
  [LOW, 'row', 0.15],
];
/** the 1s in the top-left box, and the rest of their column */
const ONES = { 10: [1], 19: [1] };
const REST = [28, 37, 64, 73];

export const lesson: StepLesson = {
  g: G,
  n: 2,
  end: 'Write corner notes',
  steps: [
    {
      id: 'find-digit',
      part: 'what',
      h: 'Where can the 2 go?',
      p: 'The {beam|top-right box} has no 2 yet. Start the way you do when you scan: look for 2s that see its seven {open|empty squares}.',
      beams: [[A, 'box']],
      open: [...BY_TOP, A, B, ...BY_LOW],
      dim: 2,
    },
    {
      id: 'blockers',
      part: 'what',
      h: 'This 2 sees two of them',
      p: 'This 2 is in the same {beam|row} as two of the squares. A row can have only one 2, so neither of those can be 2.',
      eyes: { [TOP]: 7 },
      beams: [[TOP, 'row']],
      open: [A, B, ...BY_LOW],
      out: BY_TOP,
      dim: 2,
    },
    {
      id: 'second-blocker',
      part: 'what',
      h: 'This one sees three more',
      p: 'This 2 is two rows down. Three more of the squares are in its {beam|row}, so they can’t be 2 either.',
      eyes: { [LOW]: 25 },
      lit: [TOP],
      beams: rows,
      open: [A, B],
      out: RULED,
      dim: 2,
    },
    {
      id: 'remaining-squares',
      part: 'what',
      h: 'Two squares left',
      p: 'When you scan, you hope for one square. Here there are two {open|squares} left, and no other 2 on the board helps you choose.',
      lit: [TOP, LOW],
      beams: rows,
      open: [A, B],
      out: RULED,
      dim: 2,
    },
    {
      id: 'write-marks',
      part: 'what',
      h: 'Write it in a corner',
      p: 'The 2 could go in either {open|pink square}, so you can’t place it yet. Write a small 2 in a corner of both. These are <b>corner notes</b>.',
      lit: [TOP, LOW],
      beams: rows,
      open: [A, B],
      corner: both,
      out: RULED,
      dim: 2,
    },
    {
      id: 'digit-lands',
      part: 'why',
      h: 'Later, another 2 goes in',
      p: 'You carry on with the puzzle. After a while you place a 2 here. It sees every square in its {beam|column}, right up to the top.',
      put: { [LATER]: 2 },
      drop: LATER,
      beams: [[LATER, 'col']],
      corner: both,
      dim: 2,
    },
    {
      id: 'erase-marks',
      part: 'why',
      h: 'It sees a corner note',
      p: 'One of your corner notes is in that {beam|column}. This {open|square} can’t be 2 now, so erase its corner note.',
      put: { [LATER]: 2 },
      eyes: { [LATER]: B },
      beams: [[LATER, 'col']],
      open: [B],
      corner: both,
      cut: [B],
      pop: true,
      dim: 2,
    },
    {
      id: 'one-left',
      part: 'why',
      h: 'One corner note left',
      p: 'The {beam|box} still needs a 2, and only one of its squares has a small 2 now. That’s where the 2 goes. Tap it.',
      put: { [LATER]: 2 },
      beams: [[A, 'box']],
      corner: { [A]: [2] },
      tap: A,
      dim: 2,
    },
    {
      id: 'place',
      part: 'why',
      h: 'The 2 goes here',
      p: 'You didn’t have to scan the {beam|box} again. The corner notes remembered which two squares were left.',
      put: { [LATER]: 2, [A]: 2 },
      drop: A,
      beams: [[A, 'box']],
      dim: 2,
    },
    {
      id: 'look-alike',
      part: 'careful',
      h: 'Five squares is too many',
      p: 'In the {beam|middle-left box}, the 2 could still go in five {open|squares}. That’s too many to help you. Wait until it’s down to two or three.',
      put: { [LATER]: 2, [A]: 2 },
      beams: [[28, 'box']],
      open: [28, 29, 37, 38, 47],
      dim: 2,
    },
    {
      id: 'corner-marks-in-line',
      part: 'more',
      h: 'When they line up',
      p: 'Now look at the 1s. Both corner notes in the {beam|top-left box} are in the same {beam|column}. One of them is right, so the column’s 1 has to be in this box.',
      n: 1,
      beams: [
        [10, 'box'],
        [10, 'col', 0.2],
      ],
      corner: ONES,
      dim: 1,
    },
    {
      id: 'pointing-preview',
      part: 'more',
      h: 'What that tells you',
      p: 'So the other empty squares in this {beam|column} can’t be 1, even though there’s no 1 in it yet. A later lesson, pointing pairs, builds on this.',
      n: 1,
      beams: [[10, 'col']],
      corner: ONES,
      out: REST,
      dim: 1,
    },
    {
      id: 'tip',
      part: 'tip',
      h: 'One number, every box',
      p: 'Take one number at a time through every box. Wherever it’s down to two or three squares, write it in their corners, like the 2s here.',
      put: { [LATER]: 2, [A]: 2 },
      corner: { 30: [2], 39: [2], 48: [2], 33: [2], 51: [2], 64: [2], 65: [2] },
      dim: 2,
    },
    {
      id: 'in-short',
      part: 'short',
      h: 'In short',
      p: 'When a number could go in only two or three squares of a box, write it small in a corner of {open|each one}.',
      lit: [TOP, LOW],
      open: [A, B],
      corner: both,
      out: RULED,
      dim: 2,
    },
  ],
};
