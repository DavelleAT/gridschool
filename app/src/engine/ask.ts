// What the green area says in Practice and the level checks: the question, a reason for each wrong answer, what's said
// when it's right and when it's shown, and the hint steps. Each is a headline and, often, a line under it. What an
// answer is worth is check.ts's business alone; this only puts it in words, and says what the board points at.
import { blame, blameSays, thirdPlace } from './blame';
import { idleShapes } from './check';
import { GROUPS, S, SPOT_ONE_DIGIT, SUBSET_SKILLS, type Technique } from './curriculum';
import { commonUnits, setName, type Facts } from './facts';
import { hintText } from './hints';
import { SKILL_NAMES, skillName } from './lessons';
import { spotTaps } from './prompts';
import type { Position, Question, Words } from './question';
import { bit, candidates, digits, peers, row, col, sameSet, size, units, values } from './solver';
import type { Move } from './types';
import { aN, cap, groupWord, list, numWord, sharedKind, unitKind, unitSay } from './words';
/* eslint-disable @typescript-eslint/no-non-null-assertion -- the question invariants check.ts relies on too */

/** What a reason points at on the board. */
export interface AskShow {
  /** squares you tapped that are wrong */
  wrong?: number[];
  /** the number already there, and the square it looks at: [from, to] */
  clash?: readonly [number, number];
  /** areas and squares it calls outlined */
  outline?: number[];
  miss?: number[];
  /** notes flipped: "square:number" */
  badNotes?: string[];
}
export interface AskReason {
  words: Words;
  show: AskShow;
}
const why = (head: string, line = '', show: AskShow = {}): AskReason => ({
  words: line ? [head, line] : [head],
  show,
});

const both = (k: number) => (k === 2 ? 'both' : `all ${numWord(k)}`);
/** "rows 3 and 6" */
const linesSay = (kind: string, at: readonly number[]) =>
  `${kind}${at.length > 1 ? 's' : ''} ${list(at.map((i) => i + 1))}`;
/** Lessons call it "row 3"; the live app's hints say "the 3rd row". One name for each thing. */
export const plainUnits = (s: string) =>
  s
    .replace(
      /\bthe ((?:\d\w\w(?:, | and )?)+) (row|column)s\b/g,
      (_, at: string, kind: string) => `${kind}s ${at.replace(/(\d)\w\w/g, '$1')}`,
    )
    .replace(/\bthe (\d)(?:st|nd|rd|th) (row|column)\b/g, '$2 $1')
    .replace(/\bthe (?:top|left) (row|column)\b/g, '$1 1')
    .replace(/\bthe (?:bottom|right) (row|column)\b/g, '$1 9');

/** The mock's words for two of a number in one area. */
export const clashSay = (n: number, kind: string): Words => [
  `This ${String(n)} is in the same ${kind}.`,
  `A ${kind} can have only one ${String(n)}.`,
];
const far = (a: number, b: number) => Math.hypot(row(a) - row(b), col(a) - col(b));
/** The nearest number that rules `n` out of square `i`, if one does. */
export function clashAt(b: readonly number[], i: number, n: number): number | undefined {
  return peers[i]!.filter((j) => b[j] === n).sort((a, c) => far(a, i) - far(c, i))[0];
}
function clashWhy(x: Position, i: number, n: number, show: AskShow = {}): AskReason | null {
  const from = clashAt(x.b, i, n);
  if (from === undefined) return null;
  return { words: clashSay(n, sharedKind(from, i)), show: { ...show, clash: [from, i] } };
}

const levelOf = (t: Technique) => GROUPS.findIndex(([, , ts]) => ts.includes(t));
const levelName = (t: Technique) => GROUPS[levelOf(t)]?.[0] ?? '';

// ---------------------------------------------------------------- the patterns

/** "pair", "X-Wing": what an Erase question calls the green squares. */
function shapeName(mv: Move): string {
  if (SUBSET_SKILLS.has(mv.t)) return groupWord(mv.key.length);
  if (mv.t === S.BOXLINE) return mv.key.length === 2 ? 'pair' : 'triple';
  if (mv.t === S.KITE) return 'kite';
  return skillName(mv.t, 'move', mv.key.length) ?? '';
}
const greens = (k: number) => (k === 1 ? 'the green square' : `the ${numWord(k)} green squares`);

/** The areas a naked group uses its numbers up in: "column", or "column or box" when it sits in both. */
function groupAreas(mv: Move, f: Facts): string {
  const at = commonUnits(mv.key).filter((u) => mv.cut.some(([j]) => units[u]!.includes(j)));
  return list((at.length ? at : [f.unit!]).map(unitKind), 'or');
}

/** What's known about the green squares, before anything is erased. */
function patternFact(mv: Move, f: Facts): string {
  const n = String(f.digit);
  const k = mv.key.length;
  switch (mv.t) {
    case S.NAKED_SUBSET:
      return `${cap(greens(k))} hold only ${list(f.group)}.`;
    case S.HIDDEN_SUBSET:
      return `In this ${unitKind(f.unit!)}, the ${list(f.group.map(String), 'and the')} can only go in ${greens(k)}.`;
    case S.POINTING:
      return `In this box, the ${n} can only go in ${greens(k)}.`;
    case S.BOXLINE:
      return `In this ${unitKind(f.line!)}, the ${n} can only go in ${greens(k)}.`;
    case S.XWING:
    case S.SWORDFISH:
      return `In the outlined ${f.shape!.baseKind}s, the ${n} can only go in the green squares.`;
    case S.SKYSCRAPER:
      return `At least one of the green roof squares is ${n}.`;
    case S.KITE:
      return `At least one of the green free ends is ${n}.`;
    case S.XYWING:
    case S.WWING:
      return `At least one of the green wings is ${n}.`;
    case S.XYZWING:
      return `The ${n} is in the outlined pivot or a green wing.`;
    case S.ER:
      return `The box’s ${n}s are green, and the strong link’s ends are outlined.`;
    case S.COLORING:
      return f.colour!.rule === 'wrap'
        ? `Two squares of one color share ${aN(unitKind(f.colour!.clash!.u))}.`
        : `The ${n}s are either the green circles or the pink diamonds.`;
    default:
      return '';
  }
}

