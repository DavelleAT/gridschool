// Hidden singles, step by step: the 3 in column 8, then the one that follows from it in the bottom left box.
import { grid, type LessonBeam, type StepLesson } from './format';

const G = grid('020400310000130062613209000259300006030902040100000203061023450002000600074500021');
// prettier-ignore
const M = [464,0,208,0,240,240,0,0,464,472,392,208,0,0,208,464,0,0,0,0,0,0,208,0,208,192,216,0,0,0,0,201,201,193,192,0,192,0,224,0,241,0,209,0,208,0,136,224,224,248,248,0,448,0,384,0,0,192,0,0,0,0,448,404,384,0,192,457,201,0,452,448,388,0,0,0,416,160,384,0,0];
/** the same board with both 3s in, for the tip */
const G2 = grid('020400310000130062613209000259300006030902040100000203061023450002000630374500021');
// prettier-ignore
const M2 = [464,0,208,0,240,240,0,0,464,472,392,208,0,0,208,464,0,0,0,0,0,0,208,0,208,192,216,0,0,0,0,201,201,193,192,0,192,0,224,0,241,0,209,0,208,0,136,224,224,248,248,0,448,0,384,0,0,192,0,0,0,0,448,400,384,0,192,457,201,0,0,448,0,0,0,0,416,160,384,0,0];
/** the 3s that help, each with the empty square in the column that it sees */
const [TOP, MIDDLE, LOW] = [20, 30, 53];
const [A, B, C] = [25, 34, 52];
/** where the column's 3 goes, and then the box's */
const [END, END2] = [70, 72];
const COLUMN = [A, B, C, END];
/** hidden singles for another number: the only 4 in the top-right box and in the middle-left box */
const TIPS = [26, 46];
/** the 3 that the first one takes out of the notes */
const GONE = 63;
const column: LessonBeam = [END, 'crail'];
const rows: LessonBeam[] = [
  [TOP, 'row'],
  [MIDDLE, 'row', 0.15],
  [LOW, 'row', 0.3],
];

export const lesson: StepLesson = {
  g: G,
  m: M,
  n: 3,
  end: 'Find a hidden single',
  steps: [
    {
      id: 'vs-scanning',
      part: 'what',
      h: 'Like scanning, but with notes',
      p: 'Scanning finds where a number goes by looking at the numbers on the board. Hidden singles finds it by looking at your notes.',
    },
    {
      id: 'one-digit',
      part: 'what',
      h: 'One number at a time',
      p: 'Pick one number. Here it’s 3, so only the 3s in the notes are showing. Each small 3 is a square that could still be 3.',
      solo: 3,
      dim: 3,
    },
    {
      id: 'find-digit',
      part: 'what',
      h: 'Look at one column',
      p: 'The {line|outlined column} has no 3 yet. It has four {open|empty squares}, and the 3 must go in one of them.',
      solo: 3,
      beams: [column],
      open: COLUMN,
      keep: COLUMN,
      dim: 3,
    },
    {
      id: 'your-move',
      part: 'what',
      h: 'Your move',
      p: 'The 3 goes in one of these four {open|squares}. Look at their notes, then tap the one that can be 3.',
      solo: 3,
      beams: [column],
      open: COLUMN,
      keep: COLUMN,
      dim: 3,
      yours: {
        put: END,
        no: {
          'no-note': 'This square has no 3 in its notes, so it can’t be 3.',
          outside: 'The 3 has to go in the {line|outlined column}, in one of its {open|empty squares}.',
        },
        right: 'It’s the only one of the four with a 3 in its notes. Next, why the others don’t have one.',
        then: { open: [END], alone: true },
      },
    },
    {
      id: 'blocker-0',
      part: 'what',
      h: 'This one can’t be 3',
      p: 'This 3 is in the same {beam|row} as the top one of the four. A row can have only one 3, so there’s no 3 in that square’s notes.',
      solo: 3,
      eyes: { [TOP]: A },
      beams: [column, [TOP, 'row']],
      open: [B, C, END],
      out: [A],
      keep: COLUMN,
      dim: 3,
    },
    {
      id: 'blocker-1',
      part: 'what',
      h: 'Nor can these two',
      p: 'The next two squares each have a 3 in their {beam|row} too, so they have no 3 in their notes either.',
      solo: 3,
      eyes: { [MIDDLE]: B, [LOW]: C },
      lit: [TOP],
      beams: [column, ...rows],
      open: [END],
      out: [A, B, C],
      keep: COLUMN,
      dim: 3,
    },
    {
      id: 'only-square',
      part: 'what',
      h: 'One 3 left in the column',
      p: 'Only {open|this square} still has a 3 in its notes. The column needs a 3, and there’s nowhere else for it to go.',
      solo: 3,
      lit: [TOP, MIDDLE, LOW],
      beams: [column, ...rows],
      open: [END],
      alone: true,
      out: [A, B, C],
      keep: COLUMN,
      dim: 3,
    },
    {
      id: 'notes-back',
      part: 'why',
      h: 'Why it’s called hidden',
      p: 'Here are all the notes again. This {open|square} has 7, 8 and 9 too, so its 3 is easy to miss. That’s why it’s called a <b>hidden single</b>.',
      beams: [[END, 'col']],
      open: [END],
      hi: [END],
      keep: COLUMN,
    },
    {
      id: 'no-other-square',
      part: 'why',
      h: 'The other notes don’t matter',
      p: 'Pretend {open|this square} is 7. Then no square in the {line|column} can be 3, and every column needs a 3. It’s the same with 8 or 9. So it must be 3.',
      solo: 3,
      beams: [column],
      trial: { [END]: 7 },
      out: [A, B, C],
      keep: COLUMN,
    },
    {
      id: 'place',
      part: 'why',
      h: 'The 3 goes here',
      p: 'So the 3 goes in, even though the square had three other notes.',
      put: { [END]: 3 },
      drop: END,
      beams: [[END, 'col']],
      gone: [GONE],
      keep: COLUMN,
    },
    {
      id: 'hidden-single-in-box',
      part: 'more',
      h: 'It works in a box too',
      p: 'That 3 took a 3 out of the notes in this {beam|box}. Now only one square in the box could still be 3. Tap it.',
      put: { [END]: 3 },
      beams: [[END2, 'box']],
      gone: [GONE],
      keep: [54, 63, 64, END2, END],
      tap: END2,
    },
    {
      id: 'place-in-box',
      part: 'more',
      h: 'Another hidden single',
      p: 'This square had 8 and 9 in its notes too. But no other square in the {beam|box} could be 3, so the 3 goes here.',
      put: { [END]: 3, [END2]: 3 },
      drop: END2,
      beams: [[END2, 'box']],
      gone: [GONE],
      keep: [54, 63, 64, END2, END],
    },
    {
      id: 'tip',
      part: 'tip',
      h: 'Where to look first',
      p: 'Boxes are the easiest place to spot them. Take one number, like 4 here, and count its notes in each box. {beam|Two boxes} have just one, so the 4 goes there.',
      g: G2,
      m: M2,
      n: 4,
      solo: 4,
      beams: TIPS.map((i): LessonBeam => [i, 'box']),
      hi: TIPS,
      dim: 4,
    },
    {
      id: 'in-short',
      part: 'short',
      h: 'In short',
      p: 'If only one square in a row, column or box still has a number in its notes, the number goes there. The square’s other notes don’t matter.',
      solo: 3,
      put: { [END]: 3 },
      beams: [column],
      out: [A, B, C],
      gone: [GONE],
      keep: COLUMN,
      dim: 3,
    },
  ],
};
