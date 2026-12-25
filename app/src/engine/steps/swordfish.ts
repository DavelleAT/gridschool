// Swordfish, step by step. The board is one from the app with its rows and columns swapped and its numbers moved around,
// so the pattern is spread out: columns 2, 5 and 8, rows 2, 5 and 8, two squares in each.
import { candidates } from '../solver';
import { grid, type LessonBeam, type StepLesson } from './format';

const G = grid('4987632513.12459...5281943.14.35..9292...43..83..92.4.2.953.7.45.34...29.1492.5.3');
/** another board, for rows: its number is 9, and one base row has three places */
const G2 = grid('4...5.1..7.64.15.2..5...46..6..2.354..46.578157.84.9269..5.26..6.73.82.5.5..6481.');

/** two pattern squares in each of columns 2, 5 and 8 */
const [LEFT, MIDDLE, RIGHT] = [
  [10, 64],
  [40, 67],
  [16, 43],
];
const SIX = [...LEFT, ...MIDDLE, ...RIGHT];
/** the three 7s you push: down column 2, and up columns 5 and 8 */
const PUSH = [
  [10, 64],
  [67, 40],
  [43, 16],
] as const;
/** the notes the pattern erases, and the square the proof tries out */
const CUT = [17, 38, 44, 68];
const PRETEND = 38;
const columns: LessonBeam[] = [
  [10, 'crail'],
  [40, 'crail', 0.1],
  [16, 'crail', 0.2],
];
const [row2, row5, row8]: [LessonBeam, LessonBeam, LessonBeam] = [
  [10, 'row'],
  [40, 'row', 0.1],
  [64, 'row', 0.2],
];
const rows = [row2, row5, row8];
const inRows = Array.from({ length: 81 }, (_, i) => i).filter((i) => [1, 4, 7].includes(Math.floor(i / 9)));

const SEVEN2 = [10, 13, 16, 37, 40, 67, 70];
const CUT2 = [1, 7, 19, 22];
const lines2: LessonBeam[] = [
  [10, 'col'],
  [13, 'col', 0.1],
  [16, 'col', 0.2],
  [10, 'rrail'],
  [37, 'rrail', 0.1],
  [67, 'rrail', 0.2],
];