/** Why the struck notes go: true of the board as it stands. */
export function patternWhy(x: Position): string {
  const mv = x.move!;
  const f = x.facts!;
  const n = String(f.digit);
  const k = mv.key.length;
  switch (mv.t) {
    case S.NAKED_SUBSET:
      return `The ${list(f.group.map(String), f.group.length > 2 ? 'and' : 'and the')} go in ${greens(k)}, so no other square in the ${groupAreas(mv, f)} can have them.`;
    case S.HIDDEN_SUBSET:
      return `The ${list(f.group.map(String), 'and the')} need ${both(k)} green squares, so no other note there can stay.`;
    case S.POINTING:
      return `${patternFact(mv, f)} So the rest of their ${unitKind(f.line!)} can’t be ${n}.`;
    case S.BOXLINE:
      return `${patternFact(mv, f)} So the rest of their box can’t be ${n}.`;
    case S.XWING:
    case S.SWORDFISH:
      return `${patternFact(mv, f)} That uses up the ${n} in ${both(f.shape!.crossU.length)} ${f.shape!.crossKind}s.`;
    case S.SKYSCRAPER:
    case S.KITE:
    case S.XYWING:
    case S.WWING:
      return `${patternFact(mv, f)} A square that sees both can’t be ${n}.`;
    case S.XYZWING:
      return `${patternFact(mv, f)} A square that sees all three can’t be ${n}.`;
    case S.ER:
      return `Whichever end of the link is ${n}, this square can’t be: it sees one, and the box needs the other.`;
    case S.COLORING: {
      const c = f.colour!;
      if (c.rule !== 'wrap') return `One of the two colors is ${n}. A square that sees both can’t be.`;
      const side = c.clash!.side;
      const shapes = side ? 'pink diamonds' : 'green circles';
      return `Two ${shapes} share ${aN(unitKind(c.clash!.u))}, so ${setName(side)} can’t be ${n}.${
        c.outside.length ? ' Nor can a square that sees both colors.' : ''
      }`;
    }
    case S.STRONG:
      return `This ${unitKind(x.unit)} has exactly two places for ${n}. One of them has to be it.`;
    default:
      return '';
  }
}

/** Why a single goes where it goes. */
function placeWhy(x: Position): string {
  const mv = x.move!;
  const n = String(mv.put![1]);
  const [i] = mv.put!;
  if (mv.t === S.SCAN) return `Other ${n}s see every other square in the ${unitKind(x.unit)}.`;
  if (x.t === S.CORNER) return `The new ${n} rules out every other corner note in the box.`;
  if (x.t === S.CENTER) {
    const gone = x.land!.map(([, d]) => d);
    return `The green ${list(gone)} ${gone.length > 1 ? 'rule' : 'rules'} out every other note here.`;
  }
  if (mv.t === S.HIDDEN_SINGLE) return `No other square in the ${unitKind(x.facts!.unit!)} can be ${n}.`;
  return size(x.m?.[i] ?? 0) === 1 || mv.t === S.NAKED_SINGLE
    ? 'Every other number is already in its row, column or box.'
    : '';
}

// ---------------------------------------------------------------- the question

const TAP_ERASE = 'Tap a square, then its';
function cutAsk(x: Position): Words {
  const mv = x.move!;
  const f = x.facts!;
  const n = String(f.digit ?? x.digit);
  if (mv.t === S.ELIM || x.t === S.ELIM)
    return [`Erase the ${String(x.digit)}s the new ${String(x.digit)} rules out.`, `${TAP_ERASE} ${String(x.digit)}.`];
  const tap = SUBSET_SKILLS.has(mv.t) ? 'Tap a square, then the notes to erase.' : `${TAP_ERASE} ${n}.`;
  const head = mv.t === S.COLORING ? 'Erase what the colors rule out.' : `Erase what this ${shapeName(mv)} rules out.`;
  return [head, `${patternFact(mv, f)} ${tap}`];
}

const ERASES = 'It has to let you erase a note.';
function findAsk(q: Question): Words {
  const { x } = q;
  const t = x.t;
  const f = x.facts!;
  const n = String(f.digit);
  const k = x.move!.key.length;
  const ex = q.mode === 'learn' ? q.example : 3;
  const name = SKILL_NAMES[t]?.idle ?? '';
  const tapAll = (many: string) => `Tap its ${many}. ${ERASES}`;
  switch (t) {
    case S.SCAN:
      return [`Where does the ${n} go?`];
    case S.CORNER:
      return [`Where could the ${n} go?`, `Tap every square in the box that can still take it.`];
    case S.NAKED_SINGLE:
      return ['Find the naked single.', 'Tap the square with just one note.'];
    case S.HIDDEN_SINGLE:
      if (ex === 0) return [`Where does the ${n} go?`, `One square in ${unitSay(f.unit!)} has ${aN(f.digit)} note.`];
      if (ex === 1) return [`Find a hidden single for ${n}.`, `One row, column or box has just one place for it.`];
      return ['Find the hidden single.', 'Tap its square.'];
    case S.STRONG:
      if (x.anyLink) return [`Find a strong link on ${n}.`, 'Tap its two squares.'];
      return ex === 0
        ? [`Which two squares could be ${n}?`, `Look in ${unitSay(x.unit)}.`]
        : [`Find the strong link on ${n}.`, `Look in ${unitSay(x.unit)}. Tap its two squares.`];
    case S.NAKED_SUBSET:
      if (ex === 0)
        return [
          `Find the naked ${groupWord(k)}.`,
          `Look in ${unitSay(f.unit!)} for ${numWord(k)} squares that hold only ${list(f.group)}.`,
        ];
      if (ex < 3)
        return [
          `Find the naked ${groupWord(k)}.`,
          `${cap(numWord(k))} squares in one area share just ${numWord(k)} numbers. ${ERASES}`,
        ];
      return ['Find the naked pair, triple or quad.', tapAll('squares')];
    case S.HIDDEN_SUBSET:
      if (ex === 0)
        return [
          `Find the hidden ${groupWord(k)}.`,
          `In ${unitSay(f.unit!)}, the ${list(f.group.map(String), 'and the')} can only go in ${numWord(k)} squares.`,
        ];
      if (ex < 3)
        return [
          `Find the hidden ${groupWord(k)}.`,
          `${ex === 1 ? `In ${unitSay(f.unit!)}, ${numWord(k)}` : cap(numWord(k))} numbers can only go in ${numWord(k)} squares. ${ERASES}`,
        ];
      return ['Find the hidden pair, triple or quad.', tapAll('squares')];
    case S.POINTING:
      if (ex === 0) return [`Where can this box’s ${n} go?`, `Tap every ${n} note in ${unitSay(f.box!)}.`];
      if (ex === 1)
        return [`Find a box that points with its ${n}s.`, `All its ${n}s are in one row or column. ${ERASES}`];
      return ['Find the pointing pair or triple.', tapAll('squares')];
    case S.BOXLINE:
      if (ex === 0)
        return [`Where can this ${unitKind(f.line!)}’s ${n} go?`, `Tap every ${n} note in ${unitSay(f.line!)}.`];
      if (ex === 1)
        return [`Find a line with its ${n}s in one box.`, `Tap those squares. They have to let you erase a note.`];
      return ['Find the box/line reduction.', tapAll('squares')];
    case S.XWING:
    case S.SWORDFISH:
      if (ex === 0)
        return [
          `Where can the ${n}s go?`,
          `Look in ${linesSay(f.shape!.baseKind, f.shape!.bases!)}. Tap every square with ${aN(f.digit)} note.`,
        ];
      return [
        `Find the ${name}${ex === 1 ? ` on the ${n}s` : ''}.`,
        tapAll(t === S.XWING ? 'four corners' : 'squares'),
      ];
    case S.SKYSCRAPER:
    case S.KITE:
      if (ex === 0) {
        const where =
          t === S.KITE
            ? `${unitSay(f.kite!.rowU!)} and ${unitSay(f.kite!.colU)}`
            : linesSay(f.sky!.baseKind, f.sky!.bases);
        return [`Where can the ${n}s go?`, `Look in ${where}. Tap all four squares.`];
      }
      return [`Find the ${name}${ex === 1 ? ` on the ${n}s` : ''}.`, tapAll('four squares')];
    case S.ER:
      if (ex === 0)
        return [
          'Find the Empty Rectangle.',
          `Tap the ${n}s in the outlined box, then the two ends of the strong link in line with them.`,
        ];
      return [
        `Find the Empty Rectangle${ex === 1 ? ` on the ${n}s` : ''}.`,
        `Tap the box’s ${ex === 1 ? n + 's' : 'squares'} and the strong link’s two ends. ${ERASES}`,
      ];
    case S.COLORING:
      return ex === 0
        ? [`Find the chain of ${n}s.`, 'Its notes are highlighted. Tap every square in it.']
        : [`Find the chain on the ${n}s.`, `Follow the strong links. ${tapAll('squares')}`];
    case S.XYWING:
    case S.XYZWING:
      if (ex === 0) return ['Find the two wings.', `The pivot is outlined. Tap it and its wings. ${ERASES}`];
      return [`Find the ${name}.`, `Tap the pivot and both wings. ${ERASES}`];
    case S.WWING:
      if (ex === 0)
        return ['Find the link between the wings.', 'The wings are outlined. Tap them and the strong link’s two ends.'];
      return [`Find the ${name}.`, `Tap both wings and the strong link’s two ends. ${ERASES}`];
    default:
      return ['Find the pattern.', tapAll('squares')];
  }
}

