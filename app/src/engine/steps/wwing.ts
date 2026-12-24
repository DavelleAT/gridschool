// W-Wing, step by step. The board and the erase zone's step are the approved mock's. The two wings, the strong link that
// ties them and the square they both see are the corners of a rectangle.
import { candidates } from '../solver';
import { grid, type LessonBeam, type StepLesson } from './format';

const G = grid('108625004000917280920348610241706850009152046000480021090861532006204100012500460');
/** some notes are already erased, so the bottom wing is down to two */
// prettier-ignore
const M = [0,68,0,0,0,0,260,320,0,60,52,28,0,0,0,0,0,20,0,0,80,0,0,0,0,0,80,0,0,0,0,260,0,0,0,260,196,196,0,0,0,0,68,0,0,116,48,84,0,0,260,320,0,0,72,0,72,0,0,0,0,0,0,148,148,0,0,68,0,0,320,448,132,0,0,0,324,260,0,0,192];
/** another board, for a link in a row: the wings have 5 and 9, and the link is on 9 */
const G2 = grid('6.28435.7748951236.357268..369572481..169437..741386....32671.8..7485963..631972.');

/** the wings have 3 and 7; the ends of the strong link on 7 are in column 8 */
const [TOP, BOTTOM] = [1, 67];
const [TOP_END, BOTTOM_END] = [7, 70];
const WINGS = [TOP, BOTTOM],
  ENDS = [TOP_END, BOTTOM_END];
const FOUR = [...WINGS, ...ENDS];
/** the square that sees both wings */
const TARGET = 64;
const LINK = [[TOP_END, BOTTOM_END]] as const;
const link = { ring: ENDS, hi: ENDS, hn: 7, lines: LINK, tie: true } as const;
const pattern = { lit: WINGS, ...link };
const topRow: LessonBeam = [TOP_END, 'row'];
const bottomRow: LessonBeam = [BOTTOM_END, 'row', 0.15];
/** what the target sees the wings along */
const SEES: LessonBeam[] = [
  [TOP, 'col'],
  [BOTTOM, 'row', 0.15],
];

const WINGS2 = [52, 55],
  ENDS2 = [1, 7],
  TARGET2 = 61;

