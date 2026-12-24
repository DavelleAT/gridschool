// XYZ-Wing, step by step. The board is one from the app with its columns and numbers moved around. One wing is far along
// the pivot's row, the other is in its box, and the XYZ-Wing is the only pattern on the board that erases anything.
import { candidates } from '../solver';
import { grid, type LessonBeam, type StepLesson } from './format';

const G = grid('8564193273.1.....62.76.....174326589983541672625987..3.18.6.93..691..2.8432895761');
/** another board, with a wing in the pivot's column: the number all three have is 9 */
const G2 = grid('.672...355.4...6.23216....4613472958...3.1..6...86.3.117...8..34391265872.......9');

/** the pivot has 4, 5 and 9; one wing has 4 and 9, in its row, and the other 4 and 5, in its box */
const [PIVOT, ROW, BOX] = [16, 10, 26];
const WINGS = [ROW, BOX];
const THREE = [PIVOT, ...WINGS];
/** the square that sees all three, and one that sees both wings but not the pivot */
const [TARGET, NEAR] = [15, 19];
const FOUR = [...THREE, TARGET];
const row: LessonBeam = [PIVOT, 'row'];
const box: LessonBeam = [PIVOT, 'box', 0.15];
const pattern = { ring: [PIVOT], hi: { [PIVOT]: [4] }, lit: WINGS };

const [PIVOT2, COLUMN2, BOX2] = [23, 50, 12];
const CUT2 = [5, 14];