/**
 * Spot's question, the same at every speed; what to tap is said once. Speed 1 of a skill about one number shows that
 * number's notes, so the line names it. After that it's part of the question.
 */
function spotAsk(q: Question): Words {
  const { x, only } = q;
  const n = String(only);
  const [head] = findAsk({ ...q, mode: 'drill' });
  /** speed 1's line, or a later speed's */
  const line = (one: string, tap: string): Words => [head, only ? one : `${tap} It could be any number.`];
  switch (x.t) {
    case S.HIDDEN_SINGLE:
      return line(`One row, column or box has just one place for the ${n}.`, 'Tap its square.');
    case S.XWING:
      return line(`Tap the four ${n}s that make it.`, 'Tap its four corners.');
    case S.SKYSCRAPER:
    case S.KITE:
      return line(`Tap the four ${n}s that make it.`, 'Tap its four squares.');
    case S.POINTING:
    case S.BOXLINE:
    case S.SWORDFISH:
      return line(`Tap the ${n}s that make it.`, 'Tap its squares.');
    case S.ER:
      return line(
        `Tap the box’s ${n}s and the strong link’s two ends.`,
        'Tap the box’s squares and the strong link’s two ends.',
      );
    case S.COLORING:
      return [head, only ? `Tap every ${n} in it.` : 'Tap every square in it.'];
    case S.XYWING:
    case S.XYZWING:
      return [head, 'Tap the pivot and both wings.'];
    case S.WWING:
      return [head, 'Tap both wings and the strong link’s two ends.'];
    case S.NAKED_SUBSET:
    case S.HIDDEN_SUBSET:
      return [head, 'Tap its squares.'];
    default:
      return findAsk(q);
  }
}
/** How many squares Spot's question says to tap: the last of them is the answer, with no Check. 0 when it doesn't say
 *  (or it's one square). */
export const spotTapCount = (q: Question): number => {
  const { t, move } = q.x;
  const said: Technique[] = [S.XWING, S.SKYSCRAPER, S.KITE, S.XYWING, S.XYZWING, S.WWING];
  return q.mode === 'spot' && move && said.includes(t) ? move.key.length : 0;
};

/** The question itself. */
export function askWords(q: Question): Words {
  const { kind, x } = q;
  const t = x.t;
  switch (kind) {
    case 'explain':
      return [q.opts!.q];
    case 'order':
      return ['Which skill gives you the next move?'];
    case 'notes':
      return ['What could go in the pink square?', 'Tap every number that fits.'];
    case 'notesMulti':
      return ['What could go in each pink square?', 'Tap a square, then every number that fits.'];
    case 'cut':
      return cutAsk(x);
    case 'place': {
      if (t === S.CORNER)
        return [
          `Where does the ${String(x.digit)} go now?`,
          `The green one just landed. Tap a square, then ${String(x.digit)}.`,
        ];
      if (t === S.CENTER) {
        const gone = x.land!.map(([, d]) => d);
        return ['What goes in the pink square now?', `The green ${list(gone)} just landed.`];
      }
      if (q.mode === 'learn' && t !== S.TOGETHER) return ['What goes in the pink square?'];
      if (t === S.TOGETHER) return ['Make the next move.', 'Tap a square, then its number.'];
      return [
        t === S.NAKED_SINGLE ? 'Find the naked single.' : 'Find the hidden single.',
        'Tap its square, then its number.',
      ];
    }
    case 'spot':
      if (t === S.NOTES) return ['Do the pink square’s notes need fixing?'];
      if (t === S.ELIM) return [`Can you erase any ${String(x.digit)}s?`, `The green ${String(x.digit)} is new.`];
      if (t === S.TOGETHER) return ['Do you need more than singles here?'];
      if (t === S.STRONG)
        return [`Do these ${String(x.digit)}s make a strong link?`, `Look at the outlined ${unitKind(x.unit)}.`];
      return q.mode === 'spot' ? spotAsk(q) : findAsk(q);
    default:
      return findAsk(q);
  }
}

// ---------------------------------------------------------------- right, and shown

