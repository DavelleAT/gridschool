import { FIND_IN_ONE_AREA, S, SPOT_ONE_DIGIT, SINGLE_SQUARE_ANSWERS, SUBSET_SKILLS, YES_NO_SKILLS } from './curriculum';
import { movesFor, sameSet, strongLinks } from './solver';
import { skillName, techLabel } from './lessons';
import { aN, cap, hash, list, numWord, sharedKind, unitName } from './words';
import { facts, lineList } from './facts';
/* eslint-disable @typescript-eslint/no-non-null-assertion, @typescript-eslint/restrict-plus-operands -- Question invariants and legacy message interpolation. */
import type { Technique } from './curriculum';
import type { Position, Question } from './question';
import type { Move } from './types';

// Simple Coloring erases by one of two rules: a square that sees both colors, or the color that sees itself (wrap).
// Each color is named with its shape too, so it never rests on color alone (D2)
const colourWhere = (x: { facts?: { colour?: { rule: string } } | null }) =>
  x.facts?.colour?.rule === 'wrap'
    ? 'from every square of the color with two squares that see each other'
    : 'from every square that sees a blue square (circles) and an orange square (diamonds)';

// Task instructions and Find questions.

/* ---------------- prompts ---------------- */
// Find questions ("Find the X-Wing"): the board always has the pattern, and you tap its squares and Check, as in
// Spot practice. The rest (do the notes need fixing, does the new digit leave notes to erase, do you need more
// than singles) are a plain Yes or No.
export const spotTaps = (t: Technique) => !YES_NO_SKILLS.has(t);
// Find names a digit in Simple Coloring, on level-1 Spot boards, and in some warm-up examples.
export const namedDigit = (task: Question) =>
  task.only ||
  (task.kind === 'find' &&
  (task.x.t === S.COLORING || (task.mode === 'learn' && task.example <= 1 && SPOT_ONE_DIGIT.has(task.x.t)))
    ? task.x.facts?.digit
    : 0) ||
  0;
// Every instance of the pattern a Find question takes. Scanning and strong links ask about one area: just its move.
// Strong links' Find question in Practice (anyLink) names only the digit: every strong link on it, in any area.
export const findInstances = (x: Position): Move[] =>
  x.anyLink
    ? strongLinks(x.b, x.m!, x.digit).map((L) => ({ t: S.STRONG, key: L.cells, put: null, cut: [], u: L.u }))
    : FIND_IN_ONE_AREA.has(x.t)
      ? [x.move!]
      : movesFor(x.b, x.m!, x.t);
export const findTarget = (t: Technique, mv: Move) => (mv.put && SINGLE_SQUARE_ANSWERS.has(t) ? [mv.put[0]] : mv.key);
// A Find question whose answer is one square: a new tap replaces the pick, so a wrong one never sticks.
export const findOne = (task: Question) =>
  !!task.x.move &&
  (task.kind === 'find' || (task.kind === 'spot' && spotTaps(task.x.t))) &&
  findInstances(task.x).every((m) => findTarget(task.x.t, m).length === 1);
