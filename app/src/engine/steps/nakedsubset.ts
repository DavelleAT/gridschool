// Naked pairs, triples and quads, step by step: the 2 and 9 in column 3, then a pair in one row and
// one box, a triple and a quad.
import { grid, type LessonBeam, type StepLesson } from './format';

const G = grid('160008473748316529500047618010605340070103000000400180080761030627034801001800764');
// prettier-ignore
const M = [0,0,258,274,274,0,0,0,0,0,0,0,0,0,0,0,0,0,0,260,262,258,0,0,0,0,0,386,0,258,0,450,0,0,0,66,394,0,314,0,386,0,258,272,50,262,276,310,0,322,258,0,0,114,264,0,280,0,0,0,258,0,18,0,0,0,272,0,0,0,272,0,260,276,0,0,274,258,0,0,0];
/** the pair, and the squares in its column that still have a 2 or a 9 */
const [TOP, LOW] = [2, 29];
const PAIR = [TOP, LOW];
const CUT = { 20: [2, 9], 38: [2, 9], 47: [2, 9], 56: [9] };
/** the one the proof tries out: erasing leaves it one note */
const NEXT = 20;
const COLUMN = [2, 20, 29, 38, 47, 56];
const column: LessonBeam = [TOP, 'col'];
/** every square with just two notes */
const TWOS = M.flatMap((mask, i) => (mask.toString(2).replaceAll('0', '').length === 2 ? [i] : []));

/** a pair in one row and one box */
const G2 = grid('795006012021597600640201957157928000236754198080163725000305209572609030000002500');
// prettier-ignore
const M2 = [0,0,0,136,140,0,140,0,0,132,0,0,0,0,0,0,136,12,0,0,132,0,132,0,0,0,0,0,0,0,0,0,0,12,40,44,0,0,0,0,0,0,0,0,0,264,0,264,0,0,0,0,0,0,136,33,136,0,201,0,0,232,0,0,0,0,0,137,0,136,0,9,396,33,396,136,201,0,0,232,41];
const PAIR2 = [54, 56];

/** a triple: 38, 48 and 34, so no square has all three */
const G3 = grid('486713925197852364235649781342067050579000006861405270604070590900004617700006000');
// prettier-ignore
const M3 = [0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,257,0,0,129,0,384,0,0,0,7,134,129,137,12,0,0,0,0,0,260,0,0,0,260,0,3,0,7,0,129,0,0,134,0,18,132,22,134,0,0,0,0,0,19,132,279,390,0,136,12,134];
const TRIPLE = [74, 78, 79];
const ROW3 = [73, 74, 75, 76, 78, 79, 80];
const row3: LessonBeam = [TRIPLE[0] ?? 0, 'row'];

/** a quad: 567, 27, 26 and 2567 */
const G4 = grid('001482039890137540043965081005240817014378905080510403009600078000801394008790050');
// prettier-ignore
const M4 = [112,112,0,0,0,0,96,0,0,0,0,34,0,0,0,0,0,34,66,0,0,0,0,0,66,0,0,292,36,0,0,0,288,0,0,0,34,0,0,0,0,0,0,34,0,354,0,98,0,0,288,0,34,0,31,22,0,0,18,12,3,0,0,114,114,98,0,18,0,0,0,0,47,38,0,0,0,12,35,0,34];
const QUAD = [0, 18, 36, 63];

