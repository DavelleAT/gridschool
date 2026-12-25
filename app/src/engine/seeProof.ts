// What see*.test.ts asks of every board, move and strike. The app doesn't import this.
import { expect } from 'vitest';
import { MOST_WORDS, byStrike, elseOn, foundWords, hintMove, isAhead, lookWords, movesOn } from './see';
import type { Mix, SeeBoard } from './see';
import { logicOrder } from './curriculum';
import { bit, findMoves, peers, solutions, units, values } from './solver';
import type { Words } from './question';
import type { Move } from './types';

/**
 * One look ahead, the plain way: with that number in, and every square it leaves one number filled, does the board break?
 * Written apart from lookAhead, which has to say the same.
 */
function breaks({ b, m }: SeeBoard, i: number, n: number): boolean {
  const near = m.map((x, j) => (b[j] ? 0 : j === i ? bit(n) : peers[i]?.includes(j) ? x & ~bit(n) : x));
  const forced = near.flatMap((x, j) => (j !== i && !b[j] && x !== m[j] && values(x).length === 1 ? [j] : []));
  const left = near.map((x, j) => {
    if (b[j]) return 0;
    return forced.reduce((y, k) => (k !== j && peers[k]?.includes(j) ? y & ~(near[k] ?? 0) : y), x);
  });
  return (
    left.some((x, j) => !b[j] && !x) ||
    units.some((u) =>
      [1, 2, 3, 4, 5, 6, 7, 8, 9].some((d) => !u.some((j) => b[j] === d) && !u.some((j) => (left[j] ?? 0) & bit(d))),
    )
  );
}

const longest = (w: Words) =>
  MOST_WORDS.some((x) => x[0].length >= w[0].length && (x[1] ?? '').length >= (w[1] ?? '').length);
export function sayable(w: Words) {
  if (!w[0] || !longest(w)) expect(w, 'longer than any of MOST_WORDS').toBe('');
}

/** Everything on one board, for someone with these skills. `answer`: the solved board. */
export function proveBoard(at: SeeBoard, mix: Mix, answer: readonly number[], name: string): Move[] {
  const wrong: string[] = [];
  const all = movesOn(at);
  at.m.forEach((x, i) => {
    if (!at.b[i] && !(x & bit(answer[i] ?? 0))) wrong.push(`the answer isn't in square ${String(i)}'s notes`);
  });
  for (const mv of all) {
    for (const [i, n] of mv.cut)
      if (answer[i] === n || !((at.m[i] ?? 0) & bit(n)))
        wrong.push(`${String(mv.t)} takes ${String(n)} from ${String(i)}`);
    for (const w of [foundWords(at, mv, 'saw'), lookWords(at, mv, 1), lookWords(at, mv, 2)]) sayable(w);
    if (!foundWords(at, mv, 'saw')[1]) wrong.push(`${String(mv.t)} has no reason`);
    for (const o of elseOn(all, mv)) if (o.t === mv.t) wrong.push('What else? names the same skill');
  }
  const hint = hintMove(all, mix);
  if (hint && !mix.has(hint.t)) wrong.push('Hint is about a skill they haven’t mastered');
  // every note the app's solver takes out, before its moves are sorted and merged
  const goes = new Set(logicOrder.flatMap((t) => findMoves(at.b, at.m, t).flatMap((mv) => mv.cut.map(String))));
  // every note there is to tap
  for (const [i, x] of at.m.entries())
    for (const n of at.b[i] ? [] : values(x)) {
      const say = `${String(n)} at ${String(i)}`;
      const mv = byStrike(at, all, mix, i, n);
      const takes = all.filter((y) => y.cut.some(([j, d]) => j === i && d === n));
      if (goes.has(String([i, n])) !== takes.length > 0) wrong.push(`${say}: the app’s solver disagrees`);
      if (!mv) {
        // refused: it's the answer, or neither a named move nor one look ahead takes it out
        if (answer[i] !== n && (takes.length || breaks(at, i, n))) wrong.push(`${say} is refused, but it goes`);
        continue;
      }
      if (answer[i] === n) wrong.push(`${say} is accepted, and it's the answer`);
      if (isAhead(mv)) {
        if (takes.length || !breaks(at, i, n)) wrong.push(`${say}: not one step ahead`);
        sayable(foundWords(at, mv, 'saw'));
      } else if (mv !== (takes.find((y) => mix.has(y.t)) ?? takes[0])) wrong.push(`${say}: not the easiest of theirs`);
    }
  expect(wrong, name).toEqual([]);
  return all;
}
export const answerOf = (at: SeeBoard): number[] => {
  const all = solutions(at.b, 2);
  expect(all.length, 'one answer').toBe(1);
  return all[0] ?? [];
};
