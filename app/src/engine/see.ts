// "What do you see?": a board with no skill named, and a note to cross out. Every move the board has, the one a strike
// makes, its words, and what a hint says. The boards are their own download (see-boards.ts, made by
// scripts/see-boards.mjs); the round is screens/see.
/* eslint-disable @typescript-eslint/no-non-null-assertion -- Indices into 81-square arrays and lists found non-empty. */
import { rightWords } from './ask';
import { S, logicOrder, type Technique } from './curriculum';
import { facts, setName } from './facts';
import { techLabel } from './lessons';
import type { Question, Words } from './question';
import { PUZZLE_SKILLS } from './skill-play';
import { apply, bit, candidates, movesFor, peers, solutions, units, values } from './solver';
import type { Move } from './types';
import { aN, unitKind } from './words';

export interface SeeBoard {
  b: number[];
  m: number[];
  given: boolean[];
}
/** The skills that cross out notes: the round is about them, and opens with two of them mastered. */
export const SEE_SKILLS: readonly Technique[] = PUZZLE_SKILLS;
export const SEE_LEAST = 2;

/** A board from its file: every number on it is the puzzle's, and every note that fits is in. */
export const seeBoard = (text: string): SeeBoard => {
  const b = Array.from(text, Number);
  return { b, m: candidates(b), given: b.map(Boolean) };
};

/** Every number that goes in by itself now, in order, and the board after them. */
export function fillIn({ b, m, given }: SeeBoard): { board: SeeBoard; order: number[] } {
  const next = { b: [...b], m: [...m], given };
  const order: number[] = [];
  for (;;) {
    const mv = movesFor(next.b, next.m, S.NAKED_SINGLE)[0] ?? movesFor(next.b, next.m, S.HIDDEN_SINGLE)[0];
    if (!mv?.put) return { board: next, order };
    apply(next.b, next.m, mv);
    order.push(mv.put[0]);
  }
}
export function afterMove({ b, m, given }: SeeBoard, mv: Move): SeeBoard {
  const next = { b: [...b], m: [...m], given };
  apply(next.b, next.m, mv);
  return next;
}

// ---------------------------------------------------------------- the moves

/** How soon people see a move: two squares alike side by side first, then the solver's own order. */
function ease(mv: Move): number {
  if (mv.t === S.NAKED_SUBSET && mv.key.length === 2) return beside(mv.key[0]!, mv.key[1]!) ? 0 : 3.5;
  return logicOrder.indexOf(mv.t) + mv.key.length / 100;
}
/** In one box. */
const beside = (a: number, b: number) => units.slice(18).some((u) => u.includes(a) && u.includes(b));
/** Two squares of one color see each other: the other color is the number. The color that is it, by its squares. */
function trueColor({ b, m }: SeeBoard, mv: Move): { n: number; cells: number[]; name: string } | null {
  const f = mv.t === S.COLORING ? facts(mv, b, m) : null;
  const clash = f?.colour?.clash;
  if (!f?.digit || !clash) return null;
  const side = 1 - clash.side;
  return { n: f.digit, cells: f.colour!.sides[side]!, name: setName(side) };
}
/** Then everything that proves goes, not only what the lessons ask for: nothing those squares see can be the number, and
 *  they can't be another. */
function wholeColoring(at: SeeBoard, mv: Move): Move {
  const real = trueColor(at, mv);
  if (!real) return mv;
  const { n, cells } = real;
  const more = at.m.flatMap((x, i) =>
    at.b[i]
      ? []
      : values(x)
          .filter((d) => (d === n ? cells.some((j) => peers[i]!.includes(j)) : cells.includes(i)))
          .filter((d) => !mv.cut.some(([j, e]) => j === i && e === d))
          .map((d): [number, number] => [i, d]),
  );
  return { ...mv, cut: [...mv.cut, ...more] };
}
/** Every move on the board that crosses out notes, the easiest to see first. */
export const movesOn = (at: SeeBoard): Move[] =>
  SEE_SKILLS.flatMap((t) => movesFor(at.b, at.m, t))
    .map((mv) => wholeColoring(at, mv))
    .map((mv) => ({ mv, at: ease(mv) }))
    .sort((x, y) => x.at - y.at)
    .map(({ mv }) => mv);

