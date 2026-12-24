// Strong links, step by step. Everything is on one board, about its 8s: a link in a row, then one in a column and one
// in a box. The board is one from the app with its rows and columns moved around, so the two ends are far apart.
import { candidates } from '../solver';
import { grid, type LessonBeam, type StepLesson } from './format';

const G = grid('....1.4..1......7.3.48....1469..2318..3184967718963245..1....9...7.981.2..2.317..');

/** the link in row 2, and the row's other empty squares */
const [A, B] = [10, 15];
const ENDS = [A, B];
const REST = [11, 12, 13, 14, 17];
const row: LessonBeam = [A, 'row'];
const outlined: LessonBeam = [A, 'rrail'];
/** the links in column 8 and in the bottom-right box */
const COLUMN = [7, 79];
const BOX = [60, 79];
/** a row with three places */
const THREE = [0, 1, 7];
/** what each step from the link on shows */
const link = { solo: 8, ring: ENDS, hi: ENDS, lines: [[A, B]], tie: true, keep: ENDS } as const;

export const lesson: StepLesson = {
  g: G,
  m: candidates(G),
  n: 8,
  quiet: true,
  end: 'Find a strong link',
  steps: [
    {
      id: 'one-digit',
      part: 'what',
      h: 'One number at a time',
      p: 'A strong link ties two squares together, and many harder patterns are built from them. It’s about one number. Here that’s 8, so only the 8s are showing.',
      solo: 8,
    },
    {
      id: 'pick-area',
      part: 'what',
      h: 'Pick a row, column or box',
      p: 'Let’s take the {line|outlined row}. It has no 8 yet, so one of its empty squares must be 8.',
      solo: 8,
      beams: [outlined],
      keep: ENDS,
    },
    {
      id: 'count-notes',
      part: 'what',
      h: 'Only two places',
      p: 'Count the small 8s in this {line|row}. There are just two, so the row’s 8 has to go in one of these two {open|squares}.',
      solo: 8,
      beams: [outlined],
      open: ENDS,
      keep: ENDS,
    },
    {
      id: 'join-ends',
      was: ['notes-back'],
      part: 'what',
      h: 'That’s a strong link',
      p: 'When a number has only two places left in a row, column or box, those two squares make a <b>strong link</b>. We draw it as a line between them.',
      ...link,
    },
    {
      id: 'two-ends',
      part: 'what',
      h: 'The two ends',
      p: 'The two {line|outlined squares} are the link’s <b>ends</b>. They can be far apart, like these, or right next to each other. It makes no difference.',
      ...link,
    },
    {
      id: 'first-end',
      part: 'why',
      h: 'Say this end is 8',
      p: 'What can a strong link tell you? Say this end is 8. A {beam|row} can have only one 8, so the other end can’t be 8.',
      solo: 8,
      put: { [A]: 8 },
      eyes: { [A]: B },
      cut: [B],
      beams: [row],
      keep: ENDS,
    },
    {
      id: 'second-end',
      part: 'why',
      h: 'Say it isn’t 8',
      p: 'Now say that first end isn’t 8. The {beam|row} still needs an 8, and it has only one other place for it. So the other end must be 8.',
      solo: 8,
      put: { [B]: 8 },
      eyes: { [B]: A },
      cut: [A],
      beams: [[B, 'row']],
      keep: ENDS,
    },
    {
      id: 'neither-end',
      part: 'why',
      h: 'One of them has to be 8',
      p: 'Pretend {open|both ends} are other numbers. Now the 8 has nowhere left to go in this {line|row}, and every row needs an 8. So that can’t happen.',
      solo: 8,
      trial: { [A]: 9, [B]: 6 },
      out: REST,
      beams: [outlined],
      keep: ENDS,
    },
    {
      id: 'one-end',
      part: 'why',
      h: 'Always one, never both',
      p: 'So exactly one {line|end} is 8. You don’t know which one yet. But as soon as you find out about one end, you know about the other too.',
      ...link,
    },
    {
      id: 'what-next',
      part: 'why',
      h: 'What it’s good for',
      p: 'One strong link doesn’t place a number or erase a note. The next lessons put two links together, like these, and then you can start erasing.',
      solo: 8,
      ring: [...ENDS, ...COLUMN],
      hi: [...ENDS, ...COLUMN],
      lines: [
        [A, B],
        [7, 79],
      ],
      tie: true,
      keep: [...ENDS, ...COLUMN],
    },
    {
      id: 'three-places',
      part: 'careful',
      h: 'Three places is too many',
      p: 'In this {line|row}, the 8 has three {open|places}. If one of them isn’t 8, you can’t tell which of the other two is. So this isn’t a strong link.',
      solo: 8,
      beams: [[0, 'rrail']],
      open: THREE,
      keep: THREE,
    },
    {
      id: 'strong-link-in-column',
      part: 'more',
      h: 'Columns have them too',
      p: 'In this {beam|column}, the 8 has just two places, one near the top and one near the bottom. One of these {line|ends} is 8 and the other isn’t.',
      solo: 8,
      beams: [[7, 'col']],
      ring: COLUMN,
      hi: COLUMN,
      lines: [[7, 79]],
      tie: true,
      keep: COLUMN,
    },
    {
      id: 'strong-link-in-box',
      part: 'more',
      h: 'And so do boxes',
      p: 'In the {beam|bottom-right box}, the 8 has just two places as well. The line is slanted this time, but it means the same thing.',
      solo: 8,
      beams: [[79, 'box']],
      ring: BOX,
      hi: BOX,
      lines: [[60, 79]],
      tie: true,
      keep: BOX,
    },
    {
      id: 'tip',
      part: 'tip',
      h: 'How to find them',
      p: 'Take one number and count its notes in every row, column and box. Wherever there are just two, there’s a strong link. The 8 has five on this board.',
      solo: 8,
      hi: [7, A, B, 60, 79],
      ring: [7, A, B, 60, 79],
      lines: [
        [A, B],
        [15, 60],
        [7, 79],
        [7, 15],
        [60, 79],
      ],
      keep: [7, A, B, 60, 79],
    },
    {
      id: 'in-short',
      part: 'short',
      h: 'In short',
      p: 'When a number has only two places left in a row, column or box, that’s a strong link. One of its two {line|ends} is always that number.',
      ...link,
    },
  ],
};