// What a Find question calls the pattern: groups by their size (a hidden triple), the rest by name. With several
// on the board, groups go by the family name, as any of them will do.
export function findName(x: Position) {
  return skillName(x.t, 'find', findInstances(x).length < 2 ? x.move!.key.length : undefined);
}
// The question: "Find the X-Wing" when the board has just one (every Spot practice and Practice board does),
// "Find an X-Wing" when it has several. Naked and hidden groups never say their size: "Find the naked pair, triple
// or quad" (the size would be a free hint).
export function findLine(x: Position) {
  const t = x.t;
  if (SUBSET_SKILLS.has(t)) return 'Find ' + (findInstances(x).length > 1 ? 'a ' : 'the ') + skillName(t, 'find');
  if (t === S.SCAN) return 'Where does the ' + x.digit + ' go in ' + unitName(x.unit) + '?';
  if (t === S.STRONG) return 'Find the strong link for ' + x.digit + ' in ' + unitName(x.unit);
  if (t === S.CORNER) return 'Find every place for the ' + x.digit + ' in ' + unitName(x.unit);
  if (t === S.CENTER) return 'Find the square that can only be ' + list(x.notes!, 'or');
  return 'Find ' + (findInstances(x).length > 1 ? aN(findName(x)) : 'the ' + findName(x));
}
// An answer that taps another instance than the board's own: that one becomes the move, so the feedback and the
// squares shown are about the one you found.
export function findAdopt(x: Position, sel: ReadonlySet<number>) {
  const mv = findInstances(x).find((m) => sameSet(sel, findTarget(x.t, m)));
  if (mv && !sameSet(sel, findTarget(x.t, x.move!))) {
    if (mv.u != null) x.unit = mv.u;
    x.move = mv;
    x.facts = facts(mv, x.b, x.m, x);
  }
}
export function promptFor(task: Question): Prompt {
  const { kind, x, mode, example: e } = task,
    t = x.t,
    f = x.facts,
    learn = mode === 'learn';
  const n = f?.digit,
    k = x.move?.key.length;
  if (kind === 'explain') return { title: task.opts!.q, text: '' };
  if ((t === S.CORNER || t === S.CENTER) && kind !== 'spot') return marksPrompt(task);
  if (kind === 'spot') {
    if (t === S.NOTES) return { title: 'Spot it', text: 'Do the marked square’s notes need fixing?' };
    if (t === S.ELIM)
      return { title: 'Spot it', text: 'Does the new ' + x.digit + ' (marked) leave any notes to erase?' };
    if (t === S.TOGETHER)
      return { title: 'Spot it', text: 'Do you need anything beyond singles to make progress here?' };
    if (t === S.STRONG)
      return {
        title: 'Spot it',
        text: 'Do the ' + x.digit + ' notes in ' + unitName(x.unit) + ' (outlined) make a strong link?',
      };
    return { title: 'Find it', text: findLine(x), how: cap(skillName(t, 'spotTap')!) + ', then Check.' };
  }
  if (kind === 'order')
    return {
      title: 'What’s next?',
      text: learn
        ? 'There are no singles on this board. Which skill gives you the next move?'
        : 'Which skill gives you the next move here?',
    };
  if (kind === 'notes')
    return {
      title: 'Write the notes',
      text:
        learn && e === 0
          ? 'Tap every number the marked square could still be. Its row, column and box are shaded to help.'
          : 'Tap every number the marked square could still be.',
    };
  if (kind === 'notesMulti')
    return {
      title: 'Write the notes',
      text: 'Write the notes for each marked square. Tap a square, then tap its numbers. Check when all of them are done.',
    };
  if (kind === 'place') {
    if (t === S.TOGETHER) return { title: 'Make the move', text: 'Tap the square and choose its number.' };
    if (learn) return { title: 'Place it', text: 'Which number goes in the outlined square? Tap it on the pad.' };
    return {
      title: 'Place it',
      text:
        t === S.NAKED_SINGLE
          ? 'Find the naked single: tap its square, then choose the number.'
          : 'Find the hidden single: tap its square, then choose the number.',
    };
  }
  if (kind === 'cut') {
    if (t === S.ELIM)
      return {
        title: 'Tidy the notes',
        text: learn
          ? cap(aN(x.digit)) +
            ' was just placed (marked). Tap each square with an out-of-date ' +
            x.digit +
            ' note, then erase it.'
          : 'Erase every ' + x.digit + ' note the new ' + x.digit + ' (marked) sees. Tap a square, then the note.',
      };
    if (t === S.TOGETHER)
      return {
        title: 'Make the move',
        text: 'The pattern is marked. Tap a square, then tap the notes it lets you erase.',
      };
    if (t === S.COLORING && learn)
      return {
        title: 'Erase the notes',
        text:
          'Now erase the ' + x.facts!.digit + 's ' + colourWhere(x) + '. Tap a square, then tap the notes to erase.',
      };
    if (t === S.COLORING && !learn)
      return {
        title: 'Erase the notes',
        // one line (B20, Review 4): it ran to six at 320; the chain is on the board, the keys say how to erase
        text:
          x.facts?.colour?.rule === 'wrap'
            ? 'Erase every ' + x.facts.digit + ' of the color with two squares that see each other.'
            : 'Erase each ' + x.facts!.digit + ' that sees both colors (circles and diamonds).',
      };
    if (t === S.KITE && !learn)
      return {
        title: 'Erase the notes',
        text:
          'The kite is marked: its knot and its two free ends. Erase the ' +
          x.facts!.digit +
          's from every square that sees both free ends: tap a square, then its notes.',
      };
    if (t === S.XYWING && !learn)
      return {
        title: 'Erase the notes',
        text:
          'The XY-Wing is marked: the pivot and its two wings. Erase the ' +
          x.facts!.digit +
          's from every square that sees both wings: tap a square, then its notes.',
      };
    if (t === S.XYZWING && !learn)
      return {
        title: 'Erase the notes',
        text:
          'The XYZ-Wing is marked: the pivot and its two wings. Erase the ' +
          x.facts!.digit +
          's from every square that sees the pivot and both wings: tap a square, then its notes.',
      };
    if (t === S.SKYSCRAPER && !learn)
      return {
        title: 'Erase the notes',
        text:
          'The Skyscraper is marked: the floor with a bar along its bottom, the roof with one along its top. Erase the ' +
          x.facts!.digit +
          's from every square that sees both roof squares: tap a square, then its notes.',
      };
    if (t === S.WWING && !learn)
      return {
        title: 'Erase the notes',
        text:
          'The W-Wing is marked: the wings and the strong link. Erase the ' +
          x.facts!.digit +
          's from every square that sees both wings: tap a square, then its notes.',
      };
    if (t === S.ER && !learn)
      return {
        title: 'Erase the notes',
        text:
          'The Empty Rectangle is marked: the box’s squares and the strong link. Erase the ' +
          x.facts!.digit +
          ' from the square in line with both the box and the far end of the link.',
      };
    // which squares lose the note, in sees wording, true for each pattern (Bob, step 8)
    const d = x.facts ? x.facts.digit : 0;
    const E =
      t === S.NAKED_SUBSET
        ? 'the group’s numbers from every other square that sees the whole group'
        : t === S.HIDDEN_SUBSET
          ? 'the other notes from the pattern squares'
          : t === S.POINTING || t === S.BOXLINE
            ? 'the ' + d + 's from every square that sees all the pattern squares'
            : t === S.XWING || t === S.SWORDFISH
              ? 'the ' + d + 's from every other square that sees two pattern squares in one line'
              : t === S.SKYSCRAPER
                ? 'the ' + d + 's from every square that sees both roof squares'
                : t === S.KITE
                  ? 'the ' + d + 's from every square that sees both free ends'
                  : t === S.XYWING || t === S.WWING
                    ? 'the ' + d + 's from every square that sees both wings'
                    : t === S.XYZWING
                      ? 'the ' + d + 's from every square that sees the pivot and both wings'
                      : t === S.COLORING
                        ? 'the ' + d + 's ' + colourWhere(x)
                        : t === S.ER
                          ? 'the ' + d + ' from the square in line with both the box and the far end of the link'
                          : 'the notes the pattern clears';
    return {
      title: 'Erase the notes',
      text: learn
        ? 'Now erase ' + E + '. Tap a square, then tap the notes to erase.'
        : 'The ' + techLabel(x.move) + ' is marked. Erase ' + E + ': tap a square, then its notes.',
    };
  }
  // find
  const ex = learn ? e : 3;
  if (t === S.SCAN)
    return {
      title: 'Find it',
      text:
        ex === 0
          ? 'Where does the ' + n + ' go in ' + unitName(x.unit) + '? Tap the one square left.'
          : 'Where does the ' + n + ' go in ' + unitName(x.unit) + '? Tap the only square that works.',
    };
  if (t === S.NAKED_SINGLE) return { title: 'Find it', text: 'Tap the square that has only one note.' };
  if (t === S.STRONG)
    return {
      title: 'Find it',
      text: x.anyLink
        ? 'Find a strong link on ' + n + ' and tap its two squares.'
        : ex === 0
          ? 'The ' +
            n +
            ' notes in ' +
            unitName(x.unit) +
            ' are highlighted. Tap the two squares that could be ' +
            n +
            '.'
          : 'Tap the two squares that form a strong link for ' + n + ' in ' + unitName(x.unit) + '.',
    };
  if (t === S.HIDDEN_SINGLE)
    return {
      title: 'Find it',
      text:
        ex === 0
          ? 'In ' + unitName(f!.unit!) + ', where can ' + n + ' go? Tap the only square with ' + aN(n) + ' note.'
          : ex === 1
            ? 'Somewhere on this board, ' + n + ' has only one place in a row, column or box. Tap that square.'
            : 'Find the hidden single: a number with just one place in a row, column or box. Tap its square.',
    };
  if (t === S.NAKED_SUBSET)
    return {
      title: 'Find it',
      text:
        ex === 0
          ? 'Look in ' +
            unitName(f!.unit!) +
            '. Tap the ' +
            numWord(k) +
            ' squares that only hold ' +
            list(f!.group) +
            ' between them.'
          : ex === 1
            ? 'Find ' +
              numWord(k) +
              ' squares in one row, column or box that share just ' +
              numWord(k) +
              ' numbers and let you erase a note. Tap them.'
            : learn && k === 4
              ? 'This one is a quad: four squares in one row, column or box that share just four numbers. Find the one that lets you erase a note and tap its squares.'
              : 'Find the naked pair, triple or quad that lets you erase a note, and tap its squares.',
    };
  if (t === S.HIDDEN_SUBSET)
    return {
      title: 'Find it',
      text:
        ex === 0
          ? 'In ' + unitName(f!.unit!) + ', ' + list(f!.group) + ' can only go in ' + numWord(k) + ' squares. Tap them.'
          : ex === 1
            ? 'In ' +
              unitName(f!.unit!) +
              ', find ' +
              numWord(k) +
              ' numbers that only fit in ' +
              numWord(k) +
              ' squares, where those squares have other notes to erase. Tap them.'
            : learn && k === 4
              ? 'This one is a quad: four numbers that only fit in four squares of one row, column or box. Find the one that lets you erase a note and tap its squares.'
              : 'Find the hidden pair, triple or quad that lets you erase a note, and tap its squares.',
    };
  if (t === S.POINTING)
    return {
      title: 'Find it',
      text:
        ex === 0
          ? 'Look at the ' + n + 's in ' + unitName(f!.box!) + '. Tap every square in that box that could be ' + n + '.'
          : ex === 1
            ? 'Find a box whose ' +
              n +
              ' notes all sit on one line, with a ' +
              n +
              ' to erase further along it. Tap them.'
            : 'Find the pointing pair or triple that lets you erase a note, and tap its squares.',
    };
  if (t === S.BOXLINE)
    return {
      title: 'Find it',
      text:
        ex === 0
          ? 'Look along ' + unitName(f!.line!) + '. Tap every square on it that could be ' + n + '.'
          : ex === 1
            ? 'Find a line whose ' +
              n +
              ' notes all sit in one box, with a ' +
              n +
              ' to erase elsewhere in that box. Tap them.'
            : 'Find the box/line reduction that lets you erase a note, and tap its squares.',
    };
  if (t === S.XWING)
    return {
      title: 'Find it',
      text:
        ex === 0
          ? 'Look at the ' +
            n +
            's in ' +
            lineList(f!.shape!.baseKind, f!.shape!.bases!) +
            '. Tap the four squares where they can go.'
          : ex === 1
            ? 'Find the X-Wing on the ' + n + 's that lets you erase a note. Tap its four corners.'
            : 'Find the X-Wing that lets you erase a note and tap its four corners.',
    };
  if (t === S.SWORDFISH)
    return {
      title: 'Find it',
      text:
        ex === 0
          ? 'Look at the ' +
            n +
            's in ' +
            lineList(f!.shape!.baseKind, f!.shape!.bases!) +
            '. Tap every square where they can go.'
          : ex === 1
            ? 'Find the Swordfish on the ' + n + 's that lets you erase a note. Tap all of its squares.'
            : 'Find the Swordfish that lets you erase a note and tap all of its squares.',
    };
  if (t === S.COLORING)
    return {
      title: 'Find it',
      text:
        ex === 0
          ? 'The ' + n + 's in the chain are highlighted. Tap every square in the chain.'
          : ex === 1
            ? 'Follow the strong links on the ' +
              n +
              's from square to square. Find the chain that lets you erase a note and tap every square in it.'
            : 'Find the chain on the ' + n + 's that lets you erase a note, and tap all of its squares.',
    };
  if (t === S.KITE)
    return {
      title: 'Find it',
      text:
        ex === 0
          ? 'Look at the ' +
            n +
            's in ' +
            unitName(f!.kite!.rowU!) +
            ' and ' +
            unitName(f!.kite!.colU) +
            '. Tap the four squares where they can go.'
          : ex === 1
            ? 'Find a kite on the ' +
              n +
              's that erases a note: a row and a column with two each, tied in one box. Tap its four squares.'
            : 'Find the Two-String Kite that lets you erase a note and tap its four squares.',
    };
  if (t === S.SKYSCRAPER)
    return {
      title: 'Find it',
      text:
        ex === 0
          ? 'Look at the ' +
            n +
            's in ' +
            lineList(f!.sky!.baseKind, f!.sky!.bases) +
            '. Tap the four squares where they can go.'
          : ex === 1
            ? 'Find the Skyscraper on the ' +
              n +
              's that lets you erase a note: two ' +
              f!.sky!.baseKind +
              's with two notes each and a shared floor. Tap its four squares.'
            : 'Find the Skyscraper that lets you erase a note and tap its four squares.',
    };
  if (t === S.XYZWING)
    return {
      title: 'Find it',
      text:
        ex === 0
          ? 'The pivot is outlined. Tap it and the two wings that let you erase a note.'
          : ex === 1
            ? 'Find a three-note pivot and two two-note wings sharing one number that let you erase a note. Tap all three.'
            : 'Find the XYZ-Wing that lets you erase a note and tap its three squares.',
    };
  if (t === S.WWING)
    return {
      title: 'Find it',
      text:
        ex === 0
          ? 'The two wings are outlined. Tap them and the two ends of the strong link that ties them.'
          : ex === 1
            ? 'Find two squares with the same two notes, tied by a strong link, that let you erase a note. Tap them and the link’s two ends.'
            : 'Find the W-Wing that lets you erase a note and tap its four squares.',
    };
  if (t === S.ER)
    return {
      title: 'Find it',
      text:
        ex === 0
          ? 'Look at the ' +
            n +
            's in ' +
            unitName(f!.er!.boxU) +
            ' (outlined). Tap them, and the two ends of the strong link in line with them.'
          : ex === 1
            ? 'Find a box whose ' +
              n +
              ' notes sit in one row and one column, and a strong link on ' +
              n +
              ' in line with one of them. Tap the box’s ' +
              n +
              's and the link’s two ends.'
            : 'Find the Empty Rectangle that lets you erase a note. Tap the box’s squares and the link’s two ends.',
    };
  if (t === S.XYWING)
    return {
      title: 'Find it',
      text:
        ex === 0
          ? 'The pivot is outlined. Tap it and the two wings that let you erase a note.'
          : ex === 1
            ? 'Find a two-note pivot and two wings that share a number and let you erase a note. Tap all three.'
            : 'Find the XY-Wing that lets you erase a note and tap its three squares.',
    };
  return { title: 'Find it', text: 'Tap every square in the pattern.' };
}

