// X-Wing, step by step. The words and boards are the approved mock's. The board is the old lesson's with its rows and
// columns moved around, which sudoku allows, so the corners are far apart: rows 2 and 8, columns 2 and 8.
import { grid, type LessonBeam, type StepLesson } from './format';

// prettier-ignore
const M = [421,0,389,0,260,0,293,0,388,0,129,391,0,0,452,325,323,452,422,0,390,0,324,452,356,322,0,0,0,9,0,264,0,0,0,257,129,0,137,0,76,68,0,0,65,6,6,0,0,0,320,0,320,0,0,6,262,0,0,0,0,0,260,385,129,0,0,0,0,321,321,0,5,0,0,0,0,0,5,0,0];
/** another board, for rows: its number is 6 */
const G2 = grid('004598006900641800861327945000800591080019004100450780008100300000034008310080420');
// prettier-ignore
const M2 = [66,70,0,0,0,0,3,69,0,0,86,86,0,0,0,0,68,6,0,0,0,0,0,0,0,0,0,106,78,102,0,96,38,0,0,0,82,0,86,66,0,0,34,36,0,0,262,294,0,0,38,0,0,6,122,346,0,0,96,50,0,48,320,114,338,370,322,0,0,33,49,0,0,0,48,320,0,48,0,0,320];

/** the corners: A and C in column 2, B and D in column 8 */
const [A, B, C, D] = [10, 16, 64, 70];
const FOUR = [A, B, C, D];
/** the two 1s you push: down column 2, and up column 8 */
const PUSH = [
  [A, C],
  [D, B],
] as const;
/** the notes the pattern erases, and the square the proof tries out */
const CUT = [11, 15, 63, 69];
const PRETEND = 11;
const column1: LessonBeam = [A, 'crail'];
const columns: LessonBeam[] = [column1, [B, 'crail', 0.15]];
const row2: LessonBeam = [A, 'row'];
const row8: LessonBeam = [C, 'row', 0.15];
const ROWS = Array.from({ length: 81 }, (_, i) => i).filter((i) => Math.floor(i / 9) === 1 || Math.floor(i / 9) === 7);

const FOUR2 = [74, 47, 77, 50];
const CUT2 = [65, 29, 59, 32];

