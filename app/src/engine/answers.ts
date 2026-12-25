// How many answers a puzzle from outside has: one typed in, or one in a link, a backup code or a save. It can be any 81
// numbers, so the search counts its steps and gives up: nothing here can run for long, whatever the board. (solver.ts's
// `solutions` is for the app's own puzzles.)
import { box, col, peers, row } from './solver';
import type { Board } from './types';

/** Steps (numbers tried) before one search gives up. The hardest puzzles known with one answer take a few thousand. */
export const SEARCH_STEPS = 20_000;
/** A search hands back control this often, about a millisecond's work on a phone. */
const REST_EVERY = 64;

/** The fewest numbers a sudoku with one answer can have. */
export const FEWEST = 17;

export interface Answers {
  /** the answers found, `limit` at most */
  found: Board[];
  /** false: it gave up, so there may be others */
  sure: boolean;
}

/** The squares whose number another of the same sees. */
export const clashing = (b: readonly number[]): number[] =>
  b.flatMap((n, i) => (n && (peers[i] ?? []).some((j) => b[j] === n) ? [i] : []));

/* eslint-disable @typescript-eslint/no-non-null-assertion -- Every index is a square, 0 to 80, or a line or box, 0 to 8. */
const COUNT = Uint8Array.from({ length: 512 }, (_, m) => m.toString(2).replace(/0/g, '').length);
const LINES = [row, col, box].map((of) => Array.from({ length: 81 }, (_, i) => of(i)));
const UNITS = LINES.map((of) => Array.from({ length: 9 }, (_, u) => of.flatMap((x, i) => (x === u ? [i] : [])))).flat();

/** Looks for up to `limit` answers. It yields as it goes, so the caller can let the page breathe, or stop. */
export function* searchAnswers(
  start: readonly number[],
  limit = 2,
  steps = SEARCH_STEPS,
): Generator<undefined, Answers> {
  const b = [...start];
  const found: Board[] = [];
  if (clashing(b).length) return { found, sure: true };
  /** the numbers used in each row, column and box */
  const used = LINES.map(() => new Uint16Array(9));
  const turn = (i: number, m: number) => {
    LINES.forEach((of, k) => {
      used[k]![of[i]!]! ^= m;
    });
  };
  b.forEach((n, i) => {
    if (n) turn(i, 1 << (n - 1));
  });
  const free = (i: number) => 511 & ~(used[0]![LINES[0]![i]!]! | used[1]![LINES[1]![i]!]! | used[2]![LINES[2]![i]!]!);

  /** The choice with the fewest ways: a square and its numbers, or a number and its squares in a row, column or box. */
  const next = (): [cell: number, n: number][] | null => {
    let best: [number, number][] | null = null,
      cell = -1,
      few = 10,
      mask = 0;
    for (let i = 0; i < 81 && few > 1; i++) {
      if (b[i]) continue;
      const m = free(i),
        c = COUNT[m]!;
      if (c < few) [cell, few, mask] = [i, c, m];
    }
    if (cell < 0) return null;
    const ways = (i: number, m: number) => {
      const out: [number, number][] = [];
      for (let n = 1; n <= 9; n++) if (m & (1 << (n - 1))) out.push([i, n]);
      return out;
    };
    if (few < 2) return ways(cell, mask);
    for (const [k, unit] of UNITS.entries()) {
      // which of its missing numbers have one square, and which have two
      let one = 0,
        two = 0,
        more = 0;
      for (const i of unit) {
        if (b[i]) continue;
        const m = free(i);
        more |= two & m;
        two |= one & m;
        one |= m;
      }
      const missing = 511 & ~used[Math.floor(k / 9)]![k % 9]!;
      if (missing & ~one) return [];
      const rare = one & ~two || (few > 2 && !best ? two & ~more : 0);
      if (!rare) continue;
      const m = rare & -rare,
        n = COUNT[m - 1]! + 1;
      best = unit.flatMap((i): [number, number][] => (!b[i] && free(i) & m ? [[i, n]] : []));
      if (best.length === 1) return best;
    }
    return best ?? ways(cell, mask);
  };

  let left = steps;
  function* visit(): Generator<undefined, boolean> {
    const ways = next();
    if (!ways) {
      found.push([...b]);
      return found.length < limit;
    }
    for (const [i, n] of ways) {
      if (--left < 0) return false;
      if (left % REST_EVERY === 0) yield;
      b[i] = n;
      turn(i, 1 << (n - 1));
      const on = yield* visit();
      b[i] = 0;
      turn(i, 1 << (n - 1));
      if (!on) return false;
    }
    return true;
  }
  yield* visit();
  return { found, sure: left >= 0 };
}
/* eslint-enable @typescript-eslint/no-non-null-assertion */

