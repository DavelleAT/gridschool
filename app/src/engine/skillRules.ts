// The rules a puzzle in skill-puzzles.ts has to meet, for scripts/skill-puzzles.mjs (which makes them) and
// skillPuzzles.test.ts (which checks them). The app doesn't import this.
import { catalog, pool } from './catalog';
import { MAIN, S, applyTools, logicOrder, type Technique } from './curriculum';
import { loadPlayLibrary } from './play';
import { skillOrder } from './skill-play';
import { apply, bit, candidates, findMoves, movesFor, trace } from './solver';
import { stepLesson } from './steps';
import type { Move } from './types';

/** The skills Learn teaches as a pattern, in teaching order: every solving technique but the two singles. */
export const PATTERN_SKILLS: readonly Technique[] = MAIN.filter((t) => logicOrder.slice(2).includes(t));
export const PER_SKILL = 12;
export const GIVENS = { min: 24, max: 34 } as const;
/** "Once or a few times". */
export const MOST_USES = 3;

export const read = (s: string) => Array.from(s, Number);

/** 24 to 34 numbers, every row and column with 1 to 6 of them and every box with 2 to 6. */
export function looksFair(b: readonly number[]) {
  const count = (area: (i: number) => number) => {
    const n = Array.from({ length: 9 }, () => 0);
    b.forEach((d, i) => d && (n[area(i)] = (n[area(i)] ?? 0) + 1));
    return n;
  };
  const givens = b.filter(Boolean).length;
  const lines = [...count((i) => Math.floor(i / 9)), ...count((i) => i % 9)];
  const boxes = count((i) => Math.floor(i / 27) * 3 + Math.floor((i % 9) / 3));
  return (
    givens >= GIVENS.min &&
    givens <= GIVENS.max &&
    lines.every((n) => n >= 1 && n <= 6) &&
    boxes.every((n) => n >= 2 && n <= 6)
  );
}

/** Every move of every one of these tools, all at once, until nothing is left to do: the most they can ever do. */
export function exhaust(
  start: readonly number[],
  tools: readonly Technique[],
  allow: (mv: Move) => boolean = () => true,
) {
  const b = [...start],
    m = candidates(b);
  for (let changed = true; changed;) {
    changed = false;
    for (const t of tools)
      for (const mv of findMoves(b, m, t).filter(allow)) {
        // an earlier move of this same list may have done it already
        if (mv.put ? b[mv.put[0]] : !mv.cut.some(([i, n]) => (m[i] ?? 0) & bit(n))) continue;
        apply(b, m, mv);
        changed = true;
      }
  }
  return b;
}

/** The moves a coach shows, hint after hint, as available() picks them: the first move there is in its order. */
export function coachMoves(start: readonly number[], order: readonly Technique[] = logicOrder) {
  const b = [...start],
    m = candidates(b),
    moves: Move[] = [];
  while (b.includes(0)) {
    let next: Move | undefined;
    for (const t of order) if ((next = movesFor(b, m, t)[0])) break;
    if (!next) break;
    moves.push(next);
    apply(b, m, next);
  }
  return { moves, done: !b.includes(0) };
}

const countOf = (steps: readonly { t: Technique }[], t: Technique) => steps.filter((s) => s.t === t).length;
const onceOrAFew = (n: number) => n >= 1 && n <= MOST_USES;

/**
 * The rule for every skill but hidden pairs. `solves`: the solver finishes it with the skills taught up to t.
 * `without`: it still finishes with t left out, one move at a time or by every move there is. `untaught`: trying every
 * skill in Play's own order, taught or not, the solver (which names the skills on the Solved card) or the coach
 * reaches for one not taught yet. `uses`: the times t comes up on each of those three routes.
 */
export function fit(b: readonly number[], t: Technique) {
  const tools = applyTools(t),
    rest = tools.filter((x) => x !== t);
  const taught = trace(b, -1, tools),
    play = trace(b),
    coach = coachMoves(b);
  const routes: readonly (readonly { t: Technique }[])[] = [taught.steps, play.steps, coach.moves];
  return {
    solves: taught.done && play.done && coach.done,
    without: trace(b, t, tools).done || !exhaust(b, rest).includes(0),
    untaught: routes.some((steps) => steps.some((s) => !tools.includes(s.t))),
    uses: routes.map((steps) => countOf(steps, t)),
  };
}

/**
 * Hidden pairs' own rule. A puzzle that only a hidden group opens, with no other skill even by Play's order, is too rare
 * to fill a list (2 in 338,000 seeds). `naked`: singles with naked pairs and triples finish it. `hidden`: they do once
 * hidden pairs, triples and quads are added (a naked quad, harder to see, may be another way). `solves` and `uses` are
 * the route the taught skills take and the one a skill's puzzle's coach takes, which tries them first (skillOrder).
 */
