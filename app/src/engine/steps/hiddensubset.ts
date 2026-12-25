// Hidden pairs, triples and quads, step by step: the 2 and 7 in row 7, then a triple and a quad in columns.
import { grid, type LessonBeam, type StepLesson } from './format';

const G = grid('000162900001395608963748215007653894689417002534289761000901006706804100002506000');
// prettier-ignore
const M = [136,88,144,0,0,0,0,76,68,10,74,0,0,0,0,0,72,0,0,0,0,0,0,0,0,0,0,3,3,0,0,0,0,0,0,0,0,0,0,0,0,0,20,20,0,0,0,0,0,0,0,0,0,0,140,24,144,0,70,0,28,222,0,0,272,0,0,6,0,0,22,260,141,265,0,0,68,0,12,204,324];
/** the pair, and its other notes */
const [LEFT, RIGHT] = [58, 61];
const PAIR = [LEFT, RIGHT];
const BOTH = { [LEFT]: [2, 7], [RIGHT]: [2, 7] };
const CUT = { [LEFT]: [3], [RIGHT]: [3, 4, 5, 8] };
const ROW = [54, 55, 56, 58, 60, 61];
const row: LessonBeam = [LEFT, 'row'];
const outlined: LessonBeam = [LEFT, 'rrail'];
/** the box's only square left for 8, once the pair has lost its other notes */
const NEXT = 79;

/** a triple: 37, 34 and 47, so no square has all three */
const G3 = grid('530021070726034001410075032175200390094050210082010007851000023247503100963182745');
// prettier-ignore
const M3 = [0,0,384,416,0,0,424,0,424,0,0,0,384,0,0,400,144,0,0,0,384,416,0,0,416,0,0,0,0,0,0,40,160,0,0,168,36,0,0,228,0,224,0,0,160,36,0,0,300,0,288,56,48,0,0,0,0,360,296,352,288,0,0,0,0,0,0,288,0,0,160,416,0,0,0,0,0,0,0,0,0];
const TRIPLE = [39, 48, 57];
const COLUMN3 = [3, 12, 21, 39, 48, 57];

/** a quad: 4, 6, 7 and 9 */
const G4 = grid('243175698570460321001230547000901203095623704000704906050806432006542179000307865');
// prettier-ignore
const M4 = [0,0,0,0,0,0,0,0,0,0,0,384,0,0,384,0,0,0,416,160,0,0,0,384,0,0,0,232,160,200,0,144,0,0,144,0,129,0,0,0,0,0,0,129,0,133,135,130,0,144,0,0,145,0,321,0,320,0,257,0,0,0,0,132,132,0,0,0,0,0,0,0,265,3,266,0,257,0,0,0,0];
const QUAD = [18, 27, 54, 72];
const COLUMN4 = [18, 27, 36, 45, 54, 63, 72];