/** The answer to a yes-or-no question, said the same way right or wrong. */
function yesNoWhy(q: Question): { has: boolean; no: string; yes: string; line: string; show: AskShow } {
  const { x } = q;
  const n = String(x.digit);
  const has = x.kind !== 'none' && !!x.move;
  const K = unitKind(x.unit);
  if (x.t === S.STRONG) {
    const places = units[x.unit]!.filter((i) => !x.b[i] && x.m![i]! & bit(x.digit)).length;
    return {
      has,
      yes: 'Yes, they do.',
      no: 'No, not here.',
      line: has
        ? `This ${K} has exactly two places for ${n}. That’s a strong link.`
        : `This ${K} has ${numWord(places)} places for ${n}. A strong link has exactly two.`,
      show: {},
    };
  }
  if (x.t === S.NOTES) {
    const d = x.wrongNote;
    const yes = 'Yes, they do.';
    const no = 'No, they’re all right.';
    if (!has || d === undefined)
      return { has, yes, no, line: 'They’re every number that isn’t in its row, column or box.', show: {} };
    if (!x.shownNotes!.includes(d))
      return {
        has,
        yes,
        no,
        line: `The ${String(d)} is missing. There isn’t one in its row, column or box.`,
        show: {},
      };
    const from = clashAt(x.b, x.cell, d)!;
    return {
      has,
      yes,
      no,
      line: `The ${String(d)} has to go. There’s one in the same ${sharedKind(from, x.cell)}.`,
      show: { clash: [from, x.cell], badNotes: [`${String(x.cell)}:${String(d)}`] },
    };
  }
  if (x.t === S.ELIM)
    return {
      has,
      yes: 'Yes, you can.',
      no: 'No, not here.',
      line: has
        ? `The crossed-out ones share a row, column or box with the new ${n}.`
        : `No square that sees the new ${n} still has ${aN(x.digit)} note.`,
      show: {},
    };
  return {
    has,
    yes: 'Yes, you do.',
    no: 'No, not yet.',
    line: has
      ? `There are no singles left. The green squares make ${aN(skillName(x.move!.t, 'shape', x.move!.key.length))}.`
      : 'The green square is still a single. Take singles first.',
    show: {},
  };
}
const isYesNo = (q: Question) => q.kind === 'spot' && !spotTaps(q.x.t);

/** The line under "Right." and under a shown answer. */
function answerLine(q: Question): string {
  const { kind, x } = q;
  if (isYesNo(q)) return yesNoWhy(q).line;
  if (kind === 'explain') return '';
  if (kind === 'notes' || kind === 'notesMulti') return 'Every other number is already in its row, column or box.';
  if (x.t === S.CORNER && kind === 'find') return `Other ${String(x.digit)}s see every other square in the box.`;
  if (x.t === S.ELIM)
    return `Each one shares a row, column or box with the new ${String(x.digit)}. Each of those gets just one ${String(x.digit)}.`;
  if (x.move?.put) return placeWhy(x);
  return x.move ? patternWhy(x) : '';
}
export function rightWords(q: Question): Words {
  // a Scanning answer shows its reason on the board: the other numbers and the squares they cross out
  const line = q.x.t === S.SCAN && q.kind !== 'explain' ? '' : answerLine(q);
  return line ? ['Right.', line] : ['Right.'];
}
/** What's said when the answer is shown to you, or a one-try question is missed. */
export function shownWords(q: Question): Words {
  const { kind, x } = q;
  const line = answerLine(q);
  const say = (head: string): Words => (line ? [head, line] : [head]);
  if (isYesNo(q)) {
    const y = yesNoWhy(q);
    return say(y.has ? y.yes : y.no);
  }
  if (kind === 'explain') return ['Here’s why.'];
  if (kind === 'order') {
    const name = skillName(x.move!.t, 'move', x.move!.key.length) ?? '';
    return say(x.move!.t === S.COLORING ? `It’s ${name}.` : `It’s ${aN(name)}.`);
  }
  if (kind === 'cut') return say(x.move!.cut.length > 1 ? 'These notes can go.' : 'This note can go.');
  if (kind === 'notes' || kind === 'notesMulti') return say('These fit.');
  if (kind === 'place')
    return say(x.t === S.CENTER || q.mode === 'learn' ? `It’s ${String(x.move!.put![1])}.` : 'It’s here.');
  return say(x.move!.key.length > 1 && (!x.move!.put || x.t === S.CORNER) ? 'They’re here.' : 'It’s here.');
}

// ---------------------------------------------------------------- the reasons

const isnt = (k: number, one: string, many: string) =>
  k === 1 ? `That square isn’t ${one}.` : `${cap(numWord(k))} of those aren’t ${many}.`;

/** The number, once the question has named it. */
const namedIn = (q: Question): number =>
  (q.only || q.x.t === S.COLORING || (q.mode === 'learn' && q.example <= 1) ? q.x.facts!.digit : 0) ?? 0;

/** What to look for instead, for a tapped square that isn't part of the pattern. */
function findLook(q: Question): [string, string, string] {
  const { x } = q;
  const f = x.facts!;
  const named = namedIn(q);
  const nd = named ? `the ${String(named)}` : 'a number';
  switch (x.t) {
    case S.POINTING:
      return ['in it', 'in it', `Look for a box where ${nd} fits in only one row or one column.`];
    case S.BOXLINE:
      return ['in it', 'in it', `Look for a row or column where ${nd} fits in only one box.`];
    case S.XWING:
      return ['a corner', 'corners', `Look for two rows (or columns) with just two places for ${nd}, all lining up.`];
    case S.SWORDFISH:
      return ['in it', 'in it', `Look for three rows (or columns) with two or three places for ${nd}, all lining up.`];
    case S.SKYSCRAPER:
      return [
        'in it',
        'in it',
        `Look for two rows (or columns) with just two places for ${nd}. One end of each lines up, and the other doesn’t.`,
      ];
    case S.KITE:
      return [
        'in the kite',
        'in the kite',
        `Look for a row and a column with just two places each for ${nd}, joined in one box.`,
      ];
    case S.COLORING:
      return [
        'in the chain',
        'in the chain',
        `Start at a strong link on ${String(f.digit)} and follow the links until they run out.`,
      ];
    case S.ER:
      return [
        'in it',
        'in it',
        `Look for a box where ${nd} fits in one row and one column, with a strong link in line with one of them.`,
      ];
    case S.XYWING:
      return [
        'in this wing',
        'in this wing',
        'The pivot has two notes. Each wing shares one of them, and both wings share one new number.',
      ];
    case S.XYZWING:
      return [
        'in this wing',
        'in this wing',
        'The pivot has three notes. Each wing has two, both from the pivot’s three.',
      ];
    case S.WWING:
      return [
        'in it',
        'in it',
        'Look for two squares with the same two notes, and a strong link with one end in line with each.',
      ];
    default:
      return ['in it', 'in it', ''];
  }
}

const idleWhy = (name: string) =>
  why('That one erases nothing.', `It’s ${aN(name)}, but nothing goes. Find one that lets you erase a note.`);
const idleOf = new WeakMap<readonly number[], number[][]>();
function idles(x: Position): number[][] {
  let k = idleOf.get(x.b);
  if (!k) idleOf.set(x.b, (k = idleShapes(x)));
  return k;
}