/** A true strike no named move makes, but one look ahead does: with that number in, the squares beside it break at once. */
export interface Ahead extends Move {
  ahead: { why: string; ring: number[]; unit: number };
}
export const isAhead = (mv: Move): mv is Ahead => 'ahead' in mv;

export function lookAhead({ b, m }: SeeBoard, i: number, n: number): Ahead | undefined {
  if (b[i] || !(m[i]! & bit(n))) return;
  const near = m.map((x, j) => (b[j] ? 0 : j === i ? bit(n) : peers[i]!.includes(j) ? x & ~bit(n) : x));
  // the squares it leaves one number, and that number
  const one = near.flatMap((x, j) =>
    j !== i && !b[j] && x !== m[j] && values(x).length === 1 ? [[j, values(x)[0]!] as const] : [],
  );
  const found = (key: number[], why: string, ring: number[] = [], unit = -1): Ahead => ({
    t: S.TOGETHER, // no pattern's: `ahead` says what it is
    key,
    put: null,
    cut: [[i, n]],
    reason: '',
    ahead: { why: `With ${aN(n)} there, ${why}`, ring, unit },
  });
  for (const [j, d] of one)
    for (const [k, e] of one)
      if (j < k && d === e && peers[j]!.includes(k)) return found([j, k], `both green squares would be ${String(d)}.`);
  const sees = (j: number, d: number) => one.filter(([k, e]) => e === d && peers[j]!.includes(k)).map(([k]) => k);
  for (const [j, x] of near.entries()) {
    if (b[j] || j === i || one.some(([k]) => k === j)) continue;
    if (values(x).every((d) => sees(j, d).length))
      return found([...new Set(values(x).map((d) => sees(j, d)[0]!))], 'the outlined square has no number left.', [j]);
  }
  for (const [u, cells] of units.entries())
    for (let d = 1; d < 10; d++) {
      if (cells.some((j) => b[j] === d)) continue;
      const at = cells.filter((j) => near[j]! & bit(d));
      if (!at.every((j) => sees(j, d).length)) continue;
      return found(
        [...new Set(at.map((j) => sees(j, d)[0]!))],
        `the ${String(d)} has no place in the outlined ${unitKind(u)}.`,
        [],
        u,
      );
    }
  // without this number here, a number has one place left in two areas, and those two squares see each other
  for (const d of values(m[i]!)) {
    if (d === n) continue;
    const next = units
      .filter((u) => u.includes(i))
      .map((u) => u.filter((j) => j !== i && !b[j] && m[j]! & bit(d)))
      .flatMap((left) => (left.length === 1 ? left : []));
    for (const j of next)
      for (const k of next)
        if (j < k && peers[j]!.includes(k)) return found([j, k], `both green squares would be ${String(d)}.`);
  }
  return;
}

/** The skills someone has mastered, of those that cross out notes. */
export type Mix = ReadonlySet<Technique>;

/**
 * The move that takes this note out: the easiest from a skill they've mastered, or else the easiest there is, or one
 * look ahead, or none.
 */
export function byStrike(at: SeeBoard, all: readonly Move[], mix: Mix, i: number, n: number): Move | undefined {
  const takes = all.filter((mv) => mv.cut.some(([j, d]) => j === i && d === n));
  return takes.find((mv) => mix.has(mv.t)) ?? takes[0] ?? lookAhead(at, i, n);
}
/** What Hint is about: only ever a skill they've mastered. */
export const hintMove = (all: readonly Move[], mix: Mix): Move | undefined => all.find((mv) => mix.has(mv.t));

/**
 * A long puzzle after a move: every number that goes in now, and the board they leave. It always has a move from a skill
 * they've mastered, or is finished. A true strike can spoil the only pattern of theirs (rare: seeRules.ts keeps out the
 * puzzles where it isn't); then the board does its own easiest moves until one of theirs comes up.
 */
export function carryOn(at: SeeBoard, mv: Move, mix: Mix): { board: SeeBoard; order: number[] } {
  let { board, order } = fillIn(afterMove(at, mv));
  while (board.b.includes(0)) {
    const all = movesOn(board);
    if (hintMove(all, mix)) break;
    const next = fillIn(afterMove(board, all[0] ?? answerOne(board)));
    if (!all[0]) next.order.unshift(answerOne(board).put[0]);
    board = next.board;
    order = [...order, ...next.order];
  }
  return { board, order };
}
/** No skill has a move left: a number of the answer's goes in, where there are fewest notes. */
function answerOne({ b, m }: SeeBoard): Move & { put: [number, number] } {
  const open = b.flatMap((v, i) => (v ? [] : [i])).sort((x, y) => values(m[x]!).length - values(m[y]!).length);
  const i = open[0]!;
  return { t: S.TOGETHER, key: [i], put: [i, solutions(b, 1)[0]![i]!], cut: [] };
}