export const lesson: StepLesson = {
  g: grid('070502040500460000040100005760205830090600250005810406400781560006354002057926084'),
  m: M,
  n: 1,
  quiet: true,
  end: 'Find an X-Wing',
  pink: 'corner',
  steps: [
    {
      id: 'one-digit',
      part: 'what',
      h: 'One number at a time',
      p: 'An X-Wing is a pattern that lets you erase notes for one number. Here it’s 1, so only the 1s are showing. Each small 1 is a square that could still be 1.',
      solo: 1,
    },
    {
      id: 'two-places',
      part: 'what',
      h: 'Two places in one column',
      p: 'Every column needs a 1. In the {line|outlined column}, only two squares could be 1, so its 1 has to go in one of those two.',
      solo: 1,
      beams: [column1],
      hi: [A, C],
      keep: [A, C],
    },
    {
      id: 'base-lines',
      part: 'what',
      h: 'Base columns',
      p: 'This {line|other column} is the same: only two squares could be 1. The pattern is built on these two columns, so we call them the <b>base columns</b>.',
      solo: 1,
      beams: columns,
      hi: FOUR,
      keep: FOUR,
    },
    {
      id: 'pattern-squares',
      part: 'what',
      h: 'Corners',
      p: 'We call these four squares the {open|corners}. Each base column has two: one at the top and one at the bottom.',
      solo: 1,
      beams: columns,
      open: FOUR,
      keep: FOUR,
    },
    {
      id: 'crossing-lines',
      part: 'what',
      h: 'The corners line up',
      p: 'The top two corners are both in {beam|row 2}. The bottom two are both in {beam|row 8}. When all four corners fit in just two rows, you have an X-Wing.',
      solo: 1,
      beams: [...columns, row2, row8],
      open: FOUR,
      keep: FOUR,
    },
    {
      id: 'each-base-needs-digit',
      // the old lesson showed the two ways before it said why there are two, so those steps start the proof here
      was: ['first-filling', 'second-filling', 'notes-back'],
      part: 'why',
      h: 'A 1 in each base column',
      p: 'Why does this help? Start with what must be true. Each base column needs a 1, and its two {open|corners} are the only squares left for it.',
      solo: 1,
      beams: columns,
      open: FOUR,
      keep: FOUR,
    },
    {
      id: 'no-shared-row',
      was: ['crossing-lines-fill'],
      part: 'why',
      h: 'Two 1s can’t share a row',
      p: 'Say this top corner is 1. A {beam|row} can have only one 1, so the other top corner can’t be 1.',
      solo: 1,
      put: { [A]: 1 },
      eyes: { [A]: B },
      cut: [B],
      open: [D],
      beams: [row2],
      keep: [A, B, D],
    },
    {
      id: 'first-way',
      part: 'why',
      h: 'The first way',
      p: 'The other base column still needs a 1, and only its bottom corner is left. So each row gets one 1. Now push the 1 with the arrow down its column.',
      solo: 1,
      beams: [...columns, row2, row8],
      push: { ends: PUSH, way: 0 },
      drop: D,
    },
    {
      id: 'second-way',
      part: 'why',
      h: 'The second way',
      p: 'The 1 on the left is now in the bottom corner, so the other 1 had to move up to the top. Again there’s one 1 in {beam|row 2} and one in {beam|row 8}.',
      solo: 1,
      beams: [...columns, row2, row8],
      push: { ends: PUSH, way: 1 },
    },
    {
      id: 'same-result',
      part: 'why',
      h: 'Same result both ways',
      p: 'We don’t know yet which way is right. Push either 1 up or down: {beam|rows 2 and 8} each get one 1, and it’s always in a corner.',
      solo: 1,
      beams: [...columns, row2, row8],
      push: { ends: PUSH },
    },
    {
      id: 'the-name',
      part: 'why',
      h: 'Where the name comes from',
      p: 'In the first way, two opposite corners were 1. In the second way, it was the other two. Join each pair with a line and you get an X.',
      solo: 1,
      open: FOUR,
      lines: [
        [A, D],
        [B, C],
      ],
      keep: FOUR,
    },
    {
      id: 'contradiction',
      part: 'why',
      h: 'Try a square that isn’t a corner',
      p: 'Pretend {open|this square} in {beam|row 2} is 1. A row can have only one 1, so now neither corner in row 2 can be 1.',
      solo: 1,
      trial: { [PRETEND]: 1 },
      eyes: { [PRETEND]: B },
      cut: [A, B],
      beams: [row2],
      keep: [PRETEND, ...FOUR],
    },
    {
      id: 'breaks-a-rule',
      part: 'why',
      h: 'That breaks a rule',
      p: 'Both base columns now have only their bottom corner left. That puts two 1s in {beam|row 8}, which isn’t allowed. So {open|this square} can’t be 1.',
      solo: 1,
      trial: { [PRETEND]: 1 },
      bad: { [C]: 1, [D]: 1 },
      cut: [A, B],
      beams: [row8],
      keep: [PRETEND, ...FOUR],
    },
    {
      id: 'your-move',
      part: 'why',
      h: 'Your move',
      p: 'Which other squares share a {beam|row} with the {open|corners}? Tap every 1 that has to go.',
      solo: 1,
      beams: [row2, row8],
      open: FOUR,
      yours: {
        cut: CUT,
        pattern: FOUR,
        no: {
          pattern: 'This 1 is in a {open|corner} of the X-Wing, so it stays.',
          outside: 'This square isn’t in either {beam|row}, so its 1 can stay.',
        },
        right: 'One {open|corner} in each {beam|row} is 1, so no other square there can be 1.',
      },
    },
    {
      id: 'erase-zone',
      part: 'why',
      h: 'The erase zone',
      p: 'The same thing happens with every square in {beam|these two rows} that isn’t a corner. We call those squares the <b>erase zone</b>. None of them can be 1.',
      solo: 1,
      beams: [row2, row8],
      open: FOUR,
      cut: CUT,
      keep: [...FOUR, ...CUT],
    },
    {
      id: 'erase',
      part: 'why',
      h: 'Erase four notes',
      p: 'Here are all the notes again. Four squares in the {beam|erase zone} still have a 1 in their notes. Erase those 1s and keep the other notes.',
      beams: [row2, row8],
      open: FOUR,
      cut: CUT,
      pop: true,
      keep: ROWS,
    },
    {
      id: 'strong-links-connection',
      was: ['look-alike'],
      part: 'more',
      h: 'Two strong links',
      p: 'When a number has only two places in a row, column or box, that pair is called a <b>strong link</b>. An X-Wing is two strong links side by side.',
      solo: 1,
      gone: CUT,
      open: FOUR,
      lines: [
        [A, C],
        [B, D],
      ],
      tie: true,
      keep: FOUR,
    },
    {
      id: 'with-rows',
      was: ['turned-board'],
      part: 'more',
      g: G2,
      m: M2,
      n: 6,
      h: 'It works with rows too',
      p: 'On this board the number is 6, and the base lines are two {line|rows}. The corners line up in two {beam|columns}, so you erase 6s from those columns.',
      solo: 6,
      beams: [
        [74, 'col'],
        [77, 'col', 0.15],
        [74, 'rrail'],
        [47, 'rrail', 0.15],
      ],
      open: FOUR2,
      cut: CUT2,
      keep: [...FOUR2, ...CUT2],
    },
    {
      id: 'tip',
      part: 'tip',
      h: 'How to find one',
      p: 'Pick a number and look for a {line|column} where it has only two places. Then look for a second column with its two places in the {beam|same two rows}.',
      solo: 1,
      gone: CUT,
      beams: [...columns, row2, row8],
      open: FOUR,
      keep: FOUR,
    },
    {
      id: 'in-short',
      part: 'short',
      h: 'In short',
      p: 'If a number has only two places in each of two {line|columns}, and they’re in the same two {beam|rows}, erase it from the rest of those rows.',
      solo: 1,
      beams: [...columns, row2, row8],
      open: FOUR,
      cut: CUT,
      keep: [...FOUR, ...CUT],
    },
  ],
};
