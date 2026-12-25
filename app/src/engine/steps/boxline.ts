// Box/line reduction, step by step: the 3s in column 9 are all in one box, then three 8s in a row do the same.
import { grid, type LessonBeam, type StepLesson } from './format';

const G = grid('971420005864530090235090040683274519412965008597813624059040000048750900726389451');
// prettier-ignore
const M = [0,0,0,0,0,160,132,164,0,0,0,0,0,0,65,67,0,66,0,0,0,33,0,225,193,0,96,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,68,68,0,0,0,0,0,0,0,0,0,0,5,0,0,33,0,35,198,228,102,5,0,0,0,0,35,0,36,38,0,0,0,0,0,0,0,0,0];
/** the two pattern squares, and the 3s in the rest of their box */
const [TOP, LOW] = [62, 71];
const PAIR = [TOP, LOW];
const CUT = [60, 61, 70];
/** the square the proof tries out; the one that erasing leaves with one note */
const PRETEND = 60;
const NEXT = 70;
const BOX = [60, 61, 62, 69, 70, 71, 78, 79, 80];
/** a column whose 3s are in two boxes */
const LOOSE = [6, 42];
const outlined: LessonBeam = [TOP, 'crail'];
const box: LessonBeam = [TOP, 'box'];

/** three places in one row */
const G3 = grid('005600000016000053009000076593267814128354769674900325347020691951736000862149537');
// prettier-ignore
const M3 = [74,132,0,0,449,135,267,136,130,74,0,0,136,448,130,266,0,0,10,132,0,152,129,151,11,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,129,129,0,0,0,0,0,0,144,0,144,0,0,0,0,0,0,0,0,0,10,136,130,0,0,0,0,0,0,0,0,0];
const THREE = [12, 13, 14];
const CUT3 = [4, 5, 21, 22, 23];

