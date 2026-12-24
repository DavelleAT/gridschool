// Center notes, step by step. The step that erases one is the approved mock's, but for the word "erase".
import { grid, type LessonBeam, type StepLesson } from './format';

const G = grid('912683005564792138783541000079058200428069050035207980050004809000006500000005000');
/** the square worked out, the 3 that goes in later, and the square with the same two notes */
const [HERE, LATER, TWIN] = [57, 54, 39];
/** a number for each one its row, then its column, already has */
const ROW = [55, 59, 60, 62];
const COLUMN = [3, 12, 48];
/** the rest of the empty squares in its column */
const REST = [30, 66, 75];
const around: LessonBeam[] = [
  [HERE, 'row'],
  [HERE, 'col', 0.2],
  [HERE, 'box', 0.4],
];
const both = { [HERE]: [1, 3] };

export const lesson: StepLesson = {
  g: G,
  n: 3,
  end: 'Write center notes',
  steps: [
    {
      id: 'target-square',
      part: 'what',
      h: 'What can this square be?',
      p: 'Pick one {open|empty square}. It can’t be any number that’s already in its {beam|row, column or box}, so go through them one at a time.',
      open: [HERE],
      beams: around,
    },
    {
      id: 'check-areas',
      part: 'what',
      h: 'Check its row',
      p: 'The {beam|row} already has 4, 5, 8 and 9, so the {open|square} can’t be any of those.',
      open: [HERE],
      beams: [[HERE, 'row']],
      lit: ROW,
    },
    {
      id: 'check-column-and-box',
      part: 'what',
      h: 'Then its column and box',
      p: 'The {beam|column} takes out 2, 6 and 7 as well. The {beam|box} has 4, 5 and 6, and those are all out already.',
      open: [HERE],
      beams: [
        [HERE, 'col'],
        [HERE, 'box', 0.2],
      ],
      lit: [...COLUMN, 59, 68, 77],
    },
    {
      id: 'remaining-digits',
      part: 'what',
      h: 'Two numbers left',
      p: 'That leaves only 1 and 3. This {open|square} could be either one, so you can’t fill it in yet.',
      open: [HERE],
      beams: around,
      lit: [...ROW, ...COLUMN],
    },
    {
      id: 'write-marks',
      part: 'what',
      h: 'Write them in the middle',
      p: 'Write a small 1 and 3 side by side in the middle of the {open|square}. These are <b>center notes</b>. They mean it can only be one of these numbers.',
      open: [HERE],
      center: both,
    },
    {
      id: 'digits-land',
      part: 'why',
      h: 'Later, a 3 goes in',
      p: 'You carry on with the puzzle. After a while you place a 3 here, in the same {beam|row} as your center notes.',
      put: { [LATER]: 3 },
      drop: LATER,
      beams: [[LATER, 'row']],
      center: both,
      dim: 3,
    },
    {
      id: 'erase-marks',
      part: 'why',
      h: 'Erase the 3',
      p: 'The {open|pink square} could be 1 or 3, so both are in its center. Now a 3 has landed in its {beam|row}, so it can’t be 3 anymore. Erase the 3.',
      put: { [LATER]: 3 },
      eyes: { [LATER]: HERE },
      beams: [[LATER, 'row']],
      open: [HERE],
      center: both,
      cut: [HERE],
      dim: 3,
    },
    {
      id: 'place',
      part: 'why',
      h: 'The 1 goes here',
      p: 'Only the 1 is left. Every square needs a number, so the 1 goes in.',
      put: { [LATER]: 3, [HERE]: 1 },
      drop: HERE,
    },
    {
      id: 'look-alike',
      part: 'careful',
      h: 'Don’t leave one out',
      p: 'Here’s the board before that 3 went in. Say you had forgotten the 1. The {open|square} would look like it could only be 3, and you’d fill in the wrong number.',
      open: [HERE],
      center: { [HERE]: [3] },
    },
    {
      id: 'matching-center-marks',
      part: 'more',
      h: 'The same two notes',
      p: 'With both notes back, look down the {beam|column}. Two {open|squares} can only be 1 or 3. So one of them is 1, and the other is 3.',
      open: [TWIN, HERE],
      beams: [[HERE, 'col']],
      center: { [TWIN]: [1, 3], ...both },
    },
    {
      id: 'naked-pair-preview',
      part: 'more',
      h: 'What that tells you',
      p: 'Those two {open|squares} use up the 1 and the 3. So no other square in the {beam|column} can be either one. A later lesson, naked pairs, builds on this.',
      open: [TWIN, HERE],
      beams: [[HERE, 'col']],
      center: { [TWIN]: [1, 3], ...both },
      out: REST,
    },
    {
      id: 'tip',
      part: 'tip',
      h: 'Where to start',
      p: 'Start with squares that see a lot of numbers in their {beam|row, column and box}. They’re the ones most likely to be down to two or three.',
      open: [HERE],
      beams: around,
      center: both,
    },
    {
      id: 'in-short',
      part: 'short',
      h: 'In short',
      p: 'When a {open|square} can be only two or three numbers, write them all small in the middle.',
      open: [HERE],
      center: both,
    },
  ],
};