export const lesson: StepLesson = {
  g: G,
  m: M,
  end: 'Find a hidden pair',
  pink: 'in the group',
  steps: [
    {
      id: 'look-in-area',
      part: 'what',
      h: 'Start from the numbers',
      p: 'To find a naked pair, you look for squares with few notes. This time you pick a {beam|row} and ask where each number can go.',
      beams: [row],
      keep: ROW,
    },
    {
      id: 'your-move',
      part: 'what',
      h: 'Your move',
      p: 'Where can the 2 and the 7 go in this {beam|row}? Look through the notes, then tap the two squares.',
      beams: [row],
      keep: ROW,
      yours: {
        find: BOTH,
        no: {
          outside: 'This square isn’t in the {beam|row} we’re looking at.',
          'no-note': 'This square has no 2 or 7 in its notes.',
        },
        right: 'No other square in the {beam|row} can be 2 or 7.',
      },
    },
    {
      id: 'group-digits',
      part: 'what',
      h: 'Where can the 2 go?',
      p: 'Take 2 first, so only the 2s in the notes are showing. The {line|outlined row} still needs a 2, and only two {open|squares} in it could be 2.',
      n: 2,
      solo: 2,
      beams: [outlined],
      open: PAIR,
      keep: ROW,
    },
    {
      id: 'second-digit',
      part: 'what',
      h: 'Where can the 7 go?',
      p: 'Now take 7. The {line|row} needs a 7 as well, and only two {open|squares} could be 7. They’re the same two.',
      n: 7,
      solo: 7,
      beams: [outlined],
      open: PAIR,
      keep: ROW,
    },
    {
      id: 'group',
      part: 'what',
      h: 'Two numbers, the same two places',
      p: 'Here are the 2s and 7s together. In this {beam|row}, both numbers can go only in these two {open|squares}. That’s a <b>hidden pair</b>.',
      solo: [2, 7],
      beams: [row],
      open: PAIR,
      hi: BOTH,
      keep: ROW,
    },
    {
      id: 'first-filling',
      part: 'why',
      h: 'The first way',
      p: 'What if the left one is 2? The {beam|row} still needs a 7, and only the right one is left for it. So the right one is 7.',
      solo: [2, 7],
      put: { [LEFT]: 2, [RIGHT]: 7 },
      beams: [row],
      keep: PAIR,
    },
    {
      id: 'second-filling',
      part: 'why',
      h: 'The second way',
      p: 'What if the left one is 7? Then the 2 has to go in the right one. There’s no third way, because the {beam|row} has no other place for a 2 or a 7.',
      solo: [2, 7],
      put: { [LEFT]: 7, [RIGHT]: 2 },
      beams: [row],
      keep: PAIR,
    },
    {
      id: 'notes-back',
      part: 'why',
      h: 'Why it’s called hidden',
      p: 'Here are all the notes again. These two {open|squares} have other notes too, like 3 and 8, so the 2s and 7s are easy to miss.',
      beams: [row],
      open: PAIR,
      hi: BOTH,
      keep: ROW,
    },
    {
      id: 'no-room-in-group',
      part: 'why',
      h: 'No room for anything else',
      p: 'One of these {open|squares} will be 2 and the other will be 7. Each square holds only one number, so both squares are taken.',
      beams: [row],
      open: PAIR,
      hi: BOTH,
      keep: PAIR,
    },
    {
      id: 'contradiction',
      part: 'why',
      h: 'Try one of the other notes',
      p: 'Pretend the right one is 8. The {beam|row} still needs a 2 and a 7, but now they have only {open|one square} between them.',
      trial: { [RIGHT]: 8 },
      beams: [row],
      open: [LEFT],
      hi: { [LEFT]: [2, 7] },
      keep: PAIR,
    },
    {
      id: 'breaks-a-rule',
      part: 'why',
      h: 'One number is left out',
      p: 'Say the left one is 2. Then the 7 has nowhere to go, and every {beam|row} needs a 7. So the right one can’t be 8.',
      trial: { [RIGHT]: 8 },
      put: { [LEFT]: 2 },
      beams: [row],
      keep: PAIR,
    },
    {
      id: 'erase-zone',
      part: 'why',
      h: 'The erase zone is the pair',
      p: 'It’s the same with every other note in these two {open|squares}. So this time the erase zone isn’t the rest of the {beam|row}. It’s the pair itself.',
      beams: [row],
      open: PAIR,
      hi: BOTH,
      cut: CUT,
      keep: ROW,
    },
    {
      id: 'erase',
      part: 'why',
      h: 'Erase their other notes',
      p: 'Erase every note in these two {open|squares} that isn’t 2 or 7. The rest of the {beam|row} keeps all its notes.',
      beams: [row],
      open: PAIR,
      hi: BOTH,
      cut: CUT,
      pop: true,
      keep: ROW,
    },
    {
      id: 'new-single',
      part: 'why',
      h: 'Now an 8 has one place',
      p: 'One of the notes you erased was an 8. In this {beam|box}, only {open|one square} can still be 8, so that’s a hidden single.',
      n: 8,
      solo: 8,
      gone: CUT,
      beams: [[NEXT, 'box']],
      open: [NEXT],
      pink: 'hidden single',
      alone: true,
      keep: [57, 58, 59, 60, 61, 62, 69, 70, 71, 78, NEXT, 80],
    },
    {
      id: 'naked-group-connection',
      part: 'more',
      h: 'Now it’s a naked pair too',
      p: 'With their other notes gone, these two {open|squares} have only 2 and 7. That’s a naked pair: nothing is hiding it anymore.',
      gone: CUT,
      beams: [row],
      open: PAIR,
      hi: BOTH,
      keep: ROW,
    },
    {
      id: 'group-example-3',
      was: ['turned-board', 'look-alike'],
      part: 'more',
      h: 'Three numbers, three squares',
      p: 'On this board, look at 3, 4 and 7. In the {beam|column}, they can go only in these three {open|squares}. That’s a <b>hidden triple</b>.',
      g: G3,
      m: M3,
      solo: [3, 4, 7],
      beams: [[TRIPLE[0] ?? 0, 'col']],
      open: TRIPLE,
      keep: COLUMN3,
    },
    {
      id: 'triple-erase',
      part: 'more',
      h: 'Keep only the 3, 4 and 7',
      p: 'Each {open|square} could be only two of the three numbers, and that’s fine. The three numbers fill all three squares, so erase every other note in them.',
      g: G3,
      m: M3,
      beams: [[TRIPLE[0] ?? 0, 'col']],
      open: TRIPLE,
      hi: { 39: [3, 7], 48: [3, 4], 57: [4, 7] },
      cut: { 39: [6, 8], 48: [6, 9], 57: [6, 9] },
      pop: true,
      keep: COLUMN3,
    },
    {
      id: 'group-sizes',
      was: ['group-example-4'],
      part: 'more',
      h: 'Four numbers, four squares',
      p: 'Here 4, 6, 7 and 9 fit only in these four {open|squares} of the {beam|column}: a <b>hidden quad</b>. Erase their other notes. You won’t see many of these.',
      g: G4,
      m: M4,
      beams: [[QUAD[0] ?? 0, 'col']],
      open: QUAD,
      hi: { 18: [6, 9], 27: [4, 6, 7], 54: [7, 9], 72: [4, 9] },
      cut: { 18: [8], 27: [8], 54: [1], 72: [1] },
      keep: COLUMN4,
    },
    {
      id: 'tip',
      part: 'tip',
      h: 'Where to start',
      p: 'In a {beam|row}, column or box, look for numbers that have just two notes. If two of those numbers share the same two {open|squares}, it’s a hidden pair.',
      beams: [row],
      open: PAIR,
      hi: BOTH,
      keep: ROW,
    },
    {
      id: 'in-short',
      part: 'short',
      h: 'In short',
      p: 'If two numbers can go only in the same two {open|squares} of a row, column or box, erase every other note from those squares. Three or four work too.',
      beams: [row],
      open: PAIR,
      hi: BOTH,
      cut: CUT,
      keep: ROW,
    },
  ],
};
