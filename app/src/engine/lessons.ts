import { FOUR_SPOT_TAPS, MAIN, S, SIDE_BRANCH, SINGLE_SQUARE_ANSWERS, isSide } from './curriculum';
import { cap, groupWord } from './words';
/* eslint-disable @typescript-eslint/no-non-null-assertion, @typescript-eslint/restrict-plus-operands -- Catalog invariants and legacy message interpolation. */
import type { Technique } from './curriculum';
import type { Move } from './types';
export interface Lesson {
  id: string;
  name: string;
  tag: string;
  tip: string;
  builds?: Technique[];
}
export type SkillForm =
  'article' | 'move' | 'idle' | 'play' | 'display' | 'find' | 'shape' | 'solve' | 'spotTap' | 'family';
export const T: Lesson[] = [
  {
    id: 'scan',
    name: 'Scanning',
    tag: 'Find where a number must go',
    tip: 'Work one number at a time. Numbers that already appear a lot on the board are the easiest to scan.',
  },
  {
    id: 'notes',
    name: 'Full notes',
    tag: 'Write down what each square could be',
    tip: 'Every later skill needs accurate notes. One missing note can hide a move for the rest of the puzzle.',
  },
  {
    id: 'nakedsingle',
    name: 'Naked singles',
    tag: 'A square with one note left',
    tip: 'After each placement, check its row, column and box. Erasing one note often leaves a new naked single there.',
  },
  {
    id: 'hiddensingle',
    name: 'Hidden singles',
    tag: 'A number with one place left',
    tip: 'Boxes are the easiest place to spot hidden singles. Run through each number and count its notes in the box.',
  },
  {
    id: 'elim',
    name: 'Elimination',
    tag: 'Tidy notes after each placement',
    tip: 'Make it a habit: place, then sweep the row, the column and the box for that number.',
  },
  {
    id: 'nakedsubset',
    name: 'Naked pairs, triples & quads',
    tag: 'Squares that share a small set of numbers',
    tip: 'Count numbers, not squares: if N squares in one area only ever hold N numbers between them, those numbers are used up.',
  },
  {
    id: 'hiddensubset',
    name: 'Hidden pairs, triples & quads',
    tag: 'Numbers that only fit in a few squares',
    tip: 'Start from numbers with few notes in the area. Two numbers with exactly two notes each, in the same two squares, make a hidden pair.',
  },
  {
    id: 'pointing',
    name: 'Pointing pairs & triples',
    tag: 'When a box’s number lines up',
    tip: 'You only erase outside the box, along the line. Squares inside the box keep their notes.',
  },
  {
    id: 'boxline',
    name: 'Box/line reduction',
    tag: 'When a line’s number stays in one box',
    tip: 'Pointing starts in a box and erases along a line. Box/line starts in a line and erases inside the box.',
  },
  {
    id: 'xwing',
    name: 'X-Wing',
    tag: 'Two rows, two columns, one number',
    tip: 'Look for a number with exactly two notes in a row (or column). Then find another row (or column) where its two notes line up with the first two.',
  },
  {
    id: 'swordfish',
    name: 'Swordfish',
    tag: 'Three rows, three columns, one number',
    tip: 'Swordfish are rare. Check for them only after pairs, pointing and X-Wings come up empty.',
  },
  {
    id: 'xywing',
    name: 'XY-Wing',
    tag: 'Follow both choices of a two-note square',
    tip: 'Start from two-note squares: each could be a pivot. Look for two wings it sees, each with one of its numbers plus the same new number.',
  },
  {
    id: 'together',
    name: 'Putting it all together',
    tag: 'Choose what to look for next',
    tip: 'Easy checks first, every time. Hard patterns are only worth hunting when the easy ones are gone.',
  },
  {
    id: 'strong',
    name: 'Strong links',
    tag: 'A number with exactly two places',
    tip: 'Look at one number at a time. Rows, columns and boxes with just two of its notes soon jump out.',
  },
  {
    id: 'skyscraper',
    name: 'Skyscraper',
    tag: 'Two links with a shared floor',
    tip: 'Start from a number with lots of two-note rows (or columns). Look for two that line up at one end only.',
  },
  {
    id: 'kite',
    name: 'Two-String Kite',
    tag: 'A row and a column tied in one box',
    tip: 'Like a Skyscraper, but with one row and one column instead of two parallel lines. Look for the knot box first.',
  },
  {
    id: 'colouring',
    name: 'Simple Coloring',
    tag: 'Two colors along a chain of links',
    tip: 'Pick a number with lots of strong links. Color as far as the links go, then look for a square that sees both colors.',
  },
  {
    id: 'xyzwing',
    name: 'XYZ-Wing',
    tag: 'An XY-Wing with a three-note pivot',
    tip: 'Start from a three-note square. Find two two-note squares it sees, each using two of its numbers, with one in common.',
  },
  // the notation many solvers use before full notes (shown in Basics, after Scanning)
  {
    id: 'corner',
    name: 'Corner marks',
    tag: 'Last places for a number',
    tip: 'Take one number through every box. Each box where it’s down to two or three places gets its corner marks.',
  },
  {
    id: 'center',
    name: 'Center marks',
    tag: 'A square’s last few numbers',
    tip: 'Start with squares in busy rows, columns and boxes. They’re the ones most likely to be down to two or three numbers.',
  },
  {
    id: 'wwing',
    name: 'W-Wing',
    tag: 'Twin pairs tied by a strong link',
    tip: 'When two squares that don’t see each other hold the same pair, look for a strong link on one of its numbers that joins them.',
  },
  {
    id: 'er',
    name: 'Empty Rectangle',
    tag: 'A box’s row and column, and a strong link',
    tip: 'Take one number box by box. Find a box whose notes fit one row and one column, then a strong link in line with one of them.',
  },
];
export const SKILL_PREREQUISITES: Partial<Record<number, Technique[]>> = {
  [S.NOTES]: [S.SCAN],
  [S.NAKED_SINGLE]: [S.NOTES],
  [S.HIDDEN_SINGLE]: [S.NOTES],
  [S.ELIM]: [S.NOTES],
  [S.NAKED_SUBSET]: [S.NAKED_SINGLE, S.ELIM, S.CENTER],
  [S.HIDDEN_SUBSET]: [S.NAKED_SUBSET],
  [S.POINTING]: [S.HIDDEN_SINGLE, S.CORNER],
  [S.BOXLINE]: [S.POINTING],
  [S.XWING]: [S.POINTING],
  [S.SWORDFISH]: [S.XWING],
  [S.XYWING]: [S.NAKED_SUBSET],
  [S.STRONG]: [S.NOTES, S.POINTING],
  [S.SKYSCRAPER]: [S.STRONG, S.XWING],
  [S.KITE]: [S.SKYSCRAPER],
  [S.COLORING]: [S.STRONG],
  [S.XYZWING]: [S.XYWING],
  [S.CORNER]: [S.SCAN],
  [S.CENTER]: [S.SCAN],
  [S.WWING]: [S.STRONG, S.NAKED_SUBSET],
  [S.ER]: [S.POINTING, S.STRONG],
};
T.forEach((skill, t) => {
  skill.builds = SKILL_PREREQUISITES[t] ?? [];
});
// Wording varies by context, including the shorter names on Play results.
export const SKILL_NAMES: Partial<Record<Technique, Partial<Record<SkillForm, string>>>> = {
  [S.SCAN]: { move: 'scanning move' },
  [S.NAKED_SINGLE]: { family: 'Naked single', article: 'a naked single', move: 'naked single', play: 'Naked single' },
  [S.HIDDEN_SINGLE]: {
    family: 'Hidden single',
    article: 'a hidden single',
    move: 'hidden single',
    play: 'Hidden single',
  },
  [S.ELIM]: { move: 'elimination' },
  [S.NAKED_SUBSET]: {
    family: 'Naked pair, triple or quad',
    article: 'a naked pair, triple or quad',
    idle: 'naked pair, triple or quad',
  },
  [S.HIDDEN_SUBSET]: {
    family: 'Hidden pair, triple or quad',
    article: 'a hidden pair, triple or quad',
    idle: 'hidden pair, triple or quad',
  },
  [S.POINTING]: {
    family: 'Pointing',
    article: 'a pointing pair or triple',
    idle: 'pointing pair or triple',
    play: 'Pointing',
  },
  [S.BOXLINE]: {
    family: 'Box/line reduction',
    article: 'a box/line reduction',
    idle: 'box/line reduction',
    move: 'box/line reduction',
    play: 'Box/line',
  },
  [S.XWING]: { family: 'X-Wing', article: 'an X-Wing', idle: 'X-Wing', move: 'X-Wing', play: 'X-Wing' },
  [S.SWORDFISH]: {
    family: 'Swordfish',
    article: 'a Swordfish',
    idle: 'Swordfish',
    move: 'Swordfish',
    play: 'Swordfish',
  },
  [S.XYWING]: { family: 'XY-Wing', article: 'an XY-Wing', idle: 'XY-Wing', move: 'XY-Wing', play: 'XY-Wing' },
  [S.SKYSCRAPER]: {
    family: 'Skyscraper',
    article: 'a Skyscraper',
    idle: 'Skyscraper',
    move: 'Skyscraper',
    play: 'Skyscraper',
  },
  [S.KITE]: {
    family: 'Two-String Kite',
    article: 'a Two-String Kite',
    idle: 'Two-String Kite',
    move: 'Two-String Kite',
    play: 'Kite',
  },
  [S.COLORING]: {
    family: 'Simple Coloring',
    article: 'a Simple Coloring move',
    idle: 'Simple Coloring chain',
    move: 'Simple Coloring',
    play: 'Coloring',
  },
  [S.XYZWING]: { family: 'XYZ-Wing', article: 'an XYZ-Wing', idle: 'XYZ-Wing', move: 'XYZ-Wing', play: 'XYZ-Wing' },
  [S.WWING]: { family: 'W-Wing', article: 'a W-Wing', idle: 'W-Wing', move: 'W-Wing', play: 'W-Wing' },
  [S.ER]: {
    family: 'Empty Rectangle',
    article: 'an Empty Rectangle',
    idle: 'Empty Rectangle',
    move: 'Empty Rectangle',
    play: 'Empty Rectangle',
  },
};
// The difficulty picker describes groups of skills (audit E5: plain words, no "Singles only").
export const PLAY_LEVEL_NEEDS = [
  'Scanning and singles',
  'Needs pointing, box/line, pairs, triples or quads',
  'Needs Skyscraper, Kite, Coloring, Swordfish or Empty Rectangle',
  'Needs XY-Wing, XYZ-Wing or W-Wing',
];
// The skills each Play level's puzzles need, in path order: the techniques its library's solutions use (checked in
// content.test.ts), plus Scanning for Easy. Play setup says how many are learned, or which one to learn first.
export const PLAY_LEVEL_SKILLS: readonly (readonly Technique[])[] = (() => {
  const easy = [S.SCAN, S.NAKED_SINGLE, S.HIDDEN_SINGLE];
  const medium = [...easy, S.NAKED_SUBSET, S.HIDDEN_SUBSET, S.POINTING, S.BOXLINE];
  const hard = [...medium, S.XWING, S.SKYSCRAPER, S.KITE, S.ER, S.COLORING, S.SWORDFISH];
  return [easy, medium, hard, [...hard, S.XYWING, S.XYZWING, S.WWING]];
})();
export function skillName(t: Technique, form: SkillForm, size?: number): string | undefined {
  const names = SKILL_NAMES[t];
  const subset = t === S.NAKED_SUBSET || t === S.HIDDEN_SUBSET;
  const prefix = t === S.NAKED_SUBSET ? 'naked ' : 'hidden ';
  const point = () => 'pointing ' + (size === 2 ? 'pair' : 'triple');
  switch (form) {
    case 'display':
      return T[t]?.name;
    case 'move':
      if (subset) return prefix + groupWord(size);
      return t === S.POINTING ? point() : (names?.move ?? '');
    case 'find':
      if (subset) return prefix + (size === undefined ? 'pair, triple or quad' : groupWord(size));
      if (t === S.POINTING) return size === undefined ? 'pointing pair or triple' : point();
      return t === S.COLORING ? names!.idle : names!.article!.replace(/^an? /, '');
    case 'shape':
      return subset
        ? prefix + groupWord(size)
        : t === S.POINTING
          ? point()
          : t === S.BOXLINE
            ? 'box/line reduction'
            : names?.idle;
    case 'solve':
      return t === S.COLORING ? names!.idle : skillName(t, 'move', size);
    case 'play':
      if (subset) return cap(prefix) + (['pair', 'triple', 'quad'][(size ?? 0) - 2] || 'group');
      return names?.play || T[t]!.name;
    case 'spotTap':
      return SINGLE_SQUARE_ANSWERS.has(t)
        ? 'tap its square'
        : t === S.STRONG
          ? 'tap its two squares'
          : FOUR_SPOT_TAPS.has(t)
            ? 'tap its four squares'
            : t === S.XYWING || t === S.XYZWING
              ? 'tap its three squares'
              : t === S.ER
                ? 'tap the box’s squares and the link’s two ends'
                : 'tap its squares';
    default:
      return names?.[form];
  }
}
// A missing move has no label. Other labels use the number of squares in the pattern.
export const techLabel = (move: Move | null | undefined) => (move ? skillName(move.t, 'move', move.key.length) : '');