export const lesson: StepLesson = {
  g: G,
  m: M,
  end: 'Find a naked pair',
  pink: 'in the group',
  steps: [
    {
      id: 'look-in-area',
      part: 'what',
      h: 'Look down one column',
      p: 'This board has full notes. This {beam|column} has six empty squares, and each one shows the numbers it could still be.',
      beams: [column],
      keep: COLUMN,
    },
    {
      id: 'group',
      part: 'what',
      h: 'The same two notes',
      p: 'These two {open|squares} have 2 and 9 in their notes, and nothing else. That’s a <b>naked pair</b>. Like a naked single, it has no other notes to hide it.',
      beams: [column],
      open: PAIR,
      hi: { [TOP]: [2, 9], [LOW]: [2, 9] },
      keep: COLUMN,
    },
    {
      id: 'first-filling',
      part: 'why',
      h: 'The first way',
      p: 'What if the top one is 2? A {beam|column} can have only one 2, so the {open|other one} can’t be 2. It has only the 9 left, so it’s 9.',
      put: { [TOP]: 2 },
      eyes: { [TOP]: LOW },
      beams: [column],
      open: [LOW],
      cut: { [LOW]: [2] },
      keep: PAIR,
    },
    {
      id: 'second-filling',
      part: 'why',
      h: 'The second way',
      p: 'What if the top one is 9? Now the {open|other one} can’t be 9, so it’s 2. Those are the only two ways to fill the pair.',
      put: { [TOP]: 9 },
      eyes: { [TOP]: LOW },
      beams: [column],
      open: [LOW],
      cut: { [LOW]: [9] },
      keep: PAIR,
    },
    {
      id: 'digits-fill-group',
      part: 'why',
      h: 'Both numbers are used up',
      p: 'We don’t know yet which way is right, but it doesn’t matter. Both ways, these two {open|squares} use up the 2 and the 9 for this {beam|column}.',
      beams: [column],
      open: PAIR,
      hi: { [TOP]: [2, 9], [LOW]: [2, 9] },
      keep: PAIR,
    },
    {
      id: 'contradiction',
      part: 'why',
      h: 'Try a 2 somewhere else',
      p: 'Pretend {open|this square} is 2. It’s in the same {beam|column} as the pair, so neither square in the pair can be 2. They both have only a 9 left.',
      trial: { [NEXT]: 2 },
      eyes: { [NEXT]: LOW },
      beams: [column],
      cut: { [TOP]: [2], [LOW]: [2] },
      keep: [NEXT, ...PAIR],
    },
    {
      id: 'breaks-a-rule',
      part: 'why',
      h: 'That breaks a rule',
      p: 'Now the {beam|column} has two 9s, which isn’t allowed. So {open|this square} can’t be 2. It can’t be 9 either, because then the pair would be two 2s.',
      trial: { [NEXT]: 2 },
      bad: { [TOP]: 9, [LOW]: 9 },
      beams: [column],
      keep: [NEXT, ...PAIR],
    },
    {
      id: 'your-move',
      part: 'why',
      h: 'Your move',
      p: 'The {open|pair} uses up the 2 and the 9 in this {beam|column}. Tap every square that has to lose a note.',
      beams: [column],
      open: PAIR,
      keep: COLUMN,
      yours: {
        cut: CUT,
        pattern: PAIR,
        no: {
          pattern: 'This square is in the {open|pair}, so it keeps its 2 and 9.',
          outside: 'This square isn’t in the pair’s {beam|column}, so its notes can stay.',
        },
        right: 'No other square in the {beam|column} can be 2 or 9.',
      },
    },
    {
      id: 'erase-zone',
      part: 'why',
      h: 'The erase zone',
      p: 'It’s the same for every other square in the {beam|column}. We call those squares the <b>erase zone</b>. None of them can be 2 or 9.',
      beams: [column],
      open: PAIR,
      cut: CUT,
      keep: COLUMN,
    },
    {
      id: 'erase',
      part: 'why',
      h: 'Erase the 2s and 9s',
      p: 'Four squares in the {beam|erase zone} still have a 2 or a 9 in their notes. Erase those. The {open|pair} keeps its notes.',
      beams: [column],
      open: PAIR,
      cut: CUT,
      pop: true,
      keep: COLUMN,
    },
    {
      id: 'new-single',
      part: 'why',
      h: 'Now one square is solved',
      p: 'This {open|square} had 2, 3 and 9 in its notes. Now it has only 3, so it’s a naked single and the 3 goes in.',
      beams: [column],
      gone: CUT,
      open: [NEXT],
      pink: 'naked single',
      hi: { [NEXT]: [3] },
      keep: COLUMN,
    },
    {
      id: 'shared-box',
      part: 'more',
      h: 'Check the box too',
      p: 'On this board, the pair is in one {beam|row} and also in one {beam|box}. So 4 and 8 are used up in both. Erase them from the rest of the row and the rest of the box.',
      g: G2,
      m: M2,
      beams: [
        [PAIR2[0] ?? 0, 'row'],
        [PAIR2[0] ?? 0, 'box', 0.2],
      ],
      open: PAIR2,
      cut: { 58: [4, 8], 61: [4, 8], 72: [4, 8], 74: [4, 8] },
      pop: true,
      keep: [54, 55, 56, 58, 61, 72, 73, 74],
    },
    {
      id: 'group-example-3',
      was: ['turned-board'],
      part: 'more',
      h: 'Three squares, three numbers',
      p: 'It works with three as well. On this board, three {open|squares} in the {beam|row} have only 3, 4 and 8 in their notes. That’s a <b>naked triple</b>.',
      g: G3,
      m: M3,
      beams: [row3],
      open: TRIPLE,
      keep: ROW3,
    },
    {
      id: 'triple-count',
      part: 'more',
      h: 'They don’t need all three',
      p: 'None of these {open|squares} has all three numbers. The first has 3 and 8, the next 4 and 8, the last 3 and 4. Count the numbers: still only three in all.',
      g: G3,
      m: M3,
      beams: [row3],
      open: TRIPLE,
      keep: TRIPLE,
    },
    {
      id: 'triple-erase',
      part: 'more',
      h: 'Erase from the rest of the row',
      p: 'Three squares need three numbers, so 3, 4 and 8 are used up here. Erase them from the other squares in the {beam|row}.',
      g: G3,
      m: M3,
      beams: [row3],
      open: TRIPLE,
      cut: { 75: [3], 76: [3, 8], 80: [3, 8] },
      pop: true,
      keep: ROW3,
    },
    {
      id: 'group-sizes',
      was: ['group-example-4'],
      part: 'more',
      h: 'Four squares, four numbers',
      p: 'Four {open|squares} can do it too. These have only 2, 5, 6 and 7 between them, so it’s a <b>naked quad</b>. Erase those four from the rest of the {beam|column}.',
      g: G4,
      m: M4,
      beams: [[0, 'col']],
      open: QUAD,
      cut: { 27: [6], 45: [2, 6, 7], 54: [2, 5], 72: [2, 6] },
      keep: [...QUAD, 27, 45, 54, 72],
    },
    {
      id: 'naked-single-connection',
      part: 'more',
      h: 'The same idea every time',
      p: 'We call a pair, triple or quad a <b>group</b>: as many squares as numbers. A naked single, like this 3, is the same idea at its smallest.',
      gone: CUT,
      beams: [column],
      open: PAIR,
      hi: { [NEXT]: [3] },
      keep: [NEXT, ...PAIR],
    },
    {
      id: 'center-marks-connection',
      part: 'more',
      after: 'center',
      h: 'With center notes',
      p: 'If you use center notes, a naked pair looks like this: two {open|squares} in one {beam|column} with the same two center notes.',
      g: G,
      beams: [column],
      open: PAIR,
      center: { [TOP]: [2, 9], [LOW]: [2, 9] },
    },
    {
      id: 'tip',
      part: 'tip',
      h: 'Where to start',
      p: 'Start with squares that have just two notes. Look for another with the same two in its row, column or box. If there’s nothing to erase, move on.',
      keep: TWOS,
      open: PAIR,
    },
    {
      id: 'in-short',
      part: 'short',
      h: 'In short',
      p: 'If two {open|squares} in a row, column or box have only the same two notes, erase those numbers from every other square that sees both. Three or four work too.',
      beams: [column],
      open: PAIR,
      cut: CUT,
      keep: COLUMN,
    },
  ],
};
