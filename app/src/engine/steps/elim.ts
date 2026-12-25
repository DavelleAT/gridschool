// Elimination, step by step. An 8 has just gone in the middle of the board, and notes in its row, its column and its
// box are out of date: each of the three has at least one that the others don't.
import { grid, type LessonBeam, type StepLesson } from './format';

const G = grid('500000701813000000027018034070405010000069007000327000380000005701002600090050072');
// prettier-ignore
const M = [0,40,296,290,268,44,0,418,0,0,0,0,370,328,40,274,306,288,288,0,0,304,0,0,272,0,0,290,0,418,0,128,0,390,0,420,11,28,154,129,0,0,158,154,0,297,56,440,0,0,0,408,440,416,0,0,42,353,328,41,265,264,0,0,24,0,384,396,0,0,392,388,40,0,40,161,0,45,141,0,0];
/** the 8 that went in, and the five squares it sees that still have an 8 in their notes */
const NEW = 31;
const OLD = [29, 33, 35, 39, 67];
/** the one of them left with a single note */
const LEFT = 39;
/** the 8s it doesn't see */
const FAR = [7, 38, 42, 43, 47, 51, 52, 53, 66, 70, 71, 75, 78];
const put = { [NEW]: 8 };
const around: LessonBeam[] = [
  [NEW, 'row', 0.15],
  [NEW, 'col', 0.5],
  [NEW, 'box', 0.85],
];

export const lesson: StepLesson = {
  g: G,
  m: M,
  n: 8,
  end: 'Tidy some notes',
  pink: 'has an old 8',
  steps: [
    {
      id: 'digit-lands',
      part: 'what',
      h: 'A number goes in',
      p: 'You just worked out that this square is 8. The small numbers in the other squares are the notes you wrote before you knew that.',
      put,
      drop: NEW,
    },
    {
      id: 'affected-areas',
      part: 'what',
      h: 'What this 8 sees',
      p: 'The 8 sees every square in its {beam|row, column and box}. Each of those can have only one 8, so none of the other squares there can be 8 now.',
      put,
      eyes: { [NEW]: 'around' },
      beams: around,
    },
    {
      id: 'your-move',
      part: 'what',
      h: 'Your move',
      p: 'Some squares the new 8 sees still have an 8 in their notes. Tap every 8 that has to go.',
      put,
      eyes: { [NEW]: 'around' },
      beams: around,
      yours: {
        cut: OLD,
        no: {
          placed: 'This is the 8 that just went in.',
          outside: 'The new 8 doesn’t see this square, so its 8 can stay.',
        },
        right: 'The new 8 sees all five of these squares, so none of them can be 8.',
      },
    },
    {
      id: 'stale-notes',
      part: 'what',
      h: 'Five notes are out of date',
      p: 'Five {open|squares} there still have an 8 in their notes. When you wrote those 8s, they were possible. Now they aren’t.',
      put,
      beams: around,
      open: OLD,
      cut: OLD,
    },
    {
      id: 'erase',
      part: 'what',
      h: 'Erase the old 8s',
      p: 'So erase the 8 from all five. Notes only help if every number in them is still possible.',
      put,
      beams: around,
      open: OLD,
      cut: OLD,
      pop: true,
    },
    {
      id: 'other-digits-stay',
      part: 'what',
      h: 'Only the 8s go',
      p: 'Keep the other notes in those {open|five squares}. The new 8 tells you they aren’t 8. It doesn’t tell you anything else about them.',
      put,
      beams: around,
      open: OLD,
      gone: OLD,
    },
    {
      id: 'far-notes-stay',
      part: 'what',
      h: 'Other 8s stay',
      p: 'Keep the 8s in the rest of the board too. Those squares aren’t in the same {beam|row, column or box} as the new 8, so they could still be 8.',
      put,
      beams: around,
      gone: OLD,
      hi: FAR,
    },
    {
      id: 'why-tidy',
      part: 'why',
      h: 'Why it’s worth doing',
      p: 'Look at this {open|square}. Its notes were 1 and 8. Without the old 8, only 1 is left, so now you know it’s 1. With the 8 still there, you’d miss that.',
      put,
      open: [LEFT],
      gone: OLD,
      hi: { [LEFT]: [1] },
      keep: [LEFT, NEW],
    },
    {
      id: 'tip',
      part: 'tip',
      h: 'Do it every time',
      p: 'Make it a habit. Each time you place a number, go through its {beam|row, column and box} and erase that number from the notes.',
      put,
      eyes: { [NEW]: 'around' },
      beams: around,
      gone: OLD,
    },
    {
      id: 'in-short',
      part: 'short',
      h: 'In short',
      p: 'When a number goes in, erase it from the notes in the rest of its {beam|row, column and box}. All the other notes stay.',
      put,
      beams: around,
      gone: OLD,
    },
  ],
};