/** A pick on a naked or hidden group: judged on the squares picked, never against the answer. */
function groupWhy(x: Position, sel: ReadonlySet<number>): AskReason {
  const picked = [...sel];
  const k = picked.length;
  const { b, m } = x;
  if (k < 2) return why('A group needs more than one.', 'Tap two, three or four squares.');
  if (k > 4) return why('Four squares at most.', 'A group is two, three or four squares.');
  const filled = picked.filter((i) => b[i]);
  if (filled.length)
    return why('That square is already filled.', 'A group is made of empty squares.', { wrong: filled });
  const us = commonUnits(picked);
  if (!us.length) return why('They’re not in one area.', 'A group’s squares are all in one row, column or box.');
  if (x.t === S.NAKED_SUBSET) {
    const D = values(picked.reduce((a, i) => a | m![i]!, 0));
    return D.length > k
      ? why(
          `Those hold ${numWord(D.length)} numbers.`,
          `They have ${list(D)}. ${cap(numWord(k))} squares need just ${numWord(k)}.`,
        )
      : why('Not a naked group.', 'Count the numbers those squares hold between them.');
  }
  const only = us
    .map((u) => ({
      u,
      H: digits.filter(
        (d) => picked.some((i) => m![i]! & bit(d)) && units[u]!.every((i) => picked.includes(i) || !(m![i]! & bit(d))),
      ),
    }))
    .sort((a, c) => c.H.length - a.H.length)[0]!;
  if (only.H.length >= k) return why('Not a hidden group.', 'Count where each number can go again.');
  const K = unitKind(only.u);
  const need = `It needs ${numWord(k)} numbers that fit only there.`;
  return only.H.length
    ? why(
        'Not enough numbers.',
        `In the outlined ${K}, only the ${list(only.H)} ${only.H.length === 1 ? 'has' : 'have'} no other place. ${need}`,
        { outline: [only.u] },
      )
    : why('They all fit elsewhere too.', `Every number there has another place in the outlined ${K}. ${need}`, {
        outline: [only.u],
      });
}

/** A pick on "Find a strong link on 7", which takes any area. */
function strongWhy(x: Position, sel: ReadonlySet<number>): AskReason {
  const n = x.digit;
  const picked = [...sel].sort((a, b) => a - b);
  const none = picked.filter((i) => x.b[i] || !(x.m![i]! & bit(n)));
  if (none.length)
    return why(
      none.length === 1 ? `That square can’t be ${String(n)}.` : `Those can’t be ${String(n)}.`,
      `Both ends of the link need ${aN(n)} note.`,
      { wrong: none },
    );
  if (picked.length < 2) return why('A strong link has two ends.', 'Tap both squares.');
  if (picked.length > 2) return why('Just two squares.', 'A strong link is one pair.');
  const us = commonUnits(picked);
  if (!us.length) return why('They’re not in one area.', 'Both ends have to share a row, column or box.');
  const u = us[0]!;
  const k = units[u]!.filter((i) => !x.b[i] && x.m![i]! & bit(n)).length;
  return why(`This ${unitKind(u)} has ${numWord(k)} places for ${String(n)}.`, 'A strong link has exactly two.', {
    outline: [u],
  });
}

/** Four corners on one number, where a line has another place for it: that square is the one to look at. */
function cornersWhy(q: Question, wrong: number[]): AskReason | null {
  const { x, sel } = q;
  const at = [...sel];
  if (x.t !== S.XWING || at.length !== 4 || new Set(at.map(row)).size !== 2 || new Set(at.map(col)).size !== 2)
    return null;
  const both = values(at.reduce((m, i) => m & (x.b[i] ? 0 : x.m![i]!), 0x1ff));
  const third = both.length === 1 ? thirdPlace(x, at, both[0]!) : null;
  return third && why('That isn’t an X-Wing.', third.line, { wrong, miss: [third.cell] });
}

/** What's wrong with the squares you picked in Spot, where it can be said without the answer. */
function spotWhy(q: Question): string {
  const { x, sel } = q;
  const at = [...sel];
  if (!SPOT_ONE_DIGIT.has(x.t) || x.t === S.HIDDEN_SINGLE || at.length < 2) return '';
  const both = values(at.reduce((m, i) => m & (x.b[i] ? 0 : x.m![i]!), 0x1ff));
  if (!both.length && x.t !== S.COLORING) return `These ${numWord(at.length)} squares don’t share a number.`;
  if (x.t !== S.XWING || at.length !== 4) return '';
  const lines = [row, col].map((f) => [...new Set(at.map(f))]);
  if (lines.some((l) => l.length !== 2)) return 'The four corners must share two rows and two columns.';
  const places = (k: number, d: number) => units[k]!.filter((i) => !x.b[i] && x.m![i]! & bit(d)).length;
  const d = both.find((n) => n === x.facts!.digit) ?? both[0]!;
  // neither its rows nor its columns hold just those two
  return lines.every((l, c) => l.some((k) => places(k + c * 9, d) > 2))
    ? `One of these lines has another ${String(d)}.`
    : '';
}

function findWhy(q: Question, withIdle: boolean): AskReason {
  const { x, sel } = q;
  const { t } = x;
  const n = x.facts!.digit!;
  if (x.anyLink) return strongWhy(x, sel);
  const key = x.move!.key;
  const want = x.move!.put && (t === S.SCAN || t === S.NAKED_SINGLE || t === S.HIDDEN_SINGLE) ? [x.move!.put[0]] : key;
  const extra = [...sel].filter((i) => !want.includes(i)).sort((a, c) => a - c);
  const idle = withIdle && extra.length ? idles(x).find((k) => sameSet(sel, k)) : undefined;
  if (idle) {
    const name = skillName(t, 'shape', idle.length) ?? '';
    return idleWhy(name);
  }
  if (SUBSET_SKILLS.has(t)) return groupWhy(x, sel);
  const i = extra[0];
  if (i === undefined) {
    // nothing picked is wrong, but it isn't all of it: this says neither
    if (t === S.CORNER) return why('Check the box again.', `Which squares can still take ${aN(n)}?`);
    return why('Not quite yet.', 'Check each square you picked, and look for any you left out.');
  }
  if (t === S.SCAN || t === S.CORNER) {
    const c = units[x.unit]!.includes(i) ? clashWhy(x, i, n, { wrong: extra }) : null;
    const K = unitKind(x.unit);
    return (
      c ?? why(`Stay in this ${K}.`, `That square is outside the outlined ${K}.`, { wrong: extra, outline: [x.unit] })
    );
  }
  if (t === S.STRONG)
    return units[x.unit]!.includes(i)
      ? why(`That square can’t be ${String(n)}.`, `It has no ${String(n)} note.`, { wrong: extra })
      : why(`Stay in this ${unitKind(x.unit)}.`, `That square is outside the outlined ${unitKind(x.unit)}.`, {
          wrong: extra,
          outline: [x.unit],
        });
  if (t === S.NAKED_SINGLE || t === S.HIDDEN_SINGLE) return singleWhy(q, i);
  const near = withIdle ? idles(x).find((k) => k.includes(i) && k.every((j) => sel.has(j))) : undefined;
  if (near)
    return why(
      'That one erases nothing.',
      `Part of your pick is ${aN(skillName(t, 'shape', near.length))}, but nothing goes.`,
      {
        wrong: extra,
      },
    );
  const [one, many, look] = findLook(q);
  // one square to blame: it's named, and why it doesn't fit is said of that square
  const others = [...sel].filter((k) => k !== i);
  const said = extra.length === 1 ? blame(x, i, others, namedIn(q)) : undefined;
  if (said) return why(isnt(1, one, many), said, { wrong: extra });
  const corners = cornersWhy(q, extra);
  if (corners) return corners;
  if (q.mode === 'spot') {
    const said = spotWhy(q);
    if (said) return why(`That isn’t ${skillName(t, 'article') ?? 'it'}.`, said, { wrong: extra });
  }
  return why(isnt(extra.length, one, many), look, { wrong: extra });
}

