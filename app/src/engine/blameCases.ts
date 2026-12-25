// For tests: every wrong answer with one square to blame, on every board a skill has, and a reader that checks what's
// said of that square against the board's own notes. It shares no code with blame.ts, so a mistake there can't hide here.
/* eslint-disable @typescript-eslint/no-non-null-assertion -- boards of 81 squares */
import { describe, expect, it } from 'vitest';
import {
  S,
  T,
  buildDrillTask,
  buildLearnTask,
  catalog,
  findInstances,
  lessonSteps,
  longestWords,
  pool,
  spotBoard,
  spotQuestion,
  wrongWhy,
  type Question,
  type Technique,
} from './index';
import { spotLevel } from './spot-stream';

/** Every Find question the warm-up, Practice and Spot can ask of a skill. */
export function finds(t: Technique): [string, Question][] {
  const out: [string, Question][] = [];
  for (const [i, s] of lessonSteps(t).entries()) {
    const q = s.type === 'task' ? buildLearnTask(t, i) : null;
    if (q?.kind === 'find' || q?.kind === 'spot') out.push([`warm-up ${String(i)}`, q]);
  }
  for (const [i] of pool(t, 'drill').entries())
    out.push([`practice ${String(i)}`, buildDrillTask(t, 'spot+', 'drill', i)]);
  for (const lv of [1, 2, 3] as const) {
    const from = spotLevel(catalog, t, lv);
    const seen = new Set<unknown>();
    for (let k = 0; seen.size < from.pos.length; k++) {
      if (k > 2000) throw new Error('a board Spot never deals');
      const board = spotBoard(catalog, t, lv, k, '', from);
      if (seen.has(board.from)) continue;
      seen.add(board.from);
      out.push([`speed ${String(lv)}, board ${String(k)}`, spotQuestion(board)]);
    }
  }
  return out;
}

const R = (i: number) => Math.floor(i / 9);
const C = (i: number) => i % 9;
const B = (i: number) => Math.floor(R(i) / 3) * 3 + Math.floor(C(i) / 3);
const together = (a: number, c: number) => a !== c && (R(a) === R(c) || C(a) === C(c) || B(a) === B(c));
const different = (at: number[], of: (i: number) => number) => new Set(at.map(of)).size;
const WORD = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'];

