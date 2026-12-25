// @vitest-environment node
// Any 81 numbers can be typed in or sent, so the check always ends, and quickly, and is never wrong.
import { describe, expect, it, vi } from 'vitest';
import {
  FEWEST,
  SEARCH_STEPS,
  candidates,
  clashing,
  judge,
  levelOfPuzzle,
  oneAnswer,
  playHint,
  playPuzzle,
  readBoard,
  readExtraGiven,
  runAll,
  runSliced,
  searchAnswers,
  solutions,
  spotRand,
  startExtraPlay,
  bit,
  type Board,
} from '.';
import { NO_STEP } from './play';

const EMPTY = '0'.repeat(81);
/** the hardest there are, for a person or for a computer: how many answers each has */
const HARD: [string, string, number][] = [
  ['Escargot', '100007090030020008009600500005300900010080002600004000300000010040000007007000300', 1],
  ['Inkala', '800000000003600000070090200050007000000045700000100030001000068008500010090000400', 1],
  ['Golden Nugget', '000000039000001005003050800008090006070002000100400000009080050020000600400700000', 1],
  ['slow for a simple search', '000000000000003085001020000000507000004000100090000000500000073002010000000040009', 1],
  ['17 numbers, no answer', '000005080000601043000000000010500000000106000300000005530000061000000004000000000', 0],
];
const steps = (b: Board, limit = 2) => {
  let most = 0;
  for (const work = searchAnswers(b, limit); !work.next().done;) most++;
  return most;
};
const fast = (b: Board, limit = 2) => runAll(searchAnswers(b, limit));

describe('searching', () => {
  it('finds what the app’s own solver finds', async () => {
    const rand = spotRand(7);
    for (let k = 0; k < 60; k++) {
      const { given } = await playPuzzle(k % 4, k);
      // as it is, one missed, and one wrong
      const i = given.findIndex((n, j) => n > 0 && j > rand(40));
      for (const b of [
        given,
        given.map((n, j) => (j === i ? 0 : n)),
        given.map((n, j) => (j === i ? (n % 9) + 1 : n)),
      ]) {
        const a = fast(b);
        expect(a.sure).toBe(true);
        expect(new Set(a.found.map(String))).toEqual(
          new Set(solutions(b, 2).map(String)).size > 1 ? expect.anything() : new Set(solutions(b, 2).map(String)),
        );
        expect(a.found.length).toBe(solutions(b, 2).length);
      }
    }
  });
  it.each(HARD)('%s: right, and nowhere near the limit', (_, text, answers) => {
    const b = readBoard(text);
    expect(fast(b).found).toHaveLength(answers);
    expect(fast(b).sure).toBe(true);
    expect(steps(b) * 64).toBeLessThan(SEARCH_STEPS / 2);
  });
  it('a nearly empty board has two answers at once', () => {
    for (const text of [EMPTY, '1' + EMPTY.slice(1), '123456789' + EMPTY.slice(9)])
      expect(fast(readBoard(text)).found).toHaveLength(2);
  });
  it('gives up at its limit, and says so', () => {
    const b = readBoard(HARD[4]?.[1] ?? '');
    expect(runAll(searchAnswers(b, 2, 50))).toEqual({ found: [], sure: false });
  });
});

describe('what’s wrong with it', () => {
  it('says so for every slip in a typed puzzle: the wrong number is one of those named', async () => {
    const { given } = await playPuzzle(2, 7);
    const kinds: Record<string, number> = {};
    for (const [i, n] of given.entries()) {
      if (n) {
        const v = runAll(judge(given.map((x, j) => (j === i ? 0 : x))));
        // a number missed: its square is one of the pink ones, or it still has one answer
        if (v.k === 'many') expect(v.one).toContain(i);
        else expect(v.k).toBe('ready');
        const wrong = runAll(judge(given.map((x, j) => (j === i ? (n % 9) + 1 : x))));
        kinds[wrong.k] = (kinds[wrong.k] ?? 0) + 1;
        if (wrong.k === 'none') expect(wrong.one).toContain(i);
        if (wrong.k === 'clash') expect(wrong.at).toContain(i);
      }
    }
    expect(kinds.clash).toBeGreaterThan(5);
    expect(kinds.none).toBeGreaterThan(0);
  });
  it('two the same, too few, right', async () => {
    const { given } = await playPuzzle(0, 0);
    expect(runAll(judge(readBoard('11' + EMPTY.slice(2))))).toEqual({ k: 'clash', at: [0, 1] });
    expect(runAll(judge(readBoard('12' + EMPTY.slice(2))))).toEqual({ k: 'few', n: 2 });
    expect(runAll(judge(given))).toEqual({ k: 'ready', solution: solutions(given, 1)[0] });
    expect(clashing(given)).toEqual([]);
  });
  it('17 numbers and no more, set for many answers', () => {
    const v = runAll(judge(readBoard('12345678945678912' + '0'.repeat(64))));
    expect(v).toEqual({ k: 'many', one: [] });
  });
});

