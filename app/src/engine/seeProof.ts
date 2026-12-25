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
  // or, with n taken for what goes there, does another number lose its place in two areas at once?
  const twice = values(m[i] ?? 0).some((d) => {
    if (d === n) return false;
    const only = units
      .filter((u) => u.includes(i))
      .map((u) => u.filter((j) => j !== i && !b[j] && (m[j] ?? 0) & bit(d)))
      .filter((u) => u.length === 1)
      .flat();
    return only.some((j) => only.some((k) => peers[j]?.includes(k)));
  });
  return (
    twice ||
    left.some((x, j) => !b[j] && !x) ||
    units.some((u) =>
      [1, 2, 3, 4, 5, 6, 7, 8, 9].some((d) => !u.some((j) => b[j] === d) && !u.some((j) => (left[j] ?? 0) & bit(d))),
    )
  );
}

/**
 * Every note a whole Simple Coloring argument proves wrong, as "square,number". Written apart from the solver's: strong
 * links on a number make a chain of any length, and one of its two colors is the number. A note that sees both goes. If
 * two squares of a color see each other, that color isn't it, so the other one is: its squares are that number, and
 * nothing they see can be.
 */
export function colored({ b, m }: SeeBoard): Set<string> {
  const out = new Set<string>();
  const sees = (i: number, all: readonly number[]) => all.some((j) => peers[i]?.includes(j));
  for (let n = 1; n < 10; n++) {
    const has = (i: number) => !b[i] && !!((m[i] ?? 0) & bit(n));
    const links = units.map((u) => u.filter(has)).filter((two) => two.length === 2);
    const left = new Set(links.flat());
    for (const start of left) {
      const sides = [new Set([start]), new Set<number>()] as const;
      for (let grew = true; grew;) {
        grew = false;
        for (const [x = -1, y = -1] of links)
          for (const [a, c] of [
            [x, y],
            [y, x],
          ] as const)
            for (const k of [0, 1] as const)
              if (sides[k].has(a) && !sides[1 - k]?.has(c)) grew = !!sides[1 - k]?.add(c);
      }
      const [p, q] = sides.map((x) => [...x]) as [number[], number[]];
      for (const i of [...p, ...q]) left.delete(i);
      const no = [p, q].find((all) => all.some((i) => sees(i, all)));
      const yes = no === p ? q : p;
      m.forEach((x, i) => {
        if (b[i]) return;
        if (has(i) && !p.includes(i) && !q.includes(i) && sees(i, p) && sees(i, q))
          out.add(`${String(i)},${String(n)}`);
        if (!no) return;
        if (has(i) && (no.includes(i) || sees(i, yes))) out.add(`${String(i)},${String(n)}`);
        if (yes.includes(i)) for (const d of values(x)) if (d !== n) out.add(`${String(i)},${String(d)}`);
      });
    }
  }
  return out;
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
  const colors = colored(at);
  // every note there is to tap
  for (const [i, x] of at.m.entries())
    for (const n of at.b[i] ? [] : values(x)) {
      const say = `${String(n)} at ${String(i)}`;
      const mv = byStrike(at, all, mix, i, n);
      const takes = all.filter((y) => y.cut.some(([j, d]) => j === i && d === n));
      const color = colors.has(String([i, n]));
      if (goes.has(String([i, n])) && !takes.length) wrong.push(`${say}: the app’s solver has a move for it`);
      // the one thing it does that the app's solver doesn't
      if (takes.length && !goes.has(String([i, n])) && !color) wrong.push(`${say}: nothing takes it out`);
      if (color && !mv) wrong.push(`${say} is refused, but Simple Coloring proves it goes`);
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