/** Is this sentence about square `i` true of the board, given the squares picked with it? */
export function isTrue(line: string, q: Question, i: number, others: number[]): boolean {
  const { b, m } = q.x;
  const has = (j: number, d: number) => !b[j] && !!(m![j]! & (1 << (d - 1)));
  const notes = (j: number) => [1, 2, 3, 4, 5, 6, 7, 8, 9].filter((d) => has(j, d));
  const same = (a: number, c: number) => notes(a).join() === notes(c).join();
  const all = [...others, i];
  const board = b.map((_, j) => j);
  const n = Number(/\d/.exec(line)?.[0] ?? 0);
  const inLine = (of: (i: number) => number, d: number, at = i) => board.filter((j) => of(j) === of(at) && has(j, d));
  const linkedTo = (d: number) => [R, C, B].flatMap((of) => (inLine(of, d).length === 2 ? inLine(of, d) : []));
  if (/^It has no \d note\.$/.test(line)) return !has(i, n);
  if (line === 'The others all have a number this one doesn’t.')
    return others.length > 1 && notes(others[0]!).some((d) => others.every((j) => has(j, d)) && !has(i, d));
  if (line.startsWith('It’s in a different box.')) return others.length > 0 && others.every((j) => B(j) !== B(i));
  if (line === 'It isn’t in line with the others.')
    return (
      others.length > 1 &&
      (different(others, R) === 1 || different(others, C) === 1) &&
      different(all, R) > 1 &&
      different(all, C) > 1
    );
  const extra =
    /^It makes a (third|fourth) (row|column)( and a \1 column)?\. (An X-Wing|A Swordfish) has just (two|three)/.exec(
      line,
    );
  if (extra) {
    const max = extra[4] === 'An X-Wing' ? 2 : 3;
    const more = (of: (i: number) => number) => different(others, of) === max && different(all, of) === max + 1;
    const kinds = extra[3] ? ['row', 'column'] : [extra[2]!];
    return (
      extra[1] === (max === 2 ? 'third' : 'fourth') &&
      extra[5] === WORD[max] &&
      more(R) === kinds.includes('row') &&
      more(C) === kinds.includes('column')
    );
  }
  const few = /^Neither its row nor its column has just (two|two or three) places for \d\.$/.exec(line);
  if (few) return has(i, n) && [R, C].every((of) => !(few[1] === 'two' ? [2] : [2, 3]).includes(inLine(of, n).length));
  if (line.startsWith('The four squares sit in just two rows or two columns.'))
    return (different(others, R) <= 2 || different(others, C) <= 2) && different(all, R) > 2 && different(all, C) > 2;
  if (line.startsWith('Two squares share a row, and the other two share a column.')) {
    const [a, c, d, e] = all as [number, number, number, number];
    const ways = [
      [a, c, d, e],
      [a, d, c, e],
      [a, e, c, d],
      [c, d, a, e],
      [c, e, a, d],
      [d, e, a, c],
    ] as const;
    return all.length === 4 && !ways.some(([p, r, s, u]) => R(p) === R(r) && C(s) === C(u));
  }
  if (line.startsWith('It has no strong link: its row, column and box each have more than two places'))
    return has(i, n) && [R, C, B].every((of) => inLine(of, n).length > 2);
  if (line.startsWith('It has a strong link, but not one that joins the chain.')) {
    const d = q.x.facts!.digit!;
    // follow every strong link from this square: none of the chain is on the way
    const met = new Set([i]);
    for (const at of met)
      for (const of of [R, C, B]) {
        const two = inLine(of, d, at);
        if (two.length === 2) for (const j of two) met.add(j);
      }
    return linkedTo(d).length > 0 && !q.x.move!.key.some((j) => met.has(j));
  }
  if (line.startsWith('It isn’t in the box with the others, and it has no strong link'))
    return (
      others.some((a) => others.some((c) => c !== a && B(a) === B(c) && B(a) !== B(i))) &&
      others.filter((j) => B(j) === B(i)).length < 2 &&
      has(i, n) &&
      linkedTo(n).length === 0
    );
  const some =
    /^It has (\w+) notes?\. (Every square in an XY-Wing has two|The pivot has three, and each wing has two)\.$/.exec(
      line,
    );
  if (some)
    return (
      WORD[notes(i).length] === some[1] &&
      !(some[2]!.startsWith('Every') ? [2] : [2, 3]).includes(notes(i).length) &&
      T[q.x.t]!.name === (some[2]!.startsWith('Every') ? 'XY-Wing' : 'XYZ-Wing')
    );
  if (line.startsWith('It has three notes, and so does another one.'))
    return notes(i).length === 3 && others.some((j) => notes(j).length === 3);
  if (line.startsWith('It has two notes, like the others.'))
    return all.length === 3 && all.every((j) => notes(j).length === 2);
  if (line.startsWith('It has the same two notes as another one.'))
    return notes(i).length === 2 && others.some((j) => same(i, j));
  const held = /^The three squares hold just three numbers\. With this one, there are (\w+)\.$/.exec(line);
  if (held) {
    const all3 = new Set(all.flatMap(notes)).size;
    return all3 > 3 && WORD[all3] === held[1] && new Set(others.flatMap(notes)).size <= 3;
  }
  if (line === 'It doesn’t see either of the others.')
    return others.length === 2 && !others.some((j) => together(i, j));
  if (line.startsWith('One of the three, the pivot, has to see the other two.'))
    return all.length === 3 && !all.some((j) => all.every((k) => k === j || together(j, k)));
  const ww = q.x.facts?.ww;
  if (line.startsWith('The two wings have the same two notes.'))
    return others.length === 3 && !others.some((j) => same(i, j));
  if (line.startsWith('The two squares that aren’t wings have to be a strong link.')) {
    const end = others.filter((j) => !ww!.wings.includes(j));
    return (
      others.length === 3 &&
      end.length === 1 &&
      !notes(ww!.wings[0]!).some(
        (d) => has(i, d) && [R, C, B].some((of) => inLine(of, d).length === 2 && inLine(of, d).includes(end[0]!)),
      )
    );
  }
  const wing = others.find((j) => ww?.wings.includes(j));
  if (line.startsWith('It sees the other wing.')) return wing !== undefined && same(i, wing) && together(i, wing);
  if (line.startsWith('It has a wing’s notes, but it doesn’t see either end'))
    return wing !== undefined && same(i, wing) && ww!.ends.every((e) => others.includes(e) && !together(i, e));
  throw new Error(`a sentence this test can’t read: ${line}`);
}

