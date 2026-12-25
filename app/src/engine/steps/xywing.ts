// XY-Wing, step by step. The board is one from the app with its rows, columns and numbers moved around, so the pivot, the
// two wings and the square they both see are the four corners of a rectangle: rows 2 and 8, columns 2 and 8.
import { candidates } from '../solver';
import { grid, type LessonBeam, type StepLesson } from './format';

const G = grid('298147356...8359.253.926..1856294713...581694.1.763.2..8.419......378..9.4.6521..');
/** another board, with one wing in the pivot's box: the wings share a 4 */
const G2 = grid('2.18..3.7874931256..572.81.9563724811..69.57...71..6..5.92671.8712483965...51972.');

/** the pivot has 4 and 7; one wing has 6 and 7, in its row, and the other 4 and 6, in its column */
const [PIVOT, ACROSS, DOWN] = [16, 10, 70];
const WINGS = [ACROSS, DOWN];
/** the square that sees both wings, and one with a 6 that sees only one */
const [TARGET, NEAR] = [64, 61];
const THREE = [PIVOT, ...WINGS];
const FOUR = [...THREE, TARGET];
const pivotRow: LessonBeam = [PIVOT, 'row'];
const pivotColumn: LessonBeam = [PIVOT, 'col', 0.15];
/** what the target sees the wings along */
const SEES: LessonBeam[] = [
  [ACROSS, 'col'],
  [DOWN, 'row', 0.15],
];
const pattern = { ring: [PIVOT], hi: { [PIVOT]: [4, 7] }, lit: WINGS };

const [PIVOT2, BOX2, FAR2] = [38, 45, 41];
const CUT2 = [37, 49, 50];

