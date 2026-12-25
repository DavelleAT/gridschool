// Two-String Kite, step by step. The board is one from the app with its rows, columns and numbers moved around, so the
// knot is in the top left corner, one string goes right, one goes down, and they never cross.
import { candidates } from '../solver';
import { grid, type LessonBeam, type StepLesson } from './format';

const G = grid('45.9.2..8291...5....8...492864.1..37...7..6.1.1...6.45..3.6...9..9..3...18..97...');

/** the string in row 1 and the one in column 1: each one's knot square, then its free end */
const [A, X] = [2, 7];
const [B, Y] = [18, 63];
const KNOT = [A, B];
const FREE = [X, Y];
const FOUR = [...KNOT, ...FREE];
const STRINGS = [
  [A, X],
  [B, Y],
] as const;
/** the one square that sees both free ends */
const SEES = 70;
const box: LessonBeam = [A, 'box'];
/** its column, then its row */
const cross: LessonBeam[] = [
  [SEES, 'col'],
  [SEES, 'row', 0.15],
];
/** the squares in that row and column */
const CROSS = [7, 16, 25, 34, 43, 52, 61, 79, 63, 64, 65, 66, 67, 68, 69, SEES, 71];

const strings = { solo: 6, lines: STRINGS, tie: true, keep: FOUR } as const;
const named = { ...strings, ring: KNOT, open: FREE, hi: KNOT } as const;

export const lesson: StepLesson = {
  g: G,
  m: candidates(G),
  n: 6,
  quiet: true,
  end: 'Find a kite',
  pink: 'free end',
  steps: [
    {
      id: 'one-digit',
      part: 'what',
      h: 'One number at a time',
      p: 'A Two-String Kite is another way to use two strong links on one number. Here it’s 6, so only the 6s in the notes are showing.',
      solo: 6,
    },
    {
      id: 'candidate-places',
      part: 'what',
      h: 'One row and one column',
      p: 'In the {line|outlined row}, only two squares could be 6. The same goes for the {line|outlined column}. So each of them has a strong link.',
      solo: 6,
      beams: [
        [A, 'rrail'],
        [B, 'crail', 0.15],
      ],
      hi: FOUR,
      keep: FOUR,
    },
    {
      id: 'two-strings',
      part: 'what',
      h: 'The strings',
      p: 'Draw both strong links as lines. One goes across and one goes down. These are the kite’s two <b>strings</b>.',
      ...strings,
      hi: FOUR,
    },
    {
      id: 'knot',
      part: 'what',
      h: 'The knot',
      p: 'Both strings start in the {beam|top-left box}. That’s where they’re tied together, so we call these two {line|squares} the <b>knot</b>.',
      ...strings,
      beams: [box],
      ring: KNOT,
      hi: FOUR,
    },
    {
      id: 'free-ends',
      part: 'what',
      h: 'The free ends',
      p: 'The other end of each string isn’t tied to anything. These two {open|squares} are the <b>free ends</b>.',
      ...named,
    },
    {
      id: 'knot-shares-box',
      was: ['notes-back'],
      part: 'why',
      h: 'The knot can’t hold two 6s',
      p: 'Both {line|knot squares} are in the {beam|top-left box}, and a box can have only one 6. So at least one of them isn’t 6.',
      ...named,
      beams: [box],
    },
    {
      id: 'first-knot-digit',
      part: 'why',
      h: 'Say this knot square is 6',
      p: 'Then the other knot square, in the same {beam|box}, can’t be 6. Its string still needs a 6, so the 6 has to be at that string’s free end.',
      solo: 6,
      put: { [A]: 6, [Y]: 6 },
      eyes: { [A]: B },
      cut: [B],
      beams: [box],
      lines: [[B, Y]],
      tie: true,
      keep: FOUR,
    },
    {
      id: 'second-knot-case',
      part: 'why',
      h: 'Say it isn’t 6',
      p: 'Now say that knot square isn’t 6. Then its own string needs a 6 at the free end. So a free end is 6 this way too.',
      solo: 6,
      put: { [X]: 6 },
      eyes: { [X]: A },
      cut: [A],
      lines: [[A, X]],
      tie: true,
      keep: FOUR,
    },
    {
      id: 'free-end-has-digit',
      part: 'why',
      h: 'One free end is always 6',
      p: 'Either way, at least one {open|free end} is 6. You can’t tell which one, and it can even be both.',
      ...named,
    },
    {
      id: 'your-move',
      part: 'why',
      h: 'Your move',
      p: 'Which other square sees both {open|free ends}? Tap the 6 that has to go.',
      solo: 6,
      lines: STRINGS,
      tie: true,
      ring: KNOT,
      open: FREE,
      hi: KNOT,
      yours: {
        cut: [SEES],
        pattern: FOUR,
        both: [X, Y],
        no: {
          pattern: 'This 6 is part of the kite, so it stays.',
          one: 'This square sees only one {open|free end}, so its 6 can stay.',
          outside: 'This square doesn’t see either {open|free end}, so its 6 can stay.',
        },
        right: 'It sees both {open|free ends}, and at least one of those is 6.',
      },
    },
    {
      id: 'contradiction',
      part: 'why',
      h: 'Try a square that sees both',
      p: 'Pretend {open|this square} is 6. One free end is in its {beam|column} and the other is in its {beam|row}, so neither of them can be 6.',
      solo: 6,
      trial: { [SEES]: 6 },
      eyes: { [SEES]: X },
      cut: FREE,
      beams: cross,
      keep: [SEES, ...FOUR],
    },
    {
      id: 'breaks-a-rule',
      part: 'why',
      h: 'That breaks a rule',
      p: 'Now each string has only its knot square left. That puts two 6s in the {beam|top-left box}, which isn’t allowed. So {open|this square} can’t be 6.',
      solo: 6,
      trial: { [SEES]: 6 },
      bad: { [A]: 6, [B]: 6 },
      cut: FREE,
      beams: [box],
      lines: STRINGS,
      tie: true,
      keep: [SEES, ...FOUR],
    },
    {
      id: 'erase-zone',
      part: 'why',
      h: 'The erase zone',
      p: 'The <b>erase zone</b> is every square that sees both {open|free ends}. Here that’s just one square, where the {beam|row} of one crosses the {beam|column} of the other.',
      ...named,
      beams: cross,
      cut: [SEES],
      keep: [...FOUR, SEES],
    },
    {
      id: 'erase',
      part: 'why',
      h: 'Erase one note',
      p: 'Here are all the notes again. Erase the 6 from the square that sees both {open|free ends}, and keep its other notes.',
      beams: cross,
      open: FREE,
      cut: [SEES],
      pop: true,
      keep: CROSS,
    },
    {
      id: 'skyscraper-connection',
      was: ['look-alike', 'turned-board'],
      part: 'more',
      h: 'Kite or Skyscraper?',
      p: 'A Skyscraper’s two links run side by side, and its floor is in one row or column. A kite has one link across and one down, and its knot is in one {beam|box}.',
      ...named,
      gone: [SEES],
      beams: [box],
    },
    {
      id: 'tip',
      part: 'tip',
      h: 'Look for the knot first',
      p: 'Go box by box with one number. Look for a {beam|box} where one note starts a strong link in its row, and a different note starts one in its column.',
      ...named,
      gone: [SEES],
      beams: [box],
    },
    {
      id: 'in-short',
      part: 'short',
      h: 'In short',
      p: 'A strong link in a row and one in a column start in the same box, at the {line|knot}. Erase the number from the square that sees both {open|free ends}.',
      ...named,
      cut: [SEES],
      keep: [...FOUR, SEES],
    },
  ],
};