const HEAD = /^That square isn’t (a corner|in it|in the kite|in the chain|in this wing)\.$/;

/** How often one square is named, of all the wrong answers with just one wrong square: every part of the pattern, with
 *  every other square that can be tapped. */
export function blamesTrue(t: Technique, least: { whole: number; any: number }) {
  describe(`${T[t]?.name ?? ''}: one square to blame`, () => {
    it('what’s said of it is true, on every board, with every part of the pattern', () => {
      const wrongs = new Set<string>();
      const tally = { whole: [0, 0], any: [0, 0] } as Record<'whole' | 'any', [number, number]>;
      for (const [at, q] of finds(t)) {
        const key = q.x.move!.key;
        const pattern = findInstances(q.x).flatMap((mv) => mv.key);
        const named = q.only || t === S.COLORING || (q.mode === 'learn' && q.example <= 1) ? q.x.facts!.digit! : 0;
        const ever = longestWords(q);
        const [longHead, longLine] = [0, 1].map((k) => Math.max(...ever.map((w) => (w[k] ?? '').length))) as [
          number,
          number,
        ];
        const open = q.x.b.flatMap((v, i) =>
          v || pattern.includes(i) || (q.only && !(q.x.m![i]! & (1 << (q.only - 1)))) ? [] : [i],
        );
        for (let part = 0; part < 2 ** key.length - 1; part++) {
          const others = key.filter((_, k) => part & (1 << k));
          const whole = others.length === key.length - 1;
          for (const i of open) {
            const { words, show } = wrongWhy({ ...q, sel: new Set([...others, i]) });
            const [head, line = ''] = words;
            const tell = (what: string) =>
              wrongs.add(`${at}: ${what}: ${head} ${line} [${others.join()}] + ${String(i)}`);
            for (const k of whole ? (['whole', 'any'] as const) : (['any'] as const)) tally[k][1]++;
            // today's words, or a shape that erases nothing
            if (/^(Look for|Start at|The pivot has|Part of your pick|It’s an? )/.test(line)) continue;
            if (
              !line ||
              line.startsWith('These ') ||
              line.startsWith('The four corners must') ||
              line.startsWith('One of these lines')
            )
              continue;
            for (const k of whole ? (['whole', 'any'] as const) : (['any'] as const)) tally[k][0]++;
            if (!HEAD.test(head)) tell('another headline');
            if (!isTrue(line, q, i, others)) tell('not true');
            if (show.wrong?.join() !== String(i) || show.miss || show.outline) tell('points somewhere else');
            // a number nobody has said yet would be part of the answer
            const n = Number(/\d/.exec(line)?.[0] ?? 0);
            const shared = [1, 2, 3, 4, 5, 6, 7, 8, 9].filter((d) => others.every((j) => q.x.m![j]! & (1 << (d - 1))));
            if (n && n !== named && !(others.length > 1 && shared.join() === String(n))) tell('gives the number away');
            if (head.length > longHead || line.length > longLine) tell('longer than the words were measured for');
          }
        }
      }
      expect([...wrongs].slice(0, 20)).toEqual([]);
      const share = ([k, of]: [number, number]) => k / of;
      expect(share(tally.whole), 'the whole pattern but one').toBeGreaterThanOrEqual(least.whole);
      expect(share(tally.any), 'any part of it').toBeGreaterThanOrEqual(least.any);
    });
  });
}