// Corner and center marks: two or three right ways to ask each question, picked per board.
export function marksPrompt(task: Question): Prompt {
  const { kind, x, mode, example: e } = task,
    t = x.t,
    f = x.facts,
    n = f!.digit,
    learn = mode === 'learn',
    r = hash(x.id + kind) % 3;
  if (t === S.CORNER) {
    const U = unitName(x.unit),
      N = cap(aN(n));
    if (kind === 'find')
      return {
        title: 'Mark it',
        text:
          learn && e === 0
            ? 'Where can the ' +
              n +
              ' go in ' +
              U +
              '? The marked ' +
              n +
              's see most of it. Tap every square left, then Check.'
            : [
                'Mark where the ' + n + ' can go in ' + U + '. Tap each square, then Check.',
                'Where can the ' + n + ' still go in ' + U + '? Tap every square, then Check.',
                'Tap the squares in ' + U + ' that can still take ' + aN(n) + ', then Check.',
              ][r]!,
      };
    return {
      title: 'Place it',
      text: [
        'The ' +
          n +
          's in ' +
          U +
          ' have corner marks. ' +
          N +
          ' just landed in ' +
          unitName(f!.line!) +
          ' (marked). Place the box’s ' +
          n +
          '.',
        'The marked ' +
          n +
          ' just landed and sees a corner mark. Where does the ' +
          n +
          ' in ' +
          U +
          ' go now? Tap its square, then ' +
          n +
          '.',
        N +
          ' just landed (marked), and one corner mark is left standing. Place the ' +
          n +
          ' there: tap its square, then ' +
          n +
          '.',
      ][learn ? 0 : r]!,
    };
  }
  if (kind === 'notes')
    return {
      title: 'Center marks',
      text:
        learn && e === 0
          ? 'Which numbers can go in the marked square? Tap them all, then Check. Its row, column and box are shaded to help.'
          : [
              'Which numbers can go in the marked square? Tap them all, then Check.',
              'Write the center marks for the marked square: tap every number it can still be.',
              'What can the marked square still be? Tap every number that fits, then Check.',
            ][r]!,
    };
  const L = x.land,
    i = x.cell,
    came =
      L!.length === 1
        ? cap(aN(L![0]![1])) + ' just landed in its ' + sharedKind(L![0]![0], i) + ' (marked).'
        : cap(aN(L![0]![1])) + ' and ' + aN(L![1]![1]) + ' just landed (marked).';
  return {
    title: 'Place it',
    text:
      came +
      ' ' +
      [
        'Which number goes in the square with center marks now?',
        'What’s left for the square with center marks? Tap it on the pad.',
        'Place the last number in the square with center marks.',
      ][learn ? 0 : r]!,
  };
}

export interface Prompt {
  title: string;
  text: string;
  how?: string;
}