const cutsOf = (mv: Move) =>
  mv.cut
    .map((c) => c.join(':'))
    .sort()
    .join();
/** Up to three other things to see here: other skills, and other notes going. */
export function elseOn(all: readonly Move[], found: Move): Move[] {
  const out = [found];
  for (const mv of all)
    if (out.length < 4 && !out.some((o) => (!isAhead(o) && o.t === mv.t) || cutsOf(o) === cutsOf(mv))) out.push(mv);
  return out.slice(1);
}

// ---------------------------------------------------------------- the words

/** A move as one of the app's questions, answered: its drawing and its reason are the ones Spot has. */
export const seenQuestion = ({ b, m }: SeeBoard, mv: Move): Question => ({
  kind: 'spot',
  mode: 'spot',
  state: 'right',
  example: 3,
  sel: new Set(mv.key),
  cuts: new Set(),
  notes: new Set(),
  hint: 0,
  tries: 0,
  digit: 0,
  cell: -1,
  choice: null,
  yes: null,
  pick: null,
  fb: null,
  x: {
    t: mv.t,
    b,
    m,
    move: mv,
    facts: facts(mv, b, m),
    unit: -1,
    digit: 0,
    cell: -1,
    kind: 'drill',
    p: { b: '' },
    id: '',
  },
});

/** "naked pair", "X-Wing". */
export const moveName = (mv: Move): string => (isAhead(mv) ? 'one step ahead' : (techLabel(mv) ?? ''));
const named = (mv: Move) => (isAhead(mv) || mv.t === S.COLORING ? moveName(mv) : aN(moveName(mv)));
const whyOf = (at: SeeBoard, mv: Move): string =>
  isAhead(mv) ? mv.ahead.why : withTrueColor(at, mv, rightWords(seenQuestion(at, mv))[1] ?? '');
/** Which color can't be the number, and then what the other one rules out. */
function withTrueColor(at: SeeBoard, mv: Move, why: string): string {
  const real = trueColor(at, mv);
  if (!real) return why;
  const { n, name } = real;
  const cap = name.charAt(0).toUpperCase() + name.slice(1);
  return `${why.split('. ')[0]!.replace(/\.$/, '')}. ${cap} is ${String(n)}, so nothing it sees can be.`;
}

/** saw: they crossed it out. shown: the app did. also: something else to see here. */
export type SeeHow = 'saw' | 'shown' | 'also';
export const foundWords = (at: SeeBoard, mv: Move, how: SeeHow): Words => [
  how === 'saw' ? `You saw ${named(mv)}.` : how === 'also' ? `Also ${named(mv)}.` : `It’s ${named(mv)}.`,
  whyOf(at, mv),
];
export const notYetWords = (n: number): Words => ['Not yet.', `No move here takes out that ${String(n)}.`];

/** Hint says where to look; Where? lights the squares, and what they rule out is still theirs to find. */
export function lookWords(at: SeeBoard, mv: Move, rung: number): Words {
  if (rung > 1) {
    // the first half of why it works; the other half is what's asked
    const half = whyOf(at, mv).split(/, so |\. /);
    return half[1] && !/this square|pink/.test(half[1])
      ? ['What does that rule out?', `${half[0]!}.`]
      : ['What do these rule out?'];
  }
  const n = lookDigit(at, mv);
  return n ? [`Look at the ${String(n)}s.`] : [`Look in this ${unitKind(lookUnit(at, mv))}.`];
}
/** The row, column or box a hint outlines: where a hidden pair's numbers have no other place; for the rest, the one that
 *  holds the squares and a note that goes. */
