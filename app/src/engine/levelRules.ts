// What makes a Play puzzle Easy, Medium, Hard or Expert, for scripts/level-puzzles.mjs (which makes more of them) and
// levelPuzzles.test.ts (which checks them). The app doesn't import this.
//
// The rules are the ones the first 40 of each level were made to (legacy/tools/build-play.mjs), with the ranges those
// 40 really cover. "Hardest" is the skill of highest rank on the solver's way through; a "pattern step" is any step
// that isn't a single.
import { LEVEL_SKILLS } from './skill-play';
import { S, logicOrder, techRank, type Technique } from './curriculum';
import { coachMoves } from './skillRules';
import { candidates, findMoves, solutions, trace } from './solver';

type Range = readonly [min: number, max: number];
export interface LevelRule {
  /** numbers given */
  givens: Range;
  /** squares that can be filled straight away */
  open: Range;
  /** the skills that can be a puzzle's hardest one: the level's own */
  own: readonly Technique[];
  /** pattern steps on the solver's way through */
  steps: Range;
  /** fair: the most numbers a row or column, or a box, may hold (the least is 1 and 2) */
  mostLine: number;
  mostBox: number;
  /** patterns it uses besides its hardest */
  others: number;
  /** how many of every 40 have each hardest skill, as the first 40 were meant to */
  mix: readonly (readonly [Technique, number])[];
}

export const LEVEL_RULES: readonly LevelRule[] = [
  {
    givens: [36, 39],
    open: [10, 31],
    own: [S.NAKED_SINGLE, S.HIDDEN_SINGLE],
    steps: [0, 0],
    mostLine: 7,
    mostBox: 7,
    others: 0,
    mix: [
      [S.NAKED_SINGLE, 12],
      [S.HIDDEN_SINGLE, 28],
    ],
  },
  {
    givens: [28, 34],
    open: [0, 15],
    own: [S.POINTING, S.BOXLINE, S.NAKED_SUBSET, S.HIDDEN_SUBSET],
    steps: [3, 12],
    mostLine: 6,
    mostBox: 6,
    others: 0,
    mix: [
      [S.NAKED_SUBSET, 10],
      [S.HIDDEN_SUBSET, 10],
      [S.POINTING, 10],
      [S.BOXLINE, 10],
    ],
  },
  {
    givens: [25, 30],
    open: [2, 14],
    own: [S.XWING, S.SKYSCRAPER, S.KITE, S.ER, S.COLORING, S.SWORDFISH],
    steps: [3, 16],
    mostLine: 6,
    mostBox: 6,
    others: 0,
    mix: [
      [S.SKYSCRAPER, 8],
      [S.KITE, 8],
      [S.ER, 8],
      [S.COLORING, 8],
      [S.SWORDFISH, 8],
    ],
  },
  {
    givens: [25, 28],
    open: [2, 12],
    own: [S.XYWING, S.WWING, S.XYZWING],
    steps: [4, 18],
    mostLine: 6,
    mostBox: 6,
    others: 2,
    mix: [
      [S.XYWING, 14],
      [S.WWING, 13],
      [S.XYZWING, 13],
    ],
  },
];
/** From Medium up, the solve stays hard: steps the level's own skills are needed for, at least. */
export const NEEDED = 3;
/** And the last pattern step comes with no more than this many squares still empty. */
export const LATE = 25;

const single = (t: Technique) => t === S.NAKED_SINGLE || t === S.HIDDEN_SINGLE;
const rank = (t: Technique) => (techRank[t] ?? 0) * 100 + logicOrder.indexOf(t);
export const hardestOf = (steps: readonly { t: Technique }[]): Technique =>
  steps.reduce<Technique>((h, s) => (rank(s.t) > rank(h) ? s.t : h), S.NAKED_SINGLE);