// X-Wing and Swordfish "where to look": the lines the pattern is built on, rows or columns as on the board
// (bk 'row' or 'column'; with no pattern to go by, both). d names the digit when only its notes show.
export const fishLook = (t: Technique, bk?: string | null, d?: number) => {
  const B = bk ? bk + 's' : 'rows (or columns)',
    C = bk ? (bk === 'row' ? 'columns' : 'rows') : 'columns (or rows)',
    has = (d || 'it') + ' has';
  return (
    (d ? '' : 'Pick a number. ') +
    (t === S.XWING
      ? 'Look for ' +
        B +
        ' where ' +
        has +
        ' exactly two notes. Then look for a second ' +
        (bk || 'one') +
        ' with the same two ' +
        C +
        '.'
      : 'Look for three ' + B + ' where ' + has + ' only two or three notes, all inside the same three ' + C + '.')
  );
};
// Hand-written "where to look" tips, shown as the first hint.
export const LOOK = [
  'Pick one number and one row, column or box that is missing it. A square that sees a copy of that number can’t take it; look for the one square left.',
  'For the marked square, go through 1 to 9 and drop any number already in its row, then its column, then its box.',
  'Run your eye over the notes and look for a square with only one small number in it.',
  'Pick a number and a box (or row, or column). Count its notes there. Just one? That’s your hidden single.',
  'Find the number that was just placed. Check its row, its column and its box for notes of that number.',
  'Look for two squares in the same row, column or box with exactly the same two notes, like 4 7 and 4 7, or three squares that hold only three numbers between them. Quads are rare: check for them after triples.',
  'Pick a row, column or box and count where each number can go. Two numbers that only fit in the same two squares form a hidden pair; three in the same three squares, a hidden triple. Quads are rare: check for them after triples.',
  'Go box by box. Pick a number and check whether all its notes inside the box sit on one row or one column.',
  'Go row by row (then column by column). Pick a number and check whether all its notes on that line sit inside one box.',
  fishLook(S.XWING),
  fishLook(S.SWORDFISH),
  'Look for squares with exactly two notes. Pick one as the pivot and check the squares it sees for two wings: each shares one of its numbers, and both share one new number.',
  'Start with singles: scan for a square with one note, or a number with one place. Only when none are left, look for pointing, then pairs, then the bigger patterns.',
  'Look only at the number’s notes inside the outlined area. Count them: a strong link has exactly two.',
  'Pick one number and find two rows (or columns) where it has exactly two notes. Check whether one end of each lines up and the other doesn’t.',
  'Pick one number and find a row and a column with exactly two notes each. Check whether one end of each sits in the same box.',
  'Pick a number with lots of two-note rows, columns or boxes. Follow its strong links, color them in two colors, then look for a square that sees both colors, or two squares of one color in the same row, column or box.',
  'Look for squares with exactly three notes. For each one, check the squares it sees for two with two notes each, both made from its three numbers and sharing one of them.',
  'Pick one number and one box. A square in the box that sees a copy of that number can’t take it; count the squares left.',
  'For the marked square, go through 1 to 9 and drop any number already in its row, column or box. Every number left is a center mark.',
  'Look for two squares with the same two notes that don’t share a row, column or box. Then look for a strong link on one of those numbers, with one end seeing each square.',
  'Pick a number and go box by box. Look for a box whose notes for it all sit in one row and one column. Then look outside the box for a strong link on that number, with one end in line with that row or column.',
];
export const N = T.length;
export const IDS = T.map((x) => x.id);
export const tIndex = (id: string) => IDS.indexOf(id);
// The next skill (Next skill buttons): the next on the main path; in the side branch, Center after Corner, then back
// to the main path after Scanning, where the branch starts.
export const nextLesson = (t: Technique): Technique => {
  if (isSide(t)) {
    const k = SIDE_BRANCH.skills.indexOf(t);
    return SIDE_BRANCH.skills[k + 1] ?? MAIN[MAIN.indexOf(SIDE_BRANCH.after) + 1] ?? t;
  }
  return MAIN[MAIN.indexOf(t) + 1] ?? t;
};
/**
 * The next skill not mastered yet (review 4 C13): Mastered's "Next skill" passes over skills already mastered, so a
 * returning player never lands on another Mastered screen. Past the end of the path, the first main skill still to
 * master; t itself when there's none.
 */
export const nextToMaster = (t: Technique, mastered: (k: Technique) => boolean): Technique => {
  for (let k = nextLesson(t), seen = 0; k !== t && seen < 40; k = nextLesson(k), seen++) {
    if (!mastered(k)) return k;
    if (nextLesson(k) === k) break;
  }
  return MAIN.find((k) => k !== t && !mastered(k)) ?? t;
};