export const lesson: StepLesson = {
  g: G,
  m: M,
  n: 3,
  quiet: true,
  end: 'Find a W-Wing',
  pink: 'sees both wings',
  green: 'wing',
  steps: [
    {
      id: 'wings',
      part: 'what',
      h: 'The same two notes',
      p: 'A W-Wing starts from two squares with the same two notes. These {lit|green squares} both have just 3 and 7. We call them the <b>wings</b>.',
      lit: WINGS,
      keep: WINGS,
    },
    {
      id: 'separate-wings',
      part: 'what',
      h: 'They don’t see each other',
      p: 'The {lit|wings} don’t share a row, column or box, so they aren’t a naked pair. They could both be 3, or both 7. Something has to tie them together.',
      lit: WINGS,
      keep: WINGS,
    },
    {
      id: 'strong-link',
      part: 'what',
      h: 'A strong link on 7',
      p: 'Here’s what ties them. In column 8, only two squares could be 7. That’s a strong link, so one of its two {line|ends} has to be 7.',
      ...pattern,
      keep: FOUR,
    },
    {
      id: 'wings-see-ends',
      part: 'what',
      h: 'Each end sees a wing',
      p: 'The top {line|end} is in the same {beam|row} as the top {lit|wing}. The bottom end is in the same {beam|row} as the bottom wing. That makes this a W-Wing.',
      ...pattern,
      beams: [topRow, bottomRow],
      keep: FOUR,
    },
    {
      id: 'first-link-end',
      part: 'why',
      h: 'Say the top end is 7',
      p: 'Then the top wing, in the same {beam|row}, can’t be 7. It has only the 3 left, so it’s 3.',
      put: { [TOP_END]: 7, [TOP]: 3 },
      eyes: { [TOP_END]: TOP },
      beams: [topRow],
      keep: FOUR,
    },
    {
      id: 'second-link-end',
      part: 'why',
      h: 'Say the bottom end is 7',
      p: 'If the top end isn’t 7, the bottom one is. Then the bottom wing, in the same {beam|row}, can’t be 7. So this time that wing is 3.',
      put: { [BOTTOM_END]: 7, [BOTTOM]: 3 },
      eyes: { [BOTTOM_END]: BOTTOM },
      beams: [[BOTTOM_END, 'row']],
      keep: FOUR,
    },
    {
      id: 'wing-has-digit',
      part: 'why',
      h: 'One wing is always 3',
      p: 'One {line|end} of the link has to be 7, and either one makes a {lit|wing} 3. You don’t know which wing yet, but at least one of them is 3.',
      ...pattern,
      keep: FOUR,
    },
    {
      id: 'contradiction',
      part: 'why',
      h: 'Try a square that sees both',
      p: 'Pretend {open|this square} is 3. One wing is in its {beam|column} and the other is in its {beam|row}, so neither {lit|wing} can be 3.',
      trial: { [TARGET]: 3 },
      eyes: { [TARGET]: TOP },
      cut: WINGS,
      ...pattern,
      beams: [
        [TARGET, 'col'],
        [TARGET, 'row', 0.15],
      ],
      keep: [...FOUR, TARGET],
    },
    {
      id: 'breaks-a-rule',
      part: 'why',
      h: 'The strong link breaks',
      p: 'Now both wings are 7. Each one sees an {line|end} of the link, so neither end can be 7. But one of them has to be. So {open|this square} can’t be 3.',
      trial: { [TARGET]: 3 },
      put: { [TOP]: 7, [BOTTOM]: 7 },
      eyes: { [TOP]: TOP_END, [BOTTOM]: BOTTOM_END },
      cut: { [TOP_END]: [7], [BOTTOM_END]: [7] },
      ring: ENDS,
      lines: LINK,
      tie: true,
      beams: [topRow, bottomRow],
      keep: [...FOUR, TARGET],
    },
    {
      id: 'erase-zone',
      part: 'why',
      h: 'The erase zone',
      p: 'The {line|strong link} on 7 means at least one of the {lit|wings} is 3. The {open|pink square} sees both, so it can’t be 3.',
      ...pattern,
      open: [TARGET],
      cut: [TARGET],
      beams: SEES,
      keep: [...FOUR, TARGET],
    },
    {
      id: 'erase',
      part: 'why',
      h: 'Erase the 3',
      p: 'Erase the 3 from the {open|square} that sees both {lit|wings}, and keep its other notes.',
      ...pattern,
      open: [TARGET],
      cut: [TARGET],
      pop: true,
      beams: SEES,
      keep: [...FOUR, TARGET],
    },
    {
      id: 'which-number',
      part: 'careful',
      h: 'Which number goes?',
      p: 'The {lit|wings} have two numbers. The {line|strong link} is on one of them, the 7. The number you erase is always the other one, the 3.',
      ...pattern,
      gone: [TARGET],
      keep: FOUR,
    },
    {
      id: 'xy-wing-connection',
      part: 'more',
      h: 'Like an XY-Wing',
      p: 'In an XY-Wing, a pivot makes sure one wing has the number. Here the {line|strong link} does that job. After that, you erase in the same way.',
      ...pattern,
      gone: [TARGET],
      keep: FOUR,
    },
    {
      id: 'link-in-row',
      part: 'more',
      g: G2,
      m: candidates(G2),
      n: 5,
      h: 'The link can be in a row',
      p: 'These {lit|wings} have 5 and 9, and the {line|strong link} is on 9, in row 1. Each end sees a wing down its column. So the {open|pink square} loses its 5.',
      lit: WINGS2,
      ring: ENDS2,
      hi: ENDS2,
      hn: 9,
      lines: [[1, 7]],
      tie: true,
      open: [TARGET2],
      cut: [TARGET2],
      keep: [...WINGS2, ...ENDS2, TARGET2],
    },
    {
      id: 'tip',
      part: 'tip',
      h: 'How to find one',
      p: 'When two {lit|squares} that don’t see each other have the same two notes, look for a {line|strong link} on one of those numbers, with an end near each.',
      ...pattern,
      gone: [TARGET],
      keep: FOUR,
    },
    {
      id: 'in-short',
      part: 'short',
      h: 'In short',
      p: 'When a {line|strong link} ties two {lit|wings} with the same two notes, squares that see both wings lose the {open|other number}.',
      ...pattern,
      open: [TARGET],
      cut: [TARGET],
      keep: [...FOUR, TARGET],
    },
  ],
};