/** Every row and column has a number, every box two, and none is crowded. */
export function spread(b: readonly number[], rule: LevelRule) {
  const count = (area: (i: number) => number) => {
    const n = Array.from({ length: 9 }, () => 0);
    b.forEach((d, i) => d && (n[area(i)] = (n[area(i)] ?? 0) + 1));
    return n;
  };
  return (
    [...count((i) => Math.floor(i / 9)), ...count((i) => i % 9)].every((n) => n >= 1 && n <= rule.mostLine) &&
    count((i) => Math.floor(i / 27) * 3 + Math.floor((i % 9) / 3)).every((n) => n >= 2 && n <= rule.mostBox)
  );
}

/** The squares that can be filled before anything else is worked out. */
export function openPlaces(b: readonly number[]) {
  const m = candidates(b);
  return new Set([S.NAKED_SINGLE, S.HIDDEN_SINGLE].flatMap((t) => findMoves(b, m, t).map((mv) => mv.put?.[0]))).size;
}

/**
 * Steps of the level's own skills that the puzzle needs: leave out, one at a time, each of them (but the hardest) whose
 * loss still solves it with the same hardest skill, then count what's left. A step taken only because a skill comes
 * first in the order, when another would do the same job, doesn't count.
 */
export function neededSteps(b: readonly number[], hardest: Technique, rule: LevelRule, solve = trace(b)) {
  let order = logicOrder,
    { steps } = solve;
  for (const t of logicOrder) {
    // a skill the solve never takes changes nothing by going
    if (!rule.own.includes(t) || t === hardest || !steps.some((s) => s.t === t)) continue;
    const without = order.filter((x) => x !== t),
      tr = trace(b, -1, without);
    if (tr.done && hardestOf(tr.steps) === hardest) [order, steps] = [without, tr.steps];
  }
  return steps.filter((s) => rule.own.includes(s.t)).length;
}

/** The empty squares left right after the solver's last pattern step; 0 with none. */
export function leftAfterPatterns(b: readonly number[], steps: readonly { t: Technique; put: unknown }[]) {
  let empty = b.filter((d) => !d).length,
    left = 0;
  for (const s of steps) {
    if (s.put) empty--;
    if (!single(s.t)) left = empty;
  }
  return left;
}

export interface LevelFit {
  /** the rules it breaks, in words; none for a puzzle of that level */
  faults: string[];
  hardest: Technique;
  uses: Partial<Record<Technique, number>>;
  steps: number;
}
/** Play's puzzle `b` held against level L (0 Easy to 3 Expert). */
export function levelFit(b: readonly number[], L: number): LevelFit {
  const rule = LEVEL_RULES[L],
    allowed = LEVEL_SKILLS[L] ?? [];
  if (!rule) throw new RangeError('No such level');
  const faults: string[] = [];
  const check = (ok: boolean, what: string) => {
    if (!ok) faults.push(what);
  };
  const within = (n: number, [min, max]: Range, what: string) => {
    check(n >= min && n <= max, `${what}: ${String(n)}`);
  };
  within(b.filter(Boolean).length, rule.givens, 'numbers given');
  check(spread(b, rule), 'numbers spread over the board');
  check(solutions(b, 2).length === 1, 'one answer');
  within(openPlaces(b), rule.open, 'places open at the start');
  const tr = trace(b),
    coach = coachMoves(b);
  check(tr.done && coach.done, 'the solver and the coach finish it');
  check(
    [...tr.steps, ...coach.moves].every((s) => allowed.includes(s.t)),
    'only the level’s skills',
  );
  const hardest = hardestOf(tr.steps),
    patterns = tr.steps.filter((s) => !single(s.t));
  check(rule.own.includes(hardest), 'its hardest skill is one of the level’s');
  within(patterns.length, rule.steps, 'pattern steps');
  if (L > 0) {
    check(neededSteps(b, hardest, rule, tr) >= NEEDED, 'the level’s skills needed three times');
    check(leftAfterPatterns(b, tr.steps) <= LATE, 'hard to the end');
  }
  check(new Set(patterns.map((s) => s.t).filter((t) => t !== hardest)).size >= rule.others, 'other patterns');
  const uses: Partial<Record<Technique, number>> = {};
  for (const s of tr.steps) uses[s.t] = (uses[s.t] ?? 0) + 1;
  return { faults, hardest, uses, steps: patterns.length };
}
