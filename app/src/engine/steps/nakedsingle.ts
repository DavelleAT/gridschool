// Naked singles, step by step. The board has just one naked single, its row, column and box each rule out something
// the others don't, and once it's filled in there's a new one at the top of its column.
import { grid, type LessonBeam, type StepLesson } from './format';

const G = grid('900000025000004800008692004100030000090561487050248003020400601000006000060075200');
// prettier-ignore
const M = [0,77,109,197,129,68,69,0,0,118,69,119,69,17,0,0,357,288,84,69,0,0,0,0,69,69,0,0,200,106,320,0,320,272,304,290,6,0,6,0,0,0,0,0,0,96,0,96,0,0,0,257,289,0,212,0,340,0,128,260,0,340,0,220,205,349,389,131,0,340,348,384,140,0,269,389,0,0,0,268,384];
/** the naked single; a square in its box with two notes; and the one that has a single note afterwards */
const [HERE, TWO, NEXT] = [58, 59, 4];
/** the empty squares of its box */
const BOX = [58, 59, 66, 67, 75];
/** the 8s it takes out of the notes */
const GONE = [4, 54, 66, 67, 75];
const box: LessonBeam = [HERE, 'box'];
const around: LessonBeam[] = [
  [HERE, 'row'],
  [HERE, 'col', 0.2],
  [HERE, 'box', 0.4],
];
const put = { [HERE]: 8 };

export const lesson: StepLesson = {
  g: G,
  m: M,
  n: 8,
  end: 'Find a naked single',
  steps: [
    {
      id: 'look-in-area',
      part: 'what',
      h: 'Find the lone note',
      p: 'This board has full notes, so every empty square shows what it could still be. In this {beam|box}, one square has just one note. Tap it.',
      beams: [box],
      keep: BOX,
      tap: HERE,
    },
    {
      id: 'one-note',
      part: 'what',
      h: 'One note left',
      p: 'This {open|square} has only an 8 in its notes. That’s a <b>naked single</b>: a number on its own, with no other notes to hide it.',
      beams: [box],
      open: [HERE],
      hi: [HERE],
      keep: BOX,
    },
    {
      id: 'blockers',
      part: 'why',
      h: 'Where the others went',
      p: 'Why only 8? Its {beam|row} has 1, 2, 4 and 6. Its {beam|column} adds 3, 7 and 9. Its {beam|box} adds 5. That’s every number but 8.',
      beams: around,
      open: [HERE],
      lit: [62, 55, 57, 60, 31, 76, 22, 77],
      keep: [HERE],
    },
    {
      id: 'only-digit',
      part: 'why',
      h: 'Only 8 fits',
      p: 'Every square needs a number, and 8 is the only one {open|this square} can still be. So it has to be 8.',
      beams: around,
      open: [HERE],
      alone: true,
      keep: [HERE],
    },
    {
      id: 'place',
      part: 'why',
      h: 'The 8 goes here',
      p: 'Fill it in. You didn’t have to look for any other 8s on the board: the notes in this one square were enough.',
      put,
      drop: HERE,
      gone: GONE,
      keep: [HERE],
    },
    {
      id: 'look-alike',
      part: 'careful',
      h: 'Two notes aren’t enough',
      p: 'This {open|square} has two notes, 3 and 9. It could be either one, so don’t guess. Wait until something takes one of them out.',
      put,
      gone: GONE,
      open: [TWO],
      keep: [HERE, TWO],
    },
    {
      id: 'tip',
      part: 'tip',
      h: 'Then look again',
      p: 'Each time you place a number, erase it from the notes it sees. That often leaves a new naked single. This {open|square} had 1 and 8, and now it has only 1.',
      put,
      eyes: { [HERE]: NEXT },
      beams: [[HERE, 'col']],
      open: [NEXT],
      gone: GONE,
      hi: { [NEXT]: [1] },
      keep: [HERE, NEXT],
    },
    {
      id: 'in-short',
      part: 'short',
      h: 'In short',
      p: 'When a square has only one note left, that number goes in. Its {beam|row, column and box} already have all the others.',
      put,
      beams: around,
      gone: GONE,
      keep: [HERE],
    },
  ],
};