describe('a few milliseconds at a time', () => {
  const forever = function* () {
    for (;;) yield 'so far';
  };
  it('lets the page in while it works, and stops at its time', async () => {
    let ticks = 0;
    const t = setInterval(() => ticks++, 1);
    const sofar = vi.fn();
    const start = performance.now();
    expect(await runSliced(forever(), { most: 120, sofar })).toBeNull();
    clearInterval(t);
    expect(performance.now() - start).toBeLessThan(400);
    expect(ticks).toBeGreaterThan(3);
    expect(sofar).toHaveBeenCalledWith('so far');
  });
  it('stops when told, and gives its answer when it has one', async () => {
    const stop = new AbortController();
    const work = runSliced(forever(), { most: 60_000, signal: stop.signal });
    stop.abort();
    expect(await work).toBeNull();
    const { given } = await playPuzzle(0, 0);
    expect(await runSliced(oneAnswer(given))).toEqual(solutions(given, 1)[0]);
  });
});

describe('a puzzle from outside', () => {
  it('is 81 numbers with one answer, and not full', async () => {
    const { given } = await playPuzzle(3, 3);
    const text = given.join('');
    expect(readExtraGiven(text)).toEqual({ given, solution: solutions(given, 1)[0] });
    const full = (solutions(given, 1)[0] ?? []).join('');
    for (const bad of ['', 'x', EMPTY, full, '11' + text.slice(2), HARD[4]?.[1] ?? '', '1'.repeat(FEWEST)])
      expect(readExtraGiven(bad), bad).toBeNull();
  });
  it('knows its level, or that the coach can’t explain it', async () => {
    for (const L of [0, 1, 2, 3])
      for (let n = 0; n < 40; n += 7) expect(levelOfPuzzle((await playPuzzle(L, n)).given)).toBeLessThanOrEqual(L);
    expect(levelOfPuzzle(readBoard(HARD[0]?.[1] ?? ''))).toBeNull();
  });
});

describe('the coach on any puzzle', () => {
  /** Plays a puzzle on hints alone. Every note struck and every number put in is right, and it always gets to the end. */
  function coached(text: string, auto: boolean) {
    const puzzle = readExtraGiven(text);
    if (!puzzle) throw new Error('not a puzzle');
    const prefs = { auto, marks: false };
    let g = startExtraPlay('x', puzzle, 'coach', prefs),
      unexplained = 0;
    for (let k = 0; !g.data.finished; k++) {
      if (k > 4000) throw new Error('hints went round');
      const before = g;
      g = playHint(g, prefs, 1);
      expect(g).not.toBe(before);
      if (g.message === NO_STEP) unexplained++;
      for (const [i, n] of g.shown?.cut ?? []) expect(puzzle.solution[i]).not.toBe(n);
      g.data.b.forEach((n, i) => {
        if (n) expect(n).toBe(puzzle.solution[i]);
        else
          expect(
            (candidates(g.data.b)[i] ?? 0) & ~(g.data.removed[i] ?? 0) & bit(puzzle.solution[i] ?? 1),
          ).toBeTruthy();
      });
    }
    return unexplained;
  }
  it.each(HARD.slice(0, 4))('%s: hints finish it, and say when there’s no step to explain', (_, text) => {
    const explained = levelOfPuzzle(readBoard(text)) !== null;
    for (const auto of [true, false]) expect(coached(text, auto) > 0).toBe(!explained);
  });
  it('puzzles made at random, with as few numbers as they’ll go', async () => {
    const rand = spotRand(41);
    let hard = 0;
    for (let k = 0; k < 25; k++) {
      let b = [...(readExtraGiven((await playPuzzle(k % 4, k)).given.join(''))?.solution ?? [])];
      const order = Array.from({ length: 81 }, (_, i) => i).sort(() => rand(3) - 1);
      for (const i of order) {
        const less = b.map((n, j) => (j === i ? 0 : n));
        if (fast(less).found.length === 1) b = less;
      }
      if (coached(b.join(''), k % 2 === 0)) hard++;
    }
    expect(hard).toBeGreaterThan(0);
  });
  it('a reload in the middle asks again, and Undo takes the number back', () => {
    const puzzle = readExtraGiven(HARD[0]?.[1] ?? '');
    if (!puzzle) throw new Error('not a puzzle');
    const prefs = { auto: false, marks: false };
    let g = startExtraPlay('x', puzzle, 'coach', prefs);
    while (g.message !== NO_STEP) g = playHint(g, prefs, 1);
    const again = startExtraPlay('x', puzzle, 'coach', prefs, g);
    expect(again.hint).toBe(0);
    expect(playHint(again, prefs, 1).message).toBe(NO_STEP);
    const left = g.data.b.filter((n) => !n).length;
    g = playHint(g, prefs, 1);
    expect(g.data.b.filter((n) => !n)).toHaveLength(left - 1);
    expect(g.selected).toBe(g.placed);
  });
});