export const lesson: StepLesson = {
  g: G,
  m: candidates(G),
  n: 7,
  quiet: true,
  end: 'Find a Swordfish',
  pink: 'pattern square',
  steps: [
    {
      id: 'one-digit',
      part: 'what',
      h: 'One number at a time',
      p: 'A Swordfish is a bigger X-Wing. It lets you erase notes for one number too. Here it’s 7, so only the 7s are showing in the notes.',
      solo: 7,
    },
    {
      id: 'base-lines',
      part: 'what',
      h: 'Three base columns',
      p: 'In {line|columns 2, 5 and 8}, only two squares each could be 7. An X-Wing has two base columns. A Swordfish has three.',
      solo: 7,
      beams: columns,
      hi: SIX,
      keep: SIX,
    },
    {
      id: 'pattern-squares',
      part: 'what',
      h: 'Six pattern squares',
      p: 'We call these six {open|pattern squares}. They’re the only places left for 7 in the three base columns.',
      solo: 7,
      beams: columns,
      open: SIX,
      keep: SIX,
    },
    {
      id: 'crossing-lines',
      part: 'what',
      h: 'They fit in three rows',
      p: 'All six are in just three rows: {beam|rows 2, 5 and 8}. Three base columns, and their 7s fit in three rows. That’s a Swordfish.',
      solo: 7,
      beams: [...columns, ...rows],
      open: SIX,
      keep: SIX,
    },
    {
      id: 'each-base-needs-digit',
      part: 'why',
      h: 'A 7 in each base column',
      p: 'Why does this help? Each {line|base column} needs a 7, and only the {open|pattern squares} are left for it. So three 7s have to go in these six squares.',
      solo: 7,
      beams: columns,
      open: SIX,
      keep: SIX,
    },
    {
      id: 'crossing-lines-fill',
      part: 'why',
      h: 'One 7 in each row',
      p: 'Two 7s can’t share a row, so the three 7s need three different rows. There are only three here, so {beam|rows 2, 5 and 8} get one each.',
      solo: 7,
      beams: [...columns, ...rows],
      open: SIX,
      keep: SIX,
    },
    {
      id: 'first-filling',
      part: 'why',
      h: 'The first way',
      p: 'The three 7s could go like this, one in each base column and one in each {beam|row}. Now push the 7 with the arrow down its column.',
      solo: 7,
      push: { ends: PUSH, way: 0 },
      beams: [...columns, ...rows],
    },
    {
      id: 'second-filling',
      part: 'why',
      h: 'The second way',
      p: 'The 7 on the left went down, so the other two went up. We don’t know which way is right, but {beam|rows 2, 5 and 8} always get a 7 in a pattern square.',
      solo: 7,
      push: { ends: PUSH, way: 1 },
      beams: [...columns, ...rows],
    },
    {
      id: 'contradiction',
      part: 'why',
      h: 'Try a different square',
      p: 'Pretend {open|this square} in {beam|row 5} is 7. It isn’t a pattern square. Now the two pattern squares in row 5 can’t be 7.',
      solo: 7,
      trial: { [PRETEND]: 7 },
      eyes: { [PRETEND]: 40 },
      cut: [40, 43],
      beams: [[PRETEND, 'row']],
      keep: [PRETEND, ...SIX],
    },
    {
      id: 'one-place-each',
      part: 'why',
      h: 'Two columns have one place left',
      p: 'Column 5 has only its bottom square left, so its 7 goes there. Column 8 has only its top square left, so its 7 goes there.',
      solo: 7,
      trial: { [PRETEND]: 7 },
      put: { 67: 7, 16: 7 },
      cut: [40, 43],
      beams: [
        [40, 'crail'],
        [16, 'crail', 0.15],
      ],
      keep: [PRETEND, ...SIX],
    },
    {
      id: 'breaks-a-rule',
      part: 'why',
      h: 'Column 2 has no place left',
      p: 'Both squares in {line|column 2} see one of those 7s, so neither can be 7. But every column needs a 7. So {open|this square} can’t be 7.',
      solo: 7,
      trial: { [PRETEND]: 7 },
      put: { 67: 7, 16: 7 },
      eyes: { 67: 64, 16: 10 },
      cut: [...LEFT, 40, 43],
      beams: [[10, 'crail'], row2, row8],
      keep: [PRETEND, ...SIX],
    },
    {
      id: 'your-move',
      part: 'why',
      h: 'Your move',
      p: 'Which other squares are in {beam|rows 2, 5 and 8}? Tap every 7 that has to go.',
      solo: 7,
      beams: rows,
      open: SIX,
      yours: {
        cut: CUT,
        pattern: SIX,
        no: {
          pattern: 'This 7 is in a {open|pattern square}, so it stays.',
          outside: 'This square isn’t in any of the three {beam|rows}, so its 7 can stay.',
        },
        right: 'One {open|pattern square} in each {beam|row} is 7, so no other square there can be 7.',
      },
    },
    {
      id: 'erase-zone',
      part: 'why',
      h: 'The erase zone',
      p: 'It’s the same for every other square in {beam|rows 2, 5 and 8}. Those squares are the <b>erase zone</b>. None of them can be 7.',
      solo: 7,
      beams: rows,
      open: SIX,
      cut: CUT,
      keep: [...SIX, ...CUT],
    },
    {
      id: 'erase',
      part: 'why',
      h: 'Erase four notes',
      p: 'Here are all the notes again. Four squares in the {beam|erase zone} have a 7 in their notes. Erase those 7s and keep the other notes.',
      beams: rows,
      open: SIX,
      cut: CUT,
      pop: true,
      keep: inRows,
    },
    {
      id: 'x-wing-connection',
      part: 'more',
      h: 'An X-Wing, one size up',
      p: 'An X-Wing has two base columns, and its corners fit in two rows. A Swordfish has three of each. You erase from the {beam|rows} in the same way.',
      solo: 7,
      gone: CUT,
      beams: [...columns, ...rows],
      open: SIX,
      keep: SIX,
    },
    {
      id: 'with-rows',
      part: 'more',
      g: G2,
      m: candidates(G2),
      n: 9,
      h: 'It works with rows too',
      p: 'On this board the number is 9, and the base lines are three {line|rows}. The pattern squares fit in three {beam|columns}, so you erase 9s from those.',
      solo: 9,
      beams: lines2,
      open: SEVEN2,
      cut: CUT2,
      keep: [...SEVEN2, ...CUT2],
    },
    {
      id: 'three-places',
      part: 'more',
      g: G2,
      m: candidates(G2),
      n: 9,
      h: 'Two or three places',
      p: 'The top {line|base row} has three places for 9, and the other two rows have two. That’s fine, as long as they all fit in the same three columns.',
      solo: 9,
      beams: lines2.slice(3),
      hi: SEVEN2,
      gone: CUT2,
      keep: SEVEN2,
    },
    {
      id: 'how-to-find',
      part: 'tip',
      h: 'How to find one',
      p: 'Pick a number and look for {line|columns} where it has only two or three places. You need three columns whose places all fit in the same three {beam|rows}.',
      solo: 7,
      gone: CUT,
      beams: [...columns, ...rows],
      open: SIX,
      keep: SIX,
    },
    {
      id: 'tip',
      part: 'tip',
      h: 'When to look',
      p: 'Swordfish are rare and take a while to find. Look for one only after pairs, pointing and X-Wings don’t help.',
      gone: CUT,
      open: SIX,
      keep: SIX,
    },
    {
      id: 'in-short',
      part: 'short',
      h: 'In short',
      p: 'If a number’s places in three {line|columns} all fit in the same three {beam|rows}, erase it from the rest of those rows.',
      solo: 7,
      beams: [...columns, ...rows],
      open: SIX,
      cut: CUT,
      keep: [...SIX, ...CUT],
    },
  ],
};
