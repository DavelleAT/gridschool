// Empty Rectangle, step by step. The board is one from the app with its rows, columns and numbers moved around: the box
// is in the bottom left corner, and its row, its column and the strong link make a big shape with one square to erase.
import { candidates } from '../solver';
import { grid, type LessonBeam, type StepLesson } from './format';

const G = grid('..4..13..21.....6..6.95......1.94..8...1859....87..415.7..........51879218.......');
/** another board, with the strong link in a column: its number is 4 */
const G2 = grid('.82....59..13947....7825...716589234..463..7.8..47........4361.1..95.....7...8...');

/** the box's 5s: in its row only, in both, in its column only */
const [ROW, BOTH, COL] = [54, 56, 74];
const BOX = [ROW, BOTH, COL];
/** the box's other four squares: the empty rectangle */
const RECT = [63, 64, 72, 73];
/** the strong link's near end and far end, and the square that loses its 5 */
const [NEAR, FAR] = [11, 15];
const ENDS = [NEAR, FAR];
const LOSES = 60;
const ALL = [...BOX, ...ENDS];

const box: LessonBeam = [BOTH, 'box'];
const row7: LessonBeam = [BOTH, 'row'];
const column3: LessonBeam = [BOTH, 'col'];
const column7: LessonBeam = [FAR, 'col', 0.15];
const cross: LessonBeam[] = [row7, column7];
const link = { ring: ENDS, lines: [[NEAR, FAR]], tie: true } as const;
/** the squares in row 7 and column 7 */
const CROSS = [54, 55, 56, 57, 58, 59, 60, 61, 62, 6, 15, 24, 33, 42, 51, 69, 78];

const BOX2 = [6, 24, 25];
const ENDS2 = [19, 64];