/** A square that isn't the single asked for. */
function singleWhy(q: Question, i: number): AskReason {
  const { x } = q;
  const ns = values(x.m![i]!);
  const named = q.kind === 'find' && q.mode === 'learn' && q.example <= 1 ? x.facts!.digit : 0;
  if (x.t === S.NAKED_SINGLE)
    return why(
      `That square has ${numWord(ns.length)} notes.`,
      `It could still be ${list(ns, 'or')}. Look for a square with just one.`,
      { wrong: [i] },
    );
  // speed 1 of Spot shows one number's notes, so the reason is about that one
  if (x.t === S.HIDDEN_SINGLE && q.only)
    return why('Not a hidden single.', `Its row, column and box each have another place for the ${String(q.only)}.`, {
      wrong: [i],
    });
  if (x.t === S.HIDDEN_SINGLE)
    return why(
      'Not a hidden single.',
      `Its ${list(ns, 'or')} could still go elsewhere too. Look for a row, column or box with one place for ${named ? `the ${String(named)}` : 'a number'}.`,
      { wrong: [i] },
    );
  return why('Not that square.', 'It isn’t part of this move.', { wrong: [i] });
}

function placeWrong(q: Question): AskReason {
  const { x, cell, digit } = q;
  const [at, n] = x.move!.put!;
  if (x.t === S.CORNER) {
    if (digit !== n) return why(`This one is about the ${String(n)}.`, `Tap its square, then ${String(n)}.`);
    const c = clashWhy(x, cell, n, { wrong: [cell] });
    // the new number is what rules a corner note out, even when an older one is nearer
    const land = x.land![0]![0];
    if (x.cutAt?.includes(cell))
      return { words: clashSay(n, sharedKind(land, cell)), show: { wrong: [cell], clash: [land, cell] } };
    return c ?? why('Not that square.', 'It has no corner note.', { wrong: [cell] });
  }
  if (cell !== at) return singleWhy(q, cell);
  // Center notes: the number that just landed isn't on the board's own list yet
  const landed = x.t === S.CENTER ? x.land?.find(([, d]) => d === digit)?.[0] : undefined;
  if (landed !== undefined) return { words: clashSay(digit, sharedKind(landed, at)), show: { clash: [landed, at] } };
  const c = clashWhy(x, at, digit);
  return (
    c ?? why(`It could be ${String(digit)}, but nothing says so.`, `Look for the number that has no other choice.`)
  );
}

const fits = (k: number) => (k === 1 ? 'One more number fits.' : 'More numbers fit.');
function notesWhy(x: Position, i: number, got: ReadonlySet<number>, want: readonly number[]): AskReason | null {
  const extra = [...got].filter((d) => !want.includes(d)).sort((a, b) => a - b);
  const left = want.filter((d) => !got.has(d)).length;
  const d = extra[0];
  if (d !== undefined) {
    const r = clashWhy(x, i, d, { badNotes: extra.map((n) => `${String(i)}:${String(n)}`) })!;
    const others = extra.slice(1);
    if (!others.length) return r;
    const [head, line] = r.words;
    return { ...r, words: [head, `${line ?? ''} The ${list(others)} can’t go there either.`] };
  }
  return left ? why(fits(left), 'Check its row, column and box again.') : null;
}

/** Why a note has to stay. */
function keepWhy(x: Position, i: number, d: number): Words {
  const mv = x.move!;
  const f = x.facts!;
  const D = String(d);
  const inIt = mv.key.includes(i);
  const need = mv.cut.some(([, n]) => n === d);
  const head = inIt ? `Keep the ${D} here.` : `The ${D} can stay.`;
  const about = `This one is only about the ${String(f.digit)}s.`;
  const sees = (a: readonly (number | undefined)[]) => a.every((j) => j !== undefined && peers[i]!.includes(j));
  if (x.t === S.ELIM || mv.t === S.ELIM)
    return [
      head,
      d === x.digit
        ? `This square isn’t in line with the new ${String(x.digit)}, or in its box.`
        : `Only the ${String(x.digit)}s go. Other numbers stay.`,
    ];
  switch (mv.t) {
    case S.NAKED_SUBSET: {
      const g = groupWord(mv.key.length);
      if (inIt) return [head, `This square is one of the ${g}, so it needs its own numbers.`];
      if (!f.group.includes(d)) return [head, `The ${g} only uses up ${list(f.group)}.`];
      return [head, `This square isn’t in the same ${groupAreas(mv, f)} as the ${g}.`];
    }
    case S.HIDDEN_SUBSET:
      return [
        head,
        inIt
          ? `The ${groupWord(mv.key.length)} needs its ${list(f.group)}.`
          : 'Only notes inside the green squares can go.',
      ];
    case S.POINTING:
      if (!need) return [head, about];
      if (inIt) return [head, `One of the green squares has to be ${String(f.digit)}.`];
      return [head, `This square isn’t in the same ${unitKind(f.line!)} as the green ones.`];
    case S.BOXLINE:
      if (!need) return [head, about];
      if (inIt) return [head, `One of the green squares has to be ${String(f.digit)}.`];
      return [head, 'This square isn’t in the same box as the green ones.'];
    case S.XWING:
    case S.SWORDFISH:
      if (!need) return [head, about];
      if (inIt) return [head, `The ${String(f.digit)} might still go in this green square.`];
      return [head, `This square isn’t in one of the green squares’ ${f.shape!.crossKind}s.`];
    case S.COLORING: {
      const c = f.colour!;
      if (!need) return [head, about];
      if (inIt)
        return [
          head,
          c.rule === 'wrap'
            ? `This square is ${setName(c.side.get(i))}, and ${setName(c.side.get(i))} is the color that’s ${String(f.digit)}.`
            : 'This square is part of the chain itself.',
        ];
      return [head, 'This square doesn’t see both colors.'];
    }
    case S.SKYSCRAPER:
      if (!need) return [head, about];
      return [
        head,
        inIt ? 'This square is part of the Skyscraper itself.' : 'This square doesn’t see both green roof squares.',
      ];
    case S.KITE:
      if (!need) return [head, about];
      return [head, inIt ? 'This square is part of the kite itself.' : 'This square doesn’t see both green free ends.'];
    case S.XYWING:
      if (!need) return [head, `The wings share ${String(f.digit)}, so that’s all they rule out.`];
      return [head, inIt ? 'This square is part of the wing itself.' : 'This square doesn’t see both green wings.'];
    case S.WWING:
      if (!need) return [head, about];
      return [head, inIt ? 'This square is part of the W-Wing itself.' : 'This square doesn’t see both green wings.'];
    case S.XYZWING:
      if (!need) return [head, about];
      if (inIt) return [head, 'This square is part of the wing itself.'];
      return [
        head,
        sees([f.pivot])
          ? 'This square doesn’t see both green wings.'
          : `This square doesn’t see the outlined pivot, and the ${D} might be there.`,
      ];
    case S.ER: {
      if (!need) return [head, about];
      if (inIt) return [head, 'This square is part of the pattern itself.'];
      return [
        head,
        sees([f.er!.ends[1]])
          ? 'This square isn’t in line with the green squares.'
          : 'This square doesn’t see the far end of the link.',
      ];
    }
    default:
      return [head, 'This pattern doesn’t rule it out.'];
  }
}

