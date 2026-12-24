// Scanning, step by step. The words and boards are the approved mock's.
import { grid, type LessonBeam, type StepLesson } from './format';

const G = grid('000028007042000069070030005021600003003000008000372004234809006080000032567240981');
/** another board, for columns */
const G2 = grid('502000000683002740704031020208306000400700302009200008900000000830000060126483597');
/** the two 3s that help, the empty squares of the bottom middle box, and the one the 3 goes in */
const [T, U, END] = [55, 70, 77];
const OPEN = [58, 66, 67, 68, END],
  RULED = [58, 66, 67, 68];
/** the same on the other board */
const [T2, U2, END2] = [11, 64, 45];
const OPEN2 = [28, 37, 38, 45, 46],
  RULED2 = [28, 37, 38, 46];
const rows: LessonBeam[] = [
  [T, 'row'],
  [U, 'row'],
];

export const lesson: StepLesson = {
  g: G,
  n: 3,
  end: 'Practice',
  steps: [
    {
      id: 'area-rule',
      part: 'what',
      h: 'What this 3 can see',
      p: 'No other 3 can go in the same {beam|row, column or box} as this 3. We say the 3 <b>sees</b> those squares.',
      eyes: { [T]: 'around' },
      beams: [
        [T, 'row', 0.15],
        [T, 'col', 0.5],
        [T, 'box', 0.85],
      ],
    },
    {
      id: 'find-digit',
      part: 'what',
      h: 'The box to work on',
      p: 'This box has no 3 yet. It has five {open|empty squares}, and the 3 must go in one of them.',
      open: OPEN,
      dim: 3,
    },
    {
      id: 'blocker-0',
      part: 'what',
      h: 'One 3 rules out a square',
      p: 'This 3 is in the same {beam|row} as one of the five squares. A row can have only one 3, so that square can’t be 3.',
      eyes: { [T]: 58 },
      beams: [[T, 'row']],
      open: OPEN.slice(1),
      out: [58],
      dim: 3,
    },
    {
      id: 'blocker-1',
      part: 'what',
      h: 'Another 3 rules out three',
      p: 'This 3 is one {beam|row} down. It sees three more of the five squares, so none of those can be 3 either.',
      eyes: { [U]: 68 },
      lit: [T],
      beams: rows,
      open: [END],
      out: RULED,
      dim: 3,
    },
    {
      id: 'only-square',
      part: 'what',
      h: 'One square left',
      p: 'Four of the five squares are ruled out. The 3 has to go in the {open|last one}. Tap it.',
      beams: rows,
      lit: [T, U],
      open: [END],
      alone: true,
      out: RULED,
      dim: 3,
      tap: END,
    },
    {
      id: 'place',
      part: 'what',
      h: 'The 3 goes here',
      p: 'The other 3s showed you where it goes. Using the numbers on the board this way is called <b>scanning</b>.',
      lit: [T, U],
      put: { [END]: 3 },
      drop: END,
      out: RULED,
      beams: rows,
      dim: 3,
    },
    {
      id: 'turned-board',
      part: 'more',
      g: G2,
      h: 'The same idea with columns',
      p: 'Here is a different board. This box needs a 3 and has five {open|empty squares}. This time the 3s above and below it help.',
      open: OPEN2,
      dim: 3,
    },
    {
      id: 'turned-blockers',
      part: 'more',
      g: G2,
      h: 'Look along the columns',
      p: 'The 3 above sees one square in its {beam|column}. The 3 below sees three squares in its {beam|column}. Those four can’t be 3.',
      eyes: { [T2]: 38, [U2]: 46 },
      beams: [
        [T2, 'col'],
        [U2, 'col', 0.3],
      ],
      open: [END2],
      out: RULED2,
      dim: 3,
    },
    {
      id: 'turned-place',
      part: 'more',
      g: G2,
      h: 'One square left again',
      p: 'Four of the five squares are ruled out, so the 3 goes in the one that’s left.',
      lit: [T2, U2],
      beams: [
        [T2, 'col'],
        [U2, 'col'],
      ],
      put: { [END2]: 3 },
      drop: END2,
      out: RULED2,
      dim: 3,
    },
    {
      id: 'tip',
      part: 'tip',
      h: 'Where to start',
      p: 'Work on one number at a time. Start with one that’s already on the board many times, like 2 here. More 2s rule out more squares.',
      lit: G.flatMap((d, i) => (d === 2 ? [i] : [])),
      dim: 2,
    },
    {
      id: 'in-short',
      part: 'short',
      h: 'In short',
      p: 'Look at one row, column or box. If every empty square but one sees a 3, the 3 goes in that square. This works for any number.',
      lit: [T, U],
      put: { [END]: 3 },
      out: RULED,
      beams: rows,
      dim: 3,
    },
  ],
};
