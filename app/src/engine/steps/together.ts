// Putting it together, step by step: a puzzle part way through, with no singles left, where the only pattern that erases
// anything is an XY-Wing. The board is one from the app with its rows, columns and numbers moved around, so the look-alikes
// and the XY-Wing are easy to see.
import { candidates } from '../solver';
import { grid, type LessonBeam, type StepLesson } from './format';

const G = grid('2....3419..6.4927594...2638.6.9147521245873965..3261847..4.58.34....89.168.2.1547');

/** the pivot has 1 and 9; one wing has 1 and 3, in its column, and the other 3 and 9, in its box */
const [PIVOT, UP, BOX] = [55, 10, 74];
const WINGS = [UP, BOX];
const TARGET = 64;
const THREE = [PIVOT, ...WINGS];
const FOUR = [...THREE, TARGET];
const column: LessonBeam = [PIVOT, 'col'];
const box: LessonBeam = [PIVOT, 'box', 0.15];
const pattern = { ring: [PIVOT], hi: { [PIVOT]: [1, 9] }, lit: WINGS };

/** patterns that look right but erase nothing: 1s in line in a box, a pair, and the corners of an X-Wing */
const ONES = [55, 56];
const PAIR = [46, 47];
const CORNERS = [56, 61, 65, 70];

/** the notes that are gone once the 5 is in: the 3 it had, and the 5s it sees. One of those leaves a square with only 7 */
const NEXT = 1;
const AFTER = { [TARGET]: [3], [NEXT]: [5], 65: [5] };

export const lesson: StepLesson = {
  g: G,
  m: candidates(G),
  n: 3,
  quiet: true,
  end: 'Choose what’s next',
  pink: 'sees both wings',
  ringed: 'pivot',
  green: 'wing',
  steps: [
    {
      id: 'partial-puzzle',
      part: 'what',
      h: 'A puzzle, part way through',
      p: 'You know the patterns now. The last thing to learn is which one to try, and when. Here’s a puzzle where the singles have run out.',
    },
    {
      id: 'try-patterns',
      part: 'what',
      h: 'Easiest first',
      p: 'When there are no singles left, try the patterns, starting with the easiest. On this board, let’s check pointing, then pairs, then an X-Wing.',
    },
    {
      id: 'try-pointing',
      part: 'what',
      n: 1,
      h: 'Is there any pointing?',
      p: 'In this {beam|box}, both {open|places for 1} are in the same row. That’s pointing, but no other square in that row has a 1. There’s nothing to erase.',
      solo: 1,
      open: ONES,
      pink: 'could be 1',
      beams: [
        [55, 'box'],
        [55, 'rrail', 0.15],
      ],
      keep: ONES,
    },
    {
      id: 'try-nakedsubset',
      part: 'what',
      h: 'Is there a pair?',
      p: 'These {open|two squares} have just 7 and 9, so they’re a naked pair. But nothing else in their {beam|row} or {beam|box} has a 7 or a 9. Nothing to erase.',
      open: PAIR,
      pink: 'pair',
      beams: [
        [46, 'row'],
        [46, 'box', 0.15],
      ],
      keep: PAIR,
    },
    {
      id: 'try-xwing',
      part: 'what',
      n: 2,
      h: 'Is there an X-Wing?',
      p: 'The 2s in these {line|two rows} line up in two {beam|columns}, so it’s an X-Wing. But those columns have no other 2s. Nothing to erase here either.',
      solo: 2,
      open: CORNERS,
      pink: 'corner',
      beams: [
        [56, 'col'],
        [61, 'col', 0.15],
        [56, 'rrail'],
        [65, 'rrail', 0.15],
      ],
      keep: CORNERS,
    },
    {
      id: 'move-area',
      part: 'why',
      h: 'Next, try an XY-Wing',
      p: 'An XY-Wing is harder to see, so it comes later. It starts from a square with two notes. Look closely at {line|column 2} and this {beam|box}.',
      beams: [
        [PIVOT, 'crail'],
        [PIVOT, 'box', 0.15],
      ],
      keep: FOUR,
    },
    {
      id: 'pivot',
      part: 'why',
      h: 'The pivot',
      p: 'This {line|square} has just 1 and 9. It’s the pivot. Now look for two squares it sees that each have one of its numbers, plus the same new number.',
      ring: [PIVOT],
      hi: { [PIVOT]: [1, 9] },
      keep: [PIVOT],
    },
    {
      id: 'wings',
      part: 'why',
      h: 'The two wings',
      p: 'Here they are. The {lit|wing} in its {beam|column} has 1 and 3. The wing in its {beam|box} has 3 and 9. They both have a 3.',
      ...pattern,
      beams: [column, box],
      keep: THREE,
    },
    {
      id: 'first-pivot-digit',
      part: 'why',
      h: 'If the pivot is 1',
      p: 'Then the wing in its {beam|column} can’t be 1, so it’s 3.',
      put: { [PIVOT]: 1, [UP]: 3 },
      eyes: { [PIVOT]: UP },
      beams: [column],
      keep: THREE,
    },
    {
      id: 'second-pivot-digit',
      part: 'why',
      h: 'If the pivot is 9',
      p: 'Then the wing in its {beam|box} can’t be 9, so that one is 3. Either way, one of the wings is 3.',
      put: { [PIVOT]: 9, [BOX]: 3 },
      eyes: { [PIVOT]: BOX },
      beams: [[PIVOT, 'box']],
      keep: THREE,
    },
    {
      id: 'erase-zone',
      part: 'why',
      h: 'Who sees both wings?',
      p: 'This {open|square} does. One {lit|wing} is in its {beam|column} and the other is in its {beam|box}. One of them is 3, so this square can’t be.',
      ...pattern,
      open: [TARGET],
      cut: [TARGET],
      beams: [
        [TARGET, 'col'],
        [TARGET, 'box', 0.15],
      ],
      keep: FOUR,
    },
    {
      id: 'erase',
      part: 'why',
      h: 'Erase the 3',
      p: 'One small note is gone from this {open|square}. It doesn’t look like much, but see what happens next.',
      ...pattern,
      open: [TARGET],
      cut: [TARGET],
      pop: true,
      keep: FOUR,
    },
    {
      id: 'return-to-singles',
      part: 'why',
      n: 5,
      h: 'Back to singles',
      p: 'The square has only 5 left, so the 5 goes in. Every time you erase a note, go back and look for singles.',
      gone: AFTER,
      put: { [TARGET]: 5 },
      drop: TARGET,
      eyes: { [TARGET]: NEXT },
    },
    {
      id: 'next-single',
      part: 'why',
      n: 7,
      h: 'One leads to another',
      p: 'The 5 leaves this {open|square} with only 7, so that’s next. From here, singles solve the rest of the puzzle.',
      gone: AFTER,
      put: { [TARGET]: 5 },
      open: [NEXT],
      pink: 'one note left',
      hi: { [NEXT]: [7] },
      beams: [[TARGET, 'col']],
    },
    {
      id: 'tip',
      part: 'tip',
      h: 'Easy checks first, every time',
      p: 'Look for the hard patterns only when the easy ones have run out. As soon as one erases a note, go back to the easy checks.',
      n: 5,
      gone: AFTER,
      put: { [TARGET]: 5 },
    },
    {
      id: 'in-short',
      part: 'short',
      h: 'In short',
      p: 'Look for singles first. When there are none left, try the patterns, easiest first. Once you’ve erased a note, go back to singles.',
      n: 5,
      gone: AFTER,
      put: { [TARGET]: 5 },
    },
  ],
};