export const lesson: StepLesson = {
  g: G,
  m: candidates(G),
  n: 4,
  quiet: true,
  end: 'Find an XYZ-Wing',
  pink: 'sees all three',
  ringed: 'pivot',
  green: 'wing',
  steps: [
    {
      id: 'pivot',
      part: 'what',
      h: 'A pivot with three notes',
      p: 'An XYZ-Wing is like an XY-Wing, but its {line|pivot} has three notes instead of two. This one has 4, 5 and 9.',
      ring: [PIVOT],
      hi: { [PIVOT]: [4, 5, 9] },
      keep: [PIVOT],
    },
    {
      id: 'wings',
      part: 'what',
      h: 'Two wings',
      p: 'The {line|pivot} sees two {lit|wings} with two notes each: one in its {beam|row}, one in its {beam|box}. All their notes are numbers the pivot has too.',
      ...pattern,
      hi: { [PIVOT]: [4, 5, 9] },
      beams: [row, box],
      keep: THREE,
    },
    {
      id: 'shared-digit',
      part: 'what',
      h: 'All three have a 4',
      p: 'One {lit|wing} has 4 and 9, the other 4 and 5. So the 4 is in both wings and in the {line|pivot}. That’s the number you’ll erase somewhere else.',
      ...pattern,
      keep: THREE,
    },
    {
      id: 'first-pivot-digit',
      part: 'why',
      h: 'Say the pivot is 9',
      p: 'To see why, try each number the pivot could be. If it’s 9, the wing in its {beam|row} can’t be 9. It has only the 4 left, so it’s 4.',
      put: { [PIVOT]: 9, [ROW]: 4 },
      eyes: { [PIVOT]: ROW },
      beams: [row],
      keep: THREE,
    },
    {
      id: 'second-pivot-digit',
      part: 'why',
      h: 'Say it’s 5',
      p: 'If the pivot is 5, the wing in its {beam|box} can’t be 5. It has only the 4 left, so now that wing is 4.',
      put: { [PIVOT]: 5, [BOX]: 4 },
      eyes: { [PIVOT]: BOX },
      beams: [[PIVOT, 'box']],
      keep: THREE,
    },
    {
      id: 'third-pivot-digit',
      part: 'why',
      h: 'Or say it’s 4',
      p: 'The pivot has one more note, the 4. If the pivot is 4, then the 4 is right there, in the pivot itself.',
      put: { [PIVOT]: 4 },
      eyes: { [PIVOT]: 'around' },
      keep: THREE,
    },
    {
      id: 'one-of-three-has-digit',
      part: 'why',
      h: 'One of the three is always 4',
      p: 'Those are all the numbers the {line|pivot} could be. Each time, the 4 is in the pivot or in a {lit|wing}. You don’t know which one yet.',
      ...pattern,
      keep: THREE,
    },
    {
      id: 'contradiction',
      part: 'why',
      h: 'Try a square that sees all three',
      p: 'Pretend {open|this square} is 4. It’s in the same {beam|row} or the same {beam|box} as all three, so none of them can be 4.',
      trial: { [TARGET]: 4 },
      eyes: { [TARGET]: 'around' },
      cut: THREE,
      lit: WINGS,
      ring: [PIVOT],
      beams: [
        [TARGET, 'row'],
        [TARGET, 'box', 0.15],
      ],
      keep: FOUR,
    },
    {
      id: 'breaks-a-rule',
      part: 'why',
      h: 'Nothing is left for the pivot',
      p: 'Now the wings have to be 9 and 5. The {line|pivot} sees them both, so it can’t be 9 or 5 either. It has no notes left, so {open|this square} can’t be 4.',
      trial: { [TARGET]: 4 },
      put: { [ROW]: 9, [BOX]: 5 },
      eyes: { [ROW]: PIVOT, [BOX]: PIVOT },
      cut: { [PIVOT]: [4, 5, 9] },
      ring: [PIVOT],
      beams: [row, box],
      keep: FOUR,
    },
    {
      id: 'erase-zone',
      part: 'why',
      h: 'The erase zone',
      p: 'The <b>erase zone</b> is every square that sees the {line|pivot} and both {lit|wings}. None of them can be 4. Here, {open|one of them} has a 4 in its notes.',
      ...pattern,
      open: [TARGET],
      cut: [TARGET],
      beams: [row, box],
      keep: FOUR,
    },
    {
      id: 'erase',
      part: 'why',
      h: 'Erase the 4',
      p: 'Erase the 4 from the {open|square} that sees all three. The {line|pivot} and the {lit|wings} keep their notes.',
      ...pattern,
      open: [TARGET],
      cut: [TARGET],
      pop: true,
      beams: [row, box],
      keep: FOUR,
    },
    {
      id: 'new-single',
      part: 'why',
      h: 'Now one square is solved',
      p: 'This {open|square} had 4 and 8 in its notes. Now it has only 8, so it’s a naked single and the 8 goes in.',
      open: [TARGET],
      pink: 'one note left',
      hi: { [TARGET]: [8] },
      gone: [TARGET],
      keep: FOUR,
    },
    {
      id: 'xy-wing-connection',
      part: 'careful',
      h: 'Not quite an XY-Wing',
      p: 'In an XY-Wing, the shared number is always in one of the {lit|wings}. Here it can be in the {line|pivot} instead, because the pivot has a 4 too.',
      ...pattern,
      gone: [TARGET],
      keep: THREE,
    },
    {
      id: 'pivot-must-see',
      part: 'careful',
      h: 'It has to see the pivot too',
      p: 'This {open|square} sees both {lit|wings}, but not the {line|pivot}. If the pivot is the 4, this square could still be 4 as well. So it keeps its note.',
      ...pattern,
      open: [NEAR],
      pink: 'sees both wings, but not the pivot',
      gone: [TARGET],
      beams: [
        [NEAR, 'col'],
        [NEAR, 'row', 0.15],
      ],
      keep: [...THREE, NEAR],
    },
    {
      id: 'wing-in-column',
      part: 'more',
      g: G2,
      m: candidates(G2),
      n: 9,
      h: 'It works with columns too',
      p: 'Here all three have a 9, and one {lit|wing} is down the pivot’s {beam|column}. Two {open|squares} see all three, so erase both of their 9s.',
      ring: [PIVOT2],
      hi: { [PIVOT2]: [9] },
      lit: [COLUMN2, BOX2],
      beams: [[PIVOT2, 'col']],
      open: CUT2,
      cut: CUT2,
      keep: [PIVOT2, COLUMN2, BOX2, ...CUT2],
    },
    {
      id: 'tip',
      part: 'tip',
      h: 'How to find one',
      p: 'Start from a square with three notes. Look for two {lit|wings} it sees, each with two of its numbers. One wing is always in the {line|pivot}’s own {beam|box}.',
      ...pattern,
      gone: [TARGET],
      beams: [[PIVOT, 'box']],
      keep: THREE,
    },
    {
      id: 'in-short',
      part: 'short',
      h: 'In short',
      p: 'The {line|pivot} has three numbers, and each {lit|wing} has two of them. Erase the one they all share from any {open|square} that sees all three.',
      ...pattern,
      hi: { [PIVOT]: [4, 5, 9] },
      open: [TARGET],
      cut: [TARGET],
      keep: FOUR,
    },
  ],
};