function cutMore(x: Position, left: number): AskReason {
  const mv = x.move!;
  const head = left === 1 ? 'One more note has to go.' : 'More notes have to go.';
  const f = x.facts!;
  let line = 'Check every square the pattern reaches, not just the nearest ones.';
  if (x.t === S.ELIM) line = `Check the whole row, column and box of the new ${String(x.digit)}.`;
  else if (mv.t === S.NAKED_SUBSET)
    line = `Check the whole ${groupAreas(mv, f).replace(' or ', ' and ')}, not just the nearest squares.`;
  else if (mv.t === S.HIDDEN_SUBSET) line = `Check ${both(mv.key.length)} green squares.`;
  else if (mv.t === S.POINTING) line = `Check the whole ${unitKind(f.line!)}, not just the nearest squares.`;
  else if (mv.t === S.BOXLINE) line = 'Check the whole box, not just the nearest squares.';
  return why(head, line);
}
function cutWhy(q: Question): AskReason {
  const { x } = q;
  const want = x.move!.cut.map((c) => c.join(':'));
  const extra = [...q.cuts].filter((id) => !want.includes(id));
  const left = want.filter((id) => !q.cuts.has(id)).length;
  if (!extra.length) return cutMore(x, left);
  // the last one tapped is the square on screen; its reason is the one to say
  const id = extra.find((c) => c.startsWith(`${String(q.cell)}:`)) ?? extra[0]!;
  const [i, d] = id.split(':').map(Number) as [number, number];
  const [head, line] = keepWhy(x, i, d);
  const more =
    extra.length > 2
      ? ' The other flipped notes stay too.'
      : extra.length > 1
        ? ' The other flipped note stays too.'
        : '';
  return why(head, (line ?? '') + more, { badNotes: extra });
}

function orderWhy(x: Position, pick: Technique): AskReason {
  const single = pick === S.NAKED_SINGLE || pick === S.HIDDEN_SINGLE;
  const name = (skillName(pick, 'article') ?? '').replace(/^an? /, '');
  const head = single ? `No ${name}s here.` : `No ${name} erases anything.`;
  const live = x.move!.t;
  const lp = levelOf(pick);
  const la = levelOf(live);
  const answer = levelName(live);
  if (lp === la) return why(head, `Another ${answer} skill works.`);
  if (lp > la) return why(head, `Start with the easiest skill. ${cap(aN(answer))} one works here.`);
  // from the last of Basics, the next skill up is an Intermediate one
  if (pick === S.HIDDEN_SINGLE && la === 1) return why(head, 'Try the next skill up.');
  return why(head, `Nothing in ${levelName(pick)} works. Try a harder skill.`);
}

/** Why this answer isn't right: said in place of the question until the answer changes. */
export function wrongWhy(q: Question, withIdle = true): AskReason {
  const { kind, x } = q;
  if (isYesNo(q)) return { words: shownWords(q), show: yesNoWhy(q).show };
  switch (kind) {
    case 'explain': {
      const o = q.opts!.all[q.choice!];
      const { outline, miss } = o?.marks ?? {};
      return {
        words: o?.say ?? askWords(q),
        show: { ...(outline ? { outline } : {}), ...(miss ? { miss } : {}) },
      };
    }
    case 'order':
      return orderWhy(x, q.pick!);
    case 'cut':
      return cutWhy(q);
    case 'place':
      return placeWrong(q);
    case 'notes':
      return notesWhy(x, x.cell, q.notes, x.notes!) ?? why('Not quite yet.');
    case 'notesMulti': {
      const m = candidates(x.b);
      // the square on screen first, then the others in board order
      const cells = [...(q.cells ?? [])].sort((a, b) => +(b === q.cell) - +(a === q.cell));
      for (const i of cells) {
        const r = notesWhy(x, i, q.notesBy?.[i] ?? new Set(), values(m[i] ?? 0));
        if (r) return { ...r, show: { ...r.show, miss: [i] } };
      }
      return why('Not quite yet.');
    }
    default:
      return findWhy(q, withIdle);
  }
}

/** What a yes-or-no answer points at, right or wrong. */
export const answerShow = (q: Question): AskShow => (isYesNo(q) ? yesNoWhy(q).show : {});

/** The hint so far: the question stays, and the live app's hint takes the line under it. */
export function hintWords(q: Question): Words {
  // the question calls it the pink square
  const text = hintText(q)
    .replace(/\bthe (?:marked|outlined) square\b/, 'the pink square')
    // Practice says it under the question, so in fewer words than Play and Use it: on the smallest phones these two
    // took room from the board
    .replace(
      /^Check the other empty squares in (.+?) one by one\. What stops each of them from being (an? \d)\?/,
      'What stops $2 in each other empty square of $1?',
    )
    .replace(/^Start with singles: .*/, 'Start with singles, then pointing and pairs, then the bigger patterns.');
  return [askWords(q)[0], plainUnits(text)];
}

// ---------------------------------------------------------------- everything it might say