export const lesson: StepLesson = {
  g: G,
  m: M,
  n: 3,
  quiet: true,
  end: 'Find a box/line reduction',
  pink: 'pattern square',
  steps: [
    {
      id: 'one-digit',
      part: 'what',
      h: 'One number at a time',
      p: 'As with pointing pairs, pick one number. Here it’s 3, so only the 3s in the notes are showing.',
      solo: 3,
    },
    {
      id: 'start-area',
      part: 'what',
      h: 'Start with a column',
      p: 'Pointing pairs start with a box. This time, start with a row or a column. The {line|outlined column} needs a 3, and only two {open|squares} in it could be 3.',
      solo: 3,
      beams: [outlined],
      open: PAIR,
      keep: PAIR,
    },
    {
      id: 'second-area',
      part: 'what',
      h: 'They’re in one box',
      p: 'Now see where those two {open|squares} are. They’re both in the same {beam|box}.',
      solo: 3,
      beams: [outlined, box],
      open: PAIR,
      keep: PAIR,
    },
    {
      id: 'pattern-squares',
      part: 'what',
      h: 'What it’s called',
      p: 'This is a <b>box/line reduction</b>. A line is a row or a column, and this one will reduce the notes in the {beam|box}. The two {open|squares} are the pattern squares.',
      solo: 3,
      beams: [outlined, box],
      open: PAIR,
      keep: PAIR,
    },
    {
      id: 'position-0',
      part: 'why',
      h: 'If the top one is 3',
      p: 'Say the top one is 3. Then no other square in its {beam|box} can be 3, so the other 3s there would have to go.',
      solo: 3,
      put: { [TOP]: 3 },
      eyes: { [TOP]: NEXT },
      beams: [box],
      keep: BOX,
    },
    {
      id: 'position-1',
      part: 'why',
      h: 'If the bottom one is 3',
      p: 'Now say it’s the bottom one. It’s in the same {beam|box}, so the other 3s there would have to go this way too.',
      solo: 3,
      put: { [LOW]: 3 },
      eyes: { [LOW]: NEXT },
      beams: [box],
      keep: BOX,
    },
    {
      id: 'digit-in-intersection',
      was: ['notes-back'],
      part: 'why',
      h: 'The same box both ways',
      p: 'We don’t know which {open|square} it is, but the {line|column} needs a 3 and has no other place for it. So the 3 for this {beam|box} will be in the column.',
      solo: 3,
      beams: [outlined, box],
      open: PAIR,
      keep: PAIR,
    },
    {
      id: 'contradiction',
      part: 'why',
      h: 'Try another square in the box',
      p: 'Pretend {open|this square} is 3. A {beam|box} can have only one 3, so now neither pattern square can be 3.',
      solo: 3,
      trial: { [PRETEND]: 3 },
      eyes: { [PRETEND]: TOP },
      beams: [box],
      cut: PAIR,
      keep: [PRETEND, ...PAIR],
    },
    {
      id: 'breaks-a-rule',
      part: 'why',
      h: 'The column is left without a 3',
      p: 'Those two were the only places for a 3 in this {line|column}, and every column needs one. So {open|this square} can’t be 3.',
      solo: 3,
      trial: { [PRETEND]: 3 },
      beams: [outlined],
      out: PAIR,
      keep: [PRETEND],
    },
    {
      id: 'your-move',
      part: 'why',
      h: 'Your move',
      p: 'One of the {open|pattern squares} is 3, and they’re both in this {beam|box}. Tap every 3 that has to go.',
      solo: 3,
      beams: [box],
      open: PAIR,
      yours: {
        cut: CUT,
        pattern: PAIR,
        no: {
          pattern: 'This 3 is in a {open|pattern square}, so it stays.',
          outside: 'This square isn’t in the {beam|box}, so its 3 can stay.',
        },
        right: 'One {open|pattern square} is 3, so no other square in the {beam|box} can be 3.',
      },
    },
    {
      id: 'erase-zone',
      part: 'why',
      h: 'The erase zone',
      p: 'It’s the same for every square in the {beam|box} that’s outside the column. That’s the erase zone here. Top or bottom, the same three 3s have to go.',
      solo: 3,
      beams: [box],
      open: PAIR,
      cut: CUT,
      keep: BOX,
    },
    {
      id: 'erase',
      part: 'why',
      h: 'Erase three 3s',
      p: 'Here are all the notes again. Three squares in the {beam|erase zone} still have a 3. Erase those 3s and keep the other notes.',
      beams: [box],
      open: PAIR,
      hi: PAIR,
      cut: CUT,
      pop: true,
      keep: BOX,
    },
    {
      id: 'new-single',
      part: 'why',
      h: 'Now one square is solved',
      p: 'This {open|square} had 3 and 6 in its notes. Now only the 6 is left, so it’s a naked single and the 6 goes in.',
      beams: [box],
      gone: CUT,
      open: [NEXT],
      pink: 'naked single',
      hi: { [NEXT]: [6] },
      keep: BOX,
    },
    {
      id: 'pointing-connection',
      part: 'more',
      h: 'Pointing, the other way around',
      p: 'With pointing, a box has all its places in one line. Here, a {line|line} has all its places in one {beam|box}. So you erase in the box, not along the line.',
      solo: 3,
      gone: CUT,
      beams: [outlined, box],
      open: PAIR,
      keep: PAIR,
    },
    {
      id: 'with-rows',
      was: ['turned-board'],
      part: 'more',
      h: 'It works with rows and with three',
      p: 'On this board the number is 8. The {line|outlined row} has three {open|places} for it, all in one {beam|box}. So erase the other 8s in that box.',
      g: G3,
      m: M3,
      n: 8,
      solo: 8,
      beams: [
        [THREE[0] ?? 0, 'box'],
        [THREE[0] ?? 0, 'rrail'],
      ],
      open: THREE,
      cut: CUT3,
      pop: true,
      keep: [...THREE, ...CUT3],
    },
    {
      id: 'find-one',
      was: ['look-alike'],
      part: 'tip',
      h: 'They must all be in one box',
      p: 'Take one number and check it line by line. In this {line|column}, the 3s are in two different boxes, so there’s nothing to erase.',
      solo: 3,
      gone: CUT,
      beams: [[LOOSE[0] ?? 0, 'crail']],
      keep: LOOSE,
    },
    {
      id: 'tip',
      part: 'tip',
      h: 'Which one is it?',
      p: 'Ask where you started. Pointing starts in a box and erases along a line. Box/line reduction starts in a {line|line} and erases inside a {beam|box}.',
      solo: 3,
      gone: CUT,
      beams: [outlined, box],
      open: PAIR,
      keep: PAIR,
    },
    {
      id: 'in-short',
      part: 'short',
      h: 'In short',
      p: 'If all of a number’s {open|places} in a row or column are in one {beam|box}, erase that number from the rest of the box.',
      solo: 3,
      beams: [box],
      open: PAIR,
      cut: CUT,
      keep: BOX,
    },
  ],
};