export const lesson: StepLesson = {
  g: G,
  m: candidates(G),
  n: 6,
  quiet: true,
  end: 'Find an XY-Wing',
  pink: 'sees both wings',
  ringed: 'pivot',
  green: 'wing',
  steps: [
    {
      id: 'pivot',
      part: 'what',
      h: 'Start with two notes',
      p: 'An XY-Wing uses three squares to erase a note. It starts from a {line|square} with just two notes, like 4 and 7 here. We call it the <b>pivot</b>.',
      ring: [PIVOT],
      hi: { [PIVOT]: [4, 7] },
      keep: [PIVOT],
    },
    {
      id: 'wings',
      part: 'what',
      h: 'Two wings',
      p: 'The {line|pivot} sees these two {lit|green squares}, one in its {beam|row} and one in its {beam|column}. They have two notes each too. We call them the <b>wings</b>.',
      ...pattern,
      beams: [pivotRow, pivotColumn],
      keep: THREE,
    },
    {
      id: 'shared-digit',
      part: 'what',
      h: 'Both wings have a 6',
      p: 'Each {lit|wing} has one number from the {line|pivot}: the 7 in one, the 4 in the other. The other note is a 6 in both wings, and the pivot has no 6.',
      ...pattern,
      keep: THREE,
    },
    {
      id: 'first-pivot-digit',
      part: 'why',
      h: 'Say the pivot is 7',
      p: 'Then the wing in its {beam|row} can’t be 7. That wing has only the 6 left, so it’s 6.',
      put: { [PIVOT]: 7, [ACROSS]: 6 },
      eyes: { [PIVOT]: ACROSS },
      beams: [pivotRow],
      keep: THREE,
    },
    {
      id: 'second-pivot-digit',
      part: 'why',
      h: 'Say it’s 4',
      p: 'Now say the pivot is 4. Then the wing in its {beam|column} can’t be 4. It has only the 6 left, so this time the other wing is 6.',
      put: { [PIVOT]: 4, [DOWN]: 6 },
      eyes: { [PIVOT]: DOWN },
      beams: [[PIVOT, 'col']],
      keep: THREE,
    },
    {
      id: 'wing-has-digit',
      part: 'why',
      h: 'One wing is always 6',
      p: 'The {line|pivot} has to be 4 or 7, and either one makes a {lit|wing} 6. You don’t know which wing yet, but there’s always a 6 in one of them.',
      ...pattern,
      keep: THREE,
    },
    {
      id: 'your-move',
      part: 'why',
      h: 'Your move',
      p: 'Which other square sees both {lit|wings}? Tap the 6 that has to go.',
      ...pattern,
      yours: {
        cut: [TARGET],
        pattern: WINGS,
        both: [ACROSS, DOWN],
        no: {
          pattern: 'This 6 is in a {lit|wing}, so it stays.',
          one: 'This square sees only one {lit|wing}, so its 6 can stay.',
          outside: 'This square doesn’t see either {lit|wing}, so its 6 can stay.',
        },
        right: 'It sees both {lit|wings}, and one of them is always 6.',
      },
    },
    {
      id: 'contradiction',
      part: 'why',
      h: 'Try a square that sees both',
      p: 'Pretend {open|this square} is 6. One wing is in its {beam|column} and the other is in its {beam|row}, so neither {lit|wing} can be 6.',
      trial: { [TARGET]: 6 },
      eyes: { [TARGET]: ACROSS },
      cut: WINGS,
      lit: WINGS,
      ring: [PIVOT],
      beams: [
        [TARGET, 'col'],
        [TARGET, 'row', 0.15],
      ],
      keep: FOUR,
    },
    {
      id: 'breaks-a-rule',
      part: 'why',
      h: 'Nothing is left for the pivot',
      p: 'Now the wings have to be 7 and 4. The {line|pivot} sees them both, so it can’t be 7 or 4, and those were its only notes. So {open|this square} can’t be 6.',
      trial: { [TARGET]: 6 },
      put: { [ACROSS]: 7, [DOWN]: 4 },
      eyes: { [ACROSS]: PIVOT, [DOWN]: PIVOT },
      cut: { [PIVOT]: [4, 7] },
      ring: [PIVOT],
      beams: [pivotRow, pivotColumn],
      keep: FOUR,
    },
    {
      id: 'erase-zone',
      part: 'why',
      h: 'The erase zone',
      p: 'No square that sees both {lit|wings} can be the 6 they share. Those squares are the <b>erase zone</b>. Here, {open|one of them} has a 6 in its notes.',
      ...pattern,
      open: [TARGET],
      cut: [TARGET],
      beams: SEES,
      keep: FOUR,
    },
    {
      id: 'erase',
      part: 'why',
      h: 'Erase the 6',
      p: 'Erase the 6 from the {open|square} that sees both {lit|wings}, and keep its other note. The pivot and the wings keep all of theirs.',
      ...pattern,
      open: [TARGET],
      cut: [TARGET],
      pop: true,
      beams: SEES,
      keep: FOUR,
    },
    {
      id: 'new-single',
      part: 'why',
      h: 'Now one square is solved',
      p: 'This {open|square} had 2 and 6 in its notes. Now it has only 2, so it’s a naked single and the 2 goes in.',
      open: [TARGET],
      pink: 'one note left',
      hi: { [TARGET]: [2] },
      gone: [TARGET],
      keep: FOUR,
    },
    {
      id: 'one-wing',
      part: 'careful',
      h: 'One wing isn’t enough',
      p: 'This {open|square} has a 6 too, but it sees only one {lit|wing}. The 6 could be in the other wing, so this square keeps its note.',
      ...pattern,
      open: [NEAR],
      pink: 'sees only one wing',
      gone: [TARGET],
      keep: [...THREE, NEAR],
    },
    {
      id: 'wing-in-box',
      part: 'more',
      g: G2,
      m: candidates(G2),
      n: 4,
      h: 'A wing can be close by',
      p: 'On this board the {lit|wings} share a 4, and one is in the pivot’s own {beam|box}. That’s fine too. Now three {open|squares} see both wings, so three 4s go.',
      ring: [PIVOT2],
      hi: { [PIVOT2]: [3, 8] },
      lit: [FAR2, BOX2],
      beams: [[PIVOT2, 'box']],
      open: CUT2,
      cut: CUT2,
      keep: [PIVOT2, FAR2, BOX2, ...CUT2],
    },
    {
      id: 'tip',
      part: 'tip',
      h: 'How to find one',
      p: 'Try each square with two notes as the {line|pivot}. Look for two {lit|wings} it sees: each has one of its two numbers, plus the same new number.',
      ...pattern,
      gone: [TARGET],
      keep: THREE,
    },
    {
      id: 'in-short',
      part: 'short',
      h: 'In short',
      p: 'Each {lit|wing} has a different number from the {line|pivot}, plus one they share. Erase the shared number from any {open|square} that sees both wings.',
      ...pattern,
      open: [TARGET],
      cut: [TARGET],
      keep: FOUR,
    },
  ],
};
