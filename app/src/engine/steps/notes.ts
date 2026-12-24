// Full notes, step by step. The old lesson's board, with a square whose row, column and box each take something out.
import { bit } from '../solver';
import { grid, type LessonBeam, type StepLesson } from './format';

const G = grid('000067000600980070070451600003890040490070002007040006000720560700530280542618030');
/** the square worked out; the one above it, with the same two notes; and one already done, for the first step */
const [HERE, ABOVE, DONE] = [68, 59, 25];
const NINE = [1, 2, 3, 4, 5, 6, 7, 8, 9];
const masks = (notes: Partial<Record<number, readonly number[]>>): number[] =>
  G.map((_, i) => (notes[i] ?? []).reduce((m, d) => m | bit(d), 0));
/** every empty square's notes */
// prettier-ignore
const ALL = masks({
  0: [1,2,3,8,9], 1: [1,2,3,5,8], 2: [1,4,5,8,9], 3: [2,3], 6: [1,3,4,8,9], 7: [1,2,5,9], 8: [1,3,4,5,8,9],
  10: [1,2,3,5], 11: [1,4,5], 14: [2,3], 15: [1,3,4], 17: [1,3,4,5],
  18: [2,3,8,9], 20: [8,9], 25: [2,9], 26: [3,8,9],
  27: [1,2], 28: [1,2,5,6], 32: [2,5,6], 33: [1,7], 35: [1,5,7],
  38: [1,5,6,8], 39: [1,3], 41: [3,5,6], 42: [1,3,8], 43: [1,5],
  45: [1,2,8], 46: [1,2,5,8], 48: [1,2,3], 50: [2,3,5], 51: [1,3,8,9], 52: [1,5,9],
  54: [1,3,8,9], 55: [1,3,8], 56: [1,8,9], 59: [4,9], 62: [1,4,9],
  64: [1,6], 65: [1,6,9], 68: [4,9], 71: [1,4,9],
  78: [7,9], 80: [7,9],
});
/** what the row, then the column, then the box takes out */
const [ROW, COLUMN, BOX] = [[2, 3, 5, 7, 8], [1], [6]];
const row: LessonBeam = [HERE, 'row'];
const column: LessonBeam = [HERE, 'col'];
const box: LessonBeam = [HERE, 'box'];
const around: LessonBeam[] = [row, [HERE, 'col', 0.2], [HERE, 'box', 0.4]];
const left = { [HERE]: [...ROW, ...COLUMN, ...BOX] };

export const lesson: StepLesson = {
  g: G,
  m: masks({ [HERE]: NINE }),
  n: 9,
  end: 'Write some notes',
  steps: [
    {
      id: 'what-notes-are',
      part: 'what',
      h: 'What notes are',
      p: 'Notes are small numbers you write in a square to remember what it could still be. This {open|pink square} could be 2 or 9, so it has both.',
      m: masks({ [DONE]: [2, 9] }),
      open: [DONE],
    },
    {
      id: 'all-digits',
      part: 'what',
      h: 'Start with all nine',
      p: 'How do you know which notes to write? Start with all nine numbers in this {open|empty square}. Then take out every one it can’t be.',
      open: [HERE],
    },
    {
      id: 'check-row',
      part: 'what',
      h: 'Check its row',
      p: 'The {beam|row} already has 2, 3, 5, 7 and 8. A row can have each number only once, so this square can’t be any of those.',
      open: [HERE],
      beams: [row],
      lit: [63, 66, 67, 69, 70],
      cut: { [HERE]: ROW },
      pop: true,
    },
    {
      id: 'check-column',
      part: 'what',
      h: 'Check its column',
      p: 'The {beam|column} has 1, 7 and 8. The 7 and 8 are out already, so only the 1 is new. Take it out too.',
      open: [HERE],
      beams: [column],
      lit: [5, 23, 77],
      gone: { [HERE]: ROW },
      cut: { [HERE]: COLUMN },
      pop: true,
    },
    {
      id: 'check-box',
      part: 'what',
      h: 'Check its box',
      p: 'Most of the numbers in the {beam|box} are out already. The 6 is the only new one, so take it out.',
      open: [HERE],
      beams: [box],
      lit: [75],
      gone: { [HERE]: [...ROW, ...COLUMN] },
      cut: { [HERE]: BOX },
      pop: true,
    },
    {
      id: 'remaining-notes',
      part: 'what',
      h: 'What’s left',
      p: 'Only 4 and 9 are left. The {beam|row, column and box} don’t have them yet, so this square could still be either one. Those are its notes.',
      open: [HERE],
      beams: around,
      gone: left,
      hi: { [HERE]: [4, 9] },
    },
    {
      id: 'placed-digits-only',
      part: 'careful',
      h: 'Other notes don’t count',
      p: 'When you first write notes, look only at the big numbers. The {open|square above} could be 4 or 9 too, but it isn’t filled in, so it doesn’t take anything out.',
      m: masks({ [HERE]: NINE, [ABOVE]: [4, 9] }),
      open: [ABOVE],
      gone: left,
      hi: { [HERE]: [4, 9] },
    },
    {
      id: 'every-square',
      part: 'more',
      h: 'Every empty square',
      p: 'Do the same for every empty square and the board has <b>full notes</b>. Now you can see everything each square could still be.',
      m: ALL,
    },
    {
      id: 'tip',
      part: 'tip',
      h: 'Don’t miss one',
      p: 'The next skills all use your notes. One missing note can hide a move for the rest of the puzzle, so check the {beam|row, column and box} every time.',
      m: ALL,
      open: [HERE],
      beams: around,
    },
    {
      id: 'in-short',
      part: 'short',
      h: 'In short',
      p: 'A square’s notes are the numbers its {beam|row, column and box} don’t have yet.',
      open: [HERE],
      beams: around,
      gone: left,
      hi: { [HERE]: [4, 9] },
    },
  ],
};