export const lesson: StepLesson = {
  g: G,
  m: candidates(G),
  n: 5,
  quiet: true,
  end: 'Find an Empty Rectangle',
  steps: [
    {
      id: 'one-digit',
      part: 'what',
      h: 'One number at a time',
      p: 'An Empty Rectangle uses one box and one strong link to erase a note. Here the number is 5, so only the 5s in the notes are showing.',
      solo: 5,
    },
    {
      id: 'box-notes',
      part: 'what',
      h: 'Start with a box',
      p: 'Look at the 5s in the {beam|bottom-left box}. It could have its 5 in any of these three {open|squares}.',
      solo: 5,
      beams: [box],
      open: BOX,
      keep: BOX,
    },
    {
      id: 'row-and-column',
      part: 'what',
      h: 'One row and one column',
      p: 'All of the box’s {open|5s} are in {beam|row 7} or {beam|column 3}. One of them is in both, where the row and the column cross.',
      solo: 5,
      beams: [row7, column3],
      open: BOX,
      keep: BOX,
    },
    {
      id: 'empty-rectangle',
      part: 'what',
      h: 'The empty rectangle',
      p: 'The box’s other four {lit|squares} have no 5 at all. Together they’re the <b>empty rectangle</b>: it’s empty of 5s, even if it has other numbers in it.',
      solo: 5,
      open: BOX,
      lit: RECT,
      keep: BOX,
    },
    {
      id: 'box-row',
      part: 'why',
      h: 'The box’s 5 could be in the row',
      p: 'The box needs a 5. It could go in {beam|row 7}, in one of these two {open|squares}.',
      solo: 5,
      beams: [row7],
      open: [ROW, BOTH],
      keep: [ROW, BOTH],
    },
    {
      id: 'box-column',
      part: 'why',
      h: 'Or it could be in the column',
      p: 'Or it could go in {beam|column 3}, in one of these two {open|squares}. There’s nowhere else in the box, because the {lit|rectangle} has no 5s.',
      solo: 5,
      beams: [column3],
      open: [BOTH, COL],
      lit: RECT,
      keep: [BOTH, COL],
    },
    {
      id: 'other-line',
      part: 'why',
      h: 'Not the column? Then the row',
      p: 'Say there’s a 5 higher up in {beam|column 3}. Then the box’s 5 can’t be in that column, so it has to be in {beam|row 7}.',
      solo: 5,
      put: { [NEAR]: 5 },
      eyes: { [NEAR]: BOTH },
      cut: [BOTH, COL],
      beams: [column3, [ROW, 'row', 0.3]],
      open: [ROW],
      keep: [NEAR, ...BOX],
    },
    {
      id: 'strong-link',
      part: 'why',
      h: 'Now find a strong link',
      p: 'Now look outside the box. In {beam|row 2}, only two squares could be 5. That’s a {line|strong link}.',
      solo: 5,
      beams: [[NEAR, 'row']],
      ...link,
      hi: ALL,
      lit: BOX,
      keep: ALL,
    },
    {
      id: 'near-and-far-ends',
      part: 'why',
      h: 'The near end and the far end',
      p: 'One end is in {beam|column 3}, in line with the box. That’s the <b>near end</b>. The other one, in {beam|column 7}, is the <b>far end</b>.',
      solo: 5,
      beams: [column3, column7],
      ...link,
      hi: ALL,
      lit: BOX,
      keep: ALL,
    },
    {
      id: 'near-end',
      part: 'why',
      h: 'Say the near end is 5',
      p: 'Then the box’s 5 can’t be in {beam|column 3}, so it’s in {beam|row 7}. From there it sees {open|this square}, so this square can’t be 5.',
      solo: 5,
      put: { [NEAR]: 5, [ROW]: 5 },
      eyes: { [ROW]: LOSES },
      cut: [BOTH, COL, LOSES],
      open: [LOSES],
      beams: [column3, row7],
      keep: [...ALL, LOSES],
    },
    {
      id: 'far-end',
      part: 'why',
      h: 'Say the far end is 5',
      p: 'If the near end isn’t 5, the far end is. It sees {open|the same square}, down {beam|column 7}. So this way, that square can’t be 5 either.',
      solo: 5,
      put: { [FAR]: 5 },
      eyes: { [FAR]: LOSES },
      cut: [NEAR, LOSES],
      open: [LOSES],
      beams: [column7],
      keep: [...ALL, LOSES],
    },
    {
      id: 'sees-both',
      was: ['notes-back'],
      part: 'why',
      h: 'Either way, it can’t be 5',
      p: 'One end of the {line|strong link} has to be 5. Whichever end it is, {open|this square} sees a 5, so it can never be 5.',
      solo: 5,
      beams: cross,
      ...link,
      hi: ALL,
      lit: BOX,
      open: [LOSES],
      cut: [LOSES],
      keep: [...ALL, LOSES],
    },
    {
      id: 'contradiction',
      part: 'why',
      h: 'Check it the other way around',
      p: 'Pretend {open|this square} is 5. Then the far end, in {beam|column 7}, can’t be 5, and neither can the box’s squares in {beam|row 7}.',
      solo: 5,
      trial: { [LOSES]: 5 },
      eyes: { [LOSES]: FAR },
      cut: [FAR, ROW, BOTH],
      beams: cross,
      keep: [...ALL, LOSES],
    },
    {
      id: 'breaks-a-rule',
      part: 'why',
      h: 'The box has no room left',
      p: 'So the near end must be 5, and it sees the last 5 in the {beam|box}. That leaves the box nowhere to put its 5, so {open|this square} can’t be 5.',
      solo: 5,
      trial: { [LOSES]: 5 },
      put: { [NEAR]: 5 },
      eyes: { [NEAR]: COL },
      cut: [FAR, ...BOX],
      beams: [[COL, 'box']],
      keep: [...ALL, LOSES],
    },
    {
      id: 'erase-zone',
      part: 'why',
      h: 'The erase zone',
      p: 'The <b>erase zone</b> is just {open|one square}: where {beam|row 7}, the box’s row, crosses {beam|column 7}, the far end’s column.',
      solo: 5,
      beams: cross,
      ...link,
      hi: ALL,
      lit: BOX,
      open: [LOSES],
      cut: [LOSES],
      keep: [...ALL, LOSES],
    },
    {
      id: 'erase',
      part: 'why',
      h: 'Erase one note',
      p: 'Here are all the notes again. Erase the 5 from {open|this square} and keep its other notes.',
      beams: cross,
      open: [LOSES],
      cut: [LOSES],
      pop: true,
      keep: CROSS,
    },
    {
      id: 'link-in-column',
      was: ['pointing-connection', 'look-alike', 'turned-board'],
      part: 'more',
      g: G2,
      m: candidates(G2),
      n: 4,
      h: 'The link can be in a column',
      p: 'Here the number is 4. The {line|strong link} goes down a column and starts in line with the box’s row. So you erase where the box’s {beam|column} meets the far end’s {beam|row}.',
      solo: 4,
      beams: [
        [6, 'col'],
        [64, 'row', 0.15],
      ],
      lit: BOX2,
      ring: ENDS2,
      hi: [...BOX2, ...ENDS2],
      lines: [ENDS2 as [number, number]],
      tie: true,
      open: [69],
      cut: [69],
      keep: [...BOX2, ...ENDS2, 69],
    },
    {
      id: 'tip',
      part: 'tip',
      h: 'How to find one',
      p: 'Go box by box with one number. Look for a box whose notes fit in one row and one column. Then find a {line|strong link} that starts in line with one of them.',
      solo: 5,
      gone: [LOSES],
      ...link,
      hi: ALL,
      lit: BOX,
      keep: ALL,
    },
    {
      id: 'in-short',
      part: 'short',
      h: 'In short',
      p: 'A box’s notes fit in one row and one column. A {line|strong link} starts in line with one of those. Erase where the other one meets the far end’s line.',
      solo: 5,
      beams: cross,
      ...link,
      hi: ALL,
      lit: BOX,
      cut: [LOSES],
      keep: [...ALL, LOSES],
    },
  ],
};
