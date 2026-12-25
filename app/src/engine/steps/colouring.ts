// Simple Coloring, step by step. The steps, the words and the first board are the approved mock's. The owner asked for a
// second board, so the other rule has an example, two squares of one color in the same row, and three steps to tell it in.
import { candidates } from '../solver';
import { grid, type LessonBeam, type StepLesson } from './format';

const G = grid('057100208109270354002000710500382007873900625924007183795000002000020570240700031');
/** another board, for the other rule: its number is 2 */
const G2 = grid('7469281.5.8.675...95..416785381.4..7.27863.1961.7.2..3.952.67.1.7143985686.51739.');

/** the two colors, in the order the squares get them */
const [A, B, C] = [7, 33, 71];
const [P, Q, R, T] = [34, 26, 78, 68];
const CIRCLES = [A, B, C],
  DIAMONDS = [P, Q, R, T];
const SEVEN = [...CIRCLES, ...DIAMONDS];
const LINKS = [
  [A, P],
  [A, Q],
  [P, B],
  [Q, C],
  [B, R],
  [C, T],
  [C, R],
] as const;
/** the square that sees both colors, and what it sees them along */
const BOTH = 5;
const BEAMS: LessonBeam[] = [
  [A, 'row'],
  [T, 'col', 0.15],
];
/** the first `a` circles, `b` diamonds and `l` links */
const colored = (a: number, b: number, l: number) => ({
  solo: 9,
  keep: SEVEN,
  markA: CIRCLES.slice(0, a),
  markB: DIAMONDS.slice(0, b),
  lines: LINKS.slice(0, l),
});
const all = colored(3, 4, 7);
const withBoth = { ...all, keep: [...SEVEN, BOTH] };

const CIRCLES2 = [9, 74, 17],
  DIAMONDS2 = [63, 80];
const second = {
  g: G2,
  m: candidates(G2),
  n: 2,
  solo: 2,
  keep: [...CIRCLES2, ...DIAMONDS2],
  markA: CIRCLES2,
  markB: DIAMONDS2,
  lines: [
    [9, 63],
    [63, 74],
    [74, 80],
    [80, 17],
  ],
} as const;