/** Runs one to its end, at once. */
export function runAll<T>(work: Generator<unknown, T>): T {
  for (;;) {
    const r = work.next();
    if (r.done) return r.value;
  }
}

/** Every answer of a puzzle that has exactly one; null for any other board, and for one that can't be checked. */
export function* oneAnswer(b: readonly number[]): Generator<undefined, Board | null> {
  if (b.filter(Boolean).length < FEWEST || !b.includes(0)) return null;
  const { found, sure } = yield* searchAnswers(b);
  return sure && found.length === 1 ? (found[0] ?? null) : null;
}

/** Runs one a few milliseconds at a time, so the page never stops, for `most` milliseconds in all: past that, or once
 *  `signal` says stop, the answer is null. `sofar` gets what it knows on the way. */
export async function runSliced<Y, T>(
  work: Generator<Y, T>,
  { signal, sofar, most = 3000 }: { signal?: AbortSignal; sofar?: (x: Y) => void; most?: number } = {},
): Promise<T | null> {
  const end = performance.now() + most;
  for (;;) {
    const rest = performance.now() + 8;
    for (;;) {
      const r = work.next();
      if (r.done) return r.value;
      if (r.value !== undefined) sofar?.(r.value);
      const now = performance.now();
      if (now > end) return null;
      if (now > rest) break;
    }
    await new Promise((go) => setTimeout(go, 0));
    if (signal?.aborted) return null;
  }
}

export type Verdict =
  /** two of a number see each other: which squares */
  | { k: 'clash'; at: number[] }
  /** fewer than 17 numbers: no sudoku has one answer then */
  | { k: 'few'; n: number }
  /** no empty square: there's nothing to solve */
  | { k: 'full' }
  | { k: 'ready'; solution: Board }
  /** `one`: every number that, taken out, leaves the rest an answer: if one is wrong, it's one of these. Null: it gave
   *  up looking */
  | { k: 'none'; one: number[] | null }
  /** `one`: every empty square where one more number would leave a single answer. Null: it gave up looking */
  | { k: 'many'; one: number[] | null }
  | { k: 'unsure' };

/** What's wrong with a puzzle someone typed in, if anything. It yields what it knows so far, for a caller that can't
 *  wait for the squares too. */
export function* judge(b: readonly number[]): Generator<Verdict | undefined, Verdict> {
  const put = (i: number, n: number) => b.map((v, j) => (j === i ? n : v));
  const at = clashing(b);
  if (at.length) return { k: 'clash', at };
  const n = b.filter(Boolean).length;
  if (n < FEWEST) return { k: 'few', n };
  if (n > 80) return { k: 'full' };
  const { found, sure } = yield* searchAnswers(b);
  const [first, second] = found;
  if (first && !second) return sure ? { k: 'ready', solution: first } : { k: 'unsure' };
  if (!first && !sure) return { k: 'unsure' };
  const one: number[] = [];
  if (!first) {
    yield { k: 'none', one: null };
    for (const [i, v] of b.entries()) {
      if (!v) continue;
      yield;
      const got = yield* searchAnswers(put(i, 0), 1);
      if (!got.sure && !got.found.length) return { k: 'none', one: null };
      if (got.found.length) one.push(i);
    }
    return { k: 'none', one };
  }
  yield { k: 'many', one: null };
  for (const [i, v] of b.entries()) {
    if (v) continue;
    for (let d = 1; d <= 9; d++) {
      // both answers have this number here, so both would still be there
      if (first[i] === d && second?.[i] === d) continue;
      if ((peers[i] ?? []).some((j) => b[j] === d)) continue;
      yield;
      const got = yield* searchAnswers(put(i, d));
      if (!got.sure && got.found.length < 2) return { k: 'many', one: null };
      if (got.found.length !== 1) continue;
      one.push(i);
      break;
    }
  }
  return { k: 'many', one };
}