export function lookUnit({ b, m }: SeeBoard, mv: Move): number {
  if (mv.t === S.HIDDEN_SUBSET) return facts(mv, b, m).unit ?? -1;
  const all = [...mv.key, ...mv.cut.map(([i]) => i)];
  const whole = units.findIndex((u) => all.every((i) => u.includes(i)));
  if (whole >= 0) return whole;
  return units.findIndex((u) => mv.key.every((i) => u.includes(i)) && mv.cut.some(([i]) => u.includes(i)));
}
/** The number a hint lights, for the skills that are about one. */
export const lookDigit = ({ b, m }: SeeBoard, mv: Move): number =>
  mv.t === S.NAKED_SUBSET || mv.t === S.HIDDEN_SUBSET ? 0 : (facts(mv, b, m).digit ?? 0);

/** The most the round ever says: its words are one size, which holds all of these. (see.test.ts holds the boards to them.) */
export const MOST_WORDS: readonly Words[] = [
  [
    'You saw a box/line reduction.',
    'In this column, the 6 can only go in the three green squares. So the rest of their box can’t be 6.',
  ],
  [
    'You saw a pointing triple.',
    'In this box, the 8 can only go in the three green squares. So the rest of their column can’t be 8.',
  ],
  [
    'You saw a naked triple.',
    'The 4, 6 and 8 go in the three green squares, so no other square in the column or box can have them.',
  ],
  [
    'You saw a Swordfish.',
    'In the outlined columns, the 4 can only go in the green squares. That uses up the 4 in all three rows.',
  ],
  [
    'You saw an Empty Rectangle.',
    'Whichever end of the link is 8, this square can’t be: it sees one, and the box needs the other.',
  ],
  ['You saw one step ahead.', 'With an 8 there, the 8 has no place in the outlined column.'],
  ['What does that rule out?', 'In this column, the 8 can only go in the three green squares.'],
  notYetWords(8),
];

// ---------------------------------------------------------------- which boards

/** A board, and its skills with a move on it, the easiest first. */
export type RoundBoard = readonly [board: string, skills: readonly Technique[]];
/** A long puzzle, and every least set of skills that finishes it. */
export type LongBoard = readonly [board: string, needs: readonly (readonly Technique[])[]];
export interface SeeFile {
  /** a round's first board, the easiest of these first */
  first: readonly RoundBoard[];
  /** its other two */
  rest: readonly RoundBoard[];
  long: readonly LongBoard[];
}
export const loadSeeBoards = (): Promise<SeeFile> => import('./see-boards').then((f) => f.SEE_BOARDS);

export const roundFits = ([, skills]: RoundBoard, mix: Mix): boolean => skills.some((t) => mix.has(t));
export const longFits = ([, needs]: LongBoard, mix: Mix): boolean => needs.some((set) => set.every((t) => mix.has(t)));

/** Boards they haven't had, in the file's order, and then the ones they had longest ago. */
const byAge = (fits: readonly number[], had: readonly number[]): number[] => {
  const last = new Map(had.map((x, k) => [x, k]));
  return [...fits].sort((x, y) => (last.get(x) ?? -1) - (last.get(y) ?? -1) || x - y);
};
/** A round's boards by number: the first of the file's come first, and its others go on from there. */
export const roundText = (file: SeeFile, k: number): string | undefined =>
  (file.first[k] ?? file.rest[k - file.first.length])?.[0];

/** Three boards for someone with these skills: an easy one, then two whose easiest moves are of different skills. */
export function pickRound(file: SeeFile, mix: Mix, had: readonly number[]): number[] {
  const fits = (list: readonly RoundBoard[], from: number) =>
    list.flatMap((x, k) => (roundFits(x, mix) ? [from + k] : []));
  const first = byAge(fits(file.first, 0), had);
  const rest = byAge(fits(file.rest, file.first.length), had);
  const lead = (k: number) => file.rest[k - file.first.length]![1].find((t) => mix.has(t));
  const [second, ...others] = rest;
  if (first[0] === undefined || second === undefined) return [];
  const fresh = others.filter((k) => !had.includes(k));
  const third = fresh.find((k) => lead(k) !== lead(second)) ?? others[0];
  return [first[0], second, ...(third === undefined ? [] : [third])];
}
/** A long puzzle they can finish with these skills, or none. */
export const pickLong = (file: SeeFile, mix: Mix, had: readonly number[]): number | undefined =>
  byAge(
    file.long.flatMap((x, k) => (longFits(x, mix) ? [k] : [])),
    had,
  )[0];