export function hiddenFit(b: readonly number[]) {
  const t = S.HIDDEN_SUBSET,
    naked = [S.NAKED_SINGLE, S.HIDDEN_SINGLE, S.NAKED_SUBSET],
    noQuads = (mv: Move) => mv.t !== S.NAKED_SUBSET || mv.key.length <= 3;
  const taught = trace(b, -1, applyTools(t)),
    coach = coachMoves(b, skillOrder(t));
  return {
    naked: !exhaust(b, naked, noQuads).includes(0),
    hidden: !exhaust(b, [...naked, t], noQuads).includes(0),
    solves: taught.done && coach.done,
    untaught: coach.moves.some((mv) => !applyTools(t).includes(mv.t)),
    uses: [countOf(taught.steps, t), countOf(coach.moves, t)],
  };
}

/** Whether the puzzle meets skill t's rule. */
export function fits(b: readonly number[], t: Technique) {
  if (t === S.HIDDEN_SUBSET) {
    const f = hiddenFit(b);
    return !f.naked && f.hidden && f.solves && !f.untaught && f.uses.every(onceOrAFew);
  }
  const f = fit(b, t);
  return f.solves && !f.without && !f.untaught && f.uses.every(onceOrAFew);
}

/* ---------- the same puzzle turned, flipped, renumbered or shuffled ---------- */
/* eslint-disable @typescript-eslint/no-non-null-assertion -- Indices into nine-line and 81-square arrays. */
const ORDERS3 = [
  [0, 1, 2],
  [0, 2, 1],
  [1, 0, 2],
  [1, 2, 0],
  [2, 0, 1],
  [2, 1, 0],
] as const;
/** The 1,296 ways to order nine lines: the three bands, and the three lines inside each. */
const LINE_ORDERS: number[][] = ORDERS3.flatMap((bands) =>
  ORDERS3.flatMap((a) =>
    ORDERS3.flatMap((b) => ORDERS3.map((c) => bands.flatMap((band) => [a, b, c][band]!.map((k) => band * 3 + k)))),
  ),
);

/**
 * One string for a puzzle and every disguise of it that keeps it a sudoku: turned, flipped, renumbered, and rows or
 * columns moved within their band or by whole bands (the disguises Play itself puts on a puzzle). Two puzzles are the
 * same one exactly when their strings match. The shape of the numbers is settled first, read column by column, and then
 * the numbers are renamed in the order they're met.
 */
export function canonical(puzzle: string) {
  const g = read(puzzle);
  let shape = '';
  let ways: { at: number[]; rows: number[] }[] = [];
  for (const flip of [false, true]) {
    const at = g.map((_, i) => g[flip ? (i % 9) * 9 + Math.floor(i / 9) : i]!);
    for (const rows of LINE_ORDERS) {
      const cols = Array.from({ length: 9 }, (_, c) => rows.reduce((v, r) => (v << 1) | (at[r * 9 + c] ? 1 : 0), 0));
      // the smallest reading sorts each stack's columns, then the stacks
      const key = [0, 3, 6]
        .map((s) =>
          cols
            .slice(s, s + 3)
            .sort((a, b) => a - b)
            .map((v) => v.toString(2).padStart(9, '0'))
            .join(''),
        )
        .sort()
        .join('');
      if (!shape || key < shape) {
        shape = key;
        ways = [];
      }
      if (key === shape) ways.push({ at, rows });
    }
  }
  let best = '';
  for (const { at, rows } of ways) {
    const cols = Array.from({ length: 9 }, (_, c) => rows.map((r) => (at[r * 9 + c] ? '1' : '0')).join(''));
    for (const order of LINE_ORDERS) {
      if (order.map((c) => cols[c]).join('') !== shape) continue;
      const names = new Map<number, number>();
      let s = '';
      for (const c of order)
        for (const r of rows) {
          const d = at[r * 9 + c]!;
          if (d && !names.has(d)) names.set(d, names.size + 1);
          s += d ? String(names.get(d)) : '0';
        }
      if (!best || s < best) best = s;
    }
  }
  return best;
}

/**
 * Every board the app already has that a new puzzle could repeat (it has as few numbers), as canonical strings: Play's
 * puzzles, and the lesson, Practice and Use it boards. `range`: how many numbers the new ones have.
 */
export async function existingPuzzles(range: { min: number; max: number } = GIVENS) {
  const boards = Object.values(await loadPlayLibrary()).flatMap((level) => level.map(([p]) => p));
  for (const t of Object.keys(catalog).map(Number) as Technique[])
    for (const kind of ['ex', 'drill', 'none', 'apply', 'watch'] as const)
      boards.push(...pool(t, kind).map((p) => p.b));
  for (const t of Object.values(S)) {
    const lesson = await stepLesson(t);
    for (const g of [lesson.g, ...lesson.steps.map((s) => s.g)]) if (g) boards.push(g.join(''));
  }
  const givens = (p: string) => read(p).filter(Boolean).length;
  return new Set(boards.filter((p) => givens(p) >= range.min && givens(p) <= range.max).map(canonical));
}