export const lesson: StepLesson = {
  g: G,
  m: candidates(G),
  n: 9,
  quiet: true,
  end: 'Find a chain',
  steps: [
    {
      id: 'one-digit',
      part: 'what',
      h: 'One number at a time',
      p: 'Simple Coloring works on one number. Here it’s 9, so only the 9s are showing.',
      solo: 9,
    },
    {
      id: 'linked-squares',
      part: 'what',
      h: 'Joined by strong links',
      p: 'Each line is a <b>strong link</b>: the only two places for 9 in a row, column or box. They join seven squares.',
      solo: 9,
      keep: SEVEN,
      lines: LINKS,
    },
    {
      id: 'start-color',
      part: 'what',
      h: 'Start anywhere',
      p: 'Pick any of the seven squares. Give it a {circle|green circle}.',
      ...colored(1, 0, 0),
    },
    {
      id: 'color-link-0',
      part: 'what',
      h: 'Follow a strong link',
      p: 'Only one end of this link in column 8 is 9. So the other end gets the other color, a {diamond|pink diamond}.',
      ...colored(1, 1, 1),
    },
    {
      id: 'color-link-1',
      part: 'what',
      h: 'A link in the box',
      p: 'The circle has another strong link, in its box. The other end gets a {diamond|pink diamond} too.',
      ...colored(1, 2, 2),
    },
    {
      id: 'color-link-2',
      part: 'what',
      h: 'From diamond to circle',
      p: 'Next is the link in row 4. One end is a diamond, so the other end is a {circle|green circle}.',
      ...colored(2, 2, 3),
    },
    {
      id: 'color-link-3',
      part: 'what',
      h: 'The right column',
      p: 'The link in the right column starts at a diamond too, so its other end is a {circle|green circle}.',
      ...colored(3, 2, 4),
    },
    {
      id: 'color-link-4',
      part: 'what',
      h: 'Down column 7',
      p: 'This link in column 7 starts at a circle, so its other end is a {diamond|pink diamond}.',
      ...colored(3, 3, 5),
    },
    {
      id: 'color-link-5',
      part: 'what',
      h: 'Along row 8',
      p: 'The last square is at the end of the link in row 8. It gets a {diamond|pink diamond}.',
      ...colored(3, 4, 6),
    },
    {
      id: 'coloring-complete',
      part: 'what',
      h: 'Every square has a color',
      p: 'Each strong link joins a {circle|circle} and a {diamond|diamond}. Squares joined like this are called a <b>chain</b>.',
      ...all,
    },
    {
      id: 'blue-is-true',
      part: 'why',
      h: 'It could be the circles',
      p: 'Either every {circle|green circle} is 9, and no diamond is…',
      ...all,
      off: DIAMONDS,
    },
    {
      id: 'orange-is-true',
      part: 'why',
      h: 'Or the diamonds',
      p: '…or every {diamond|pink diamond} is 9, and no circle is.',
      ...all,
      off: CIRCLES,
    },
    {
      id: 'one-color-true',
      part: 'why',
      h: 'One color is right',
      p: 'One color is all 9s, and the other has none. You don’t know which yet.',
      ...all,
    },
    {
      id: 'your-move',
      part: 'why',
      h: 'Your move',
      p: 'Which other square sees a {circle|circle} and a {diamond|diamond}? Tap the 9 that has to go.',
      solo: 9,
      markA: CIRCLES,
      markB: DIAMONDS,
      lines: LINKS,
      yours: {
        cut: [BOTH],
        pattern: SEVEN,
        both: [CIRCLES, DIAMONDS],
        no: {
          pattern: 'This 9 is in the chain, so it stays.',
          one: 'This square sees only one color, so its 9 can stay.',
          outside: 'This square doesn’t see either color, so its 9 can stay.',
        },
        right: 'It sees both colors, and one of them is all 9s.',
      },
    },
    {
      id: 'contradiction',
      part: 'why',
      h: 'What if this were 9?',
      p: 'Then the {circle|circle} and the {diamond|diamond} it sees couldn’t be 9. But one color has to be all 9s.',
      ...withBoth,
      trial: { [BOTH]: 9 },
      beams: BEAMS,
      off: [A, T],
    },
    {
      id: 'erase-zone',
      part: 'why',
      h: 'It sees both colors',
      p: 'This square sees a {circle|circle} and a {diamond|diamond}. Whichever color is 9, this square can’t be.',
      ...withBoth,
      cut: [BOTH],
      beams: BEAMS,
    },
    {
      id: 'erase',
      part: 'why',
      h: 'Erase the 9',
      p: 'So you can erase the 9 from this square.',
      ...withBoth,
      cut: [BOTH],
      pop: true,
      beams: BEAMS,
    },
    {
      id: 'wrap-rule',
      part: 'why',
      ...second,
      h: 'There’s one more rule',
      p: 'On this board the number is 2. Three squares are {circle|circles} and two are {diamond|diamonds}. As before, one color is all 2s and the other has none.',
    },
    {
      id: 'two-in-a-row',
      part: 'why',
      ...second,
      h: 'Two circles in one row',
      p: 'Look along {beam|row 2}. Two {circle|circles} are in it, and a row can have only one 2. So the circles can’t all be 2.',
      beams: [[9, 'row']],
    },
    {
      id: 'color-cant-be-right',
      part: 'why',
      ...second,
      h: 'So no circle is 2',
      p: 'Erase the 2 from all three {circle|circles}. Now you know every {diamond|diamond} is 2. Two of one color in a column or a box work the same way.',
      beams: [[9, 'row']],
      cut: CIRCLES2,
    },
    {
      id: 'tip',
      part: 'tip',
      h: 'How to find one',
      p: 'Pick a number with lots of strong links. Color as far as the links go, then look for a square that sees both colors.',
      solo: 9,
      gone: [BOTH],
      markA: CIRCLES,
      markB: DIAMONDS,
      lines: LINKS,
    },
    {
      id: 'in-short',
      part: 'short',
      h: 'In short',
      p: 'Color the strong links, {circle|circle} then {diamond|diamond}. A square that sees both loses the number. So does a color with two squares in one row, column or box.',
      ...withBoth,
      cut: [BOTH],
    },
  ],
};