/** Every kind of wrong answer to this question, as answers. */
export function* wrongAnswers(q: Question, withIdle = true): Generator<Question> {
  const { kind, x } = q;
  const blank = x.b.flatMap((v, i) => (v ? [] : [i]));
  if (isYesNo(q)) return;
  if (kind === 'explain') {
    for (const [choice, o] of (q.opts?.all ?? []).entries()) if (!o.right) yield { ...q, choice };
  } else if (kind === 'order') {
    for (const g of GROUPS)
      for (const pick of g[2]) if (skillName(pick, 'article') && pick !== x.move!.t) yield { ...q, pick };
  } else if (kind === 'cut') {
    const want = x.move!.cut.map((c) => c.join(':'));
    if (want.length > 1) yield { ...q, cuts: new Set(want.slice(1)) };
    if (want.length > 2) yield { ...q, cuts: new Set(want.slice(2)) };
    const extra = blank
      .flatMap((i) => values(x.m![i]!).map((d) => `${String(i)}:${String(d)}`))
      .filter((id) => !want.includes(id));
    for (const [k, id] of extra.entries()) {
      const cell = +id.split(':')[0]!;
      yield { ...q, cell, cuts: new Set([id]) };
      yield { ...q, cell, cuts: new Set([id, extra[(k + 1) % extra.length]!, extra[(k + 2) % extra.length]!]) };
    }
  } else if (kind === 'notes') {
    const want = x.notes!;
    const extra = digits.filter((d) => !want.includes(d));
    if (want.length > 1) yield { ...q, notes: new Set(want.slice(1)) };
    if (want.length > 2) yield { ...q, notes: new Set(want.slice(2)) };
    for (const d of extra) yield { ...q, notes: new Set([d]) };
    yield { ...q, notes: new Set(digits) };
  } else if (kind === 'notesMulti') {
    for (const i of q.cells ?? [])
      for (const d of digits)
        yield {
          ...q,
          cell: i,
          notesBy: Object.fromEntries((q.cells ?? []).map((c) => [c, new Set(c === i ? [d] : [])])),
        };
  } else if (kind === 'place') {
    const [at, n] = x.move!.put!;
    for (const digit of digits) if (digit !== n) yield { ...q, cell: at, digit };
    if (x.t !== S.CENTER && !(q.mode === 'learn' && x.t !== S.TOGETHER && x.t !== S.CORNER))
      for (const cell of x.t === S.CORNER ? (x.cutAt ?? []) : blank) if (cell !== at) yield { ...q, cell, digit: n };
  } else {
    const key = x.move!.key;
    const open = x.t === S.SCAN || x.t === S.CORNER ? units[x.unit]!.filter((i) => !x.b[i]) : blank;
    const pick = (cells: readonly number[]): Question => ({ ...q, sel: new Set(cells) });
    if (key.length > 1 && !x.move!.put) {
      yield pick(key.slice(1));
      if (withIdle) for (const k of idles(x)) yield pick(k);
      // pairs and threes along the board: in one area and not, too many numbers and not
      if (x.anyLink || SUBSET_SKILLS.has(x.t))
        for (const [a, i] of open.entries()) {
          const j = open[(a + 1) % open.length]!;
          const k = open[(a + 3) % open.length]!;
          yield pick([i, j]);
          if (SUBSET_SKILLS.has(x.t)) yield pick([i, j, k]);
        }
    }
    for (const i of open) if (x.move!.put ? i !== x.move!.put[0] : !key.includes(i)) yield pick([i]);
    const out = open.filter((i) => !key.includes(i));
    if (!x.move!.put && out.length > 2) yield pick(out.slice(0, 3));
    const k = spotTapCount(q);
    if (k) {
      yield pick(out.slice(0, k));
      for (const i of out) yield pick([...key.slice(1), i]);
      // four corners of a box shape, where one of the lines has more places
      if (k === 4)
        for (const [a, b] of [
          [0, 1],
          [2, 3],
        ] as const)
          for (const d of digits) {
            const has = out.filter((i) => x.m![i]! & bit(d));
            const [r, r2] = [...new Set(has.map(row))].slice(a, b + 1);
            const cols = digits
              .map((c) => c - 1)
              .filter((c) => [r, r2].every((v) => v !== undefined && has.includes(v * 9 + c)));
            if (cols.length > 1) yield pick([r!, r2!].flatMap((v) => cols.slice(0, 2).map((c) => v * 9 + c)));
          }
    }
  }
}

/** The longest things this question might say, so one size of words can hold them all. */
export function longestWords(q: Question, hints: readonly Words[] = []): Words[] {
  const all = new Map<string, Words>();
  const add = (w: Words) => {
    const k = w.join('|').replace(/\d/g, '0');
    if (!all.has(k)) all.set(k, w);
  };
  for (const w of [askWords(q), rightWords(q), shownWords(q), ...hints]) add(w);
  const fixed = [...all.values()];
  // looking for the patterns that erase nothing takes a phone too long; what's said about one is always this
  if (q.kind === 'find' && !q.x.move?.put && !q.x.anyLink)
    add(idleWhy(skillName(q.x.t, 'shape', Math.max(3, q.x.move?.key.length ?? 3)) ?? '').words);
  if (q.kind === 'find' || q.kind === 'spot')
    for (const line of blameSays(q.x.t)) add([isnt(1, findLook(q)[0], ''), line]);
  for (const a of wrongAnswers(q, false)) add(wrongWhy(a, false).words);
  const by = (f: (w: Words) => number, n: number) => [...all.values()].sort((a, b) => f(b) - f(a)).slice(0, n);
  return [
    ...new Set([
      ...fixed,
      ...by((w) => w[0].length, 4),
      ...by((w) => (w[1] ?? '').length, 4),
      ...by((w) => w[0].length * 2.5 + (w[1] ?? '').length, 6),
    ]),
  ];
}

/** Explain shows three of its four sentences: the right one and the two wrong ones with the clearest reasons, which are
 *  the ones the board can point at. One already picked (an older save) always stays. */
export function explainShown(q: Question): number[] {
  const all = q.opts?.all ?? [];
  const picked = new Set([...(q.missed ?? []), ...(q.choice === null ? [] : [q.choice])]);
  const shows = (k: number) => (all[k]?.marks?.miss?.length ? 2 : all[k]?.marks?.outline?.length ? 1 : 0);
  const wrong = all.flatMap((o, k) => (o.right ? [] : [k]));
  const kept = wrong.filter((k) => picked.has(k));
  const rest = wrong.filter((k) => !picked.has(k)).sort((a, b) => shows(b) - shows(a) || a - b);
  const show = new Set([...kept, ...rest].slice(0, Math.max(2, kept.length)));
  return all.flatMap((o, k) => (o.right || show.has(k) ? [k] : []));
}
