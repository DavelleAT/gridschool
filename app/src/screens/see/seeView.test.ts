// What a hint says and lights, for every move on every board: each is held to the notes on the board, not to the facts
// it was made from.
import { describe, expect, it } from 'vitest';
import {
  S,
  carryOn,
  lookDigit,
  lookWords,
  movesOn,
  moveName,
  seeBoard,
  solutions,
  units,
  values,
  type Move,
  type SeeBoard,
  type Technique,
} from '../../engine';
import { SEE_BOARDS as FILE } from '../../engine/see-boards';
import { spotRand, spotSeed } from '../../engine/spot-stream';
import { lookView } from './seeView';

const KINDS = ['row', 'column', 'box'];
const kindOf = (u: number) => KINDS[Math.floor(u / 9)] ?? '';
const COUNT: Record<string, number> = { two: 2, both: 2, three: 3, four: 4 };

/** What's wrong with the hints about this move. */
function hintFaults(at: SeeBoard, mv: Move, answer: readonly number[]): string[] {
  const out: string[] = [];
  const has = (i: number, n: number) => !at.b[i] && values(at.m[i] ?? 0).includes(n);
  const places = (u: number, n: number) => (units[u] ?? []).filter((i) => has(i, n));
  const within = (cells: readonly number[]) => cells.every((i) => mv.key.includes(i));
  const n = lookDigit(at, mv);
  const subset = mv.t === S.NAKED_SUBSET || mv.t === S.HIDDEN_SUBSET;
  /** The pattern really is one in this row, column or box, and there's a note there to cross out. */
  const holds = (u: number): boolean => {
    const cells = units[u] ?? [];
    if (!mv.key.every((i) => cells.includes(i)) || !mv.cut.some(([i]) => cells.includes(i))) return false;
    if (mv.t === S.NAKED_SUBSET) return new Set(mv.key.flatMap((i) => values(at.m[i] ?? 0))).size === mv.key.length;
    const only = [1, 2, 3, 4, 5, 6, 7, 8, 9].filter((d) => places(u, d).length && within(places(u, d)));
    return only.length === mv.key.length && mv.cut.every(([i, d]) => mv.key.includes(i) && !only.includes(d));
  };

  // Hint: a number lights up, or one row, column or box is outlined
  const first = lookView(at, { pen: n, hint: 1, cut: null }, mv);
  const [look] = lookWords(at, mv, 1);
  if (subset) {
    const [beam, more] = first.beams ?? [];
    if (!beam || more || !beam.outline) out.push('Hint doesn’t outline one area');
    else {
      if (look !== `Look in this ${kindOf(beam.unit)}.`)
        out.push(`Hint says "${look}" and outlines a ${kindOf(beam.unit)}`);
      if (!holds(beam.unit)) out.push(`Hint: it isn't a ${moveName(mv)} in that ${kindOf(beam.unit)}`);
    }
  } else {
    if (look !== `Look at the ${String(n)}s.`) out.push(`Hint says "${look}"`);
    if (first.beams?.length) out.push('Hint outlines something too');
    if (mv.cut[0]?.[1] !== n) out.push(`Hint lights the ${String(n)}s, and another number goes`);
    if (mv.key.filter((i) => has(i, n)).length < 2) out.push(`the pattern isn't about ${String(n)}`);
    at.b.forEach((v, i) => {
      if (has(i, n) !== (first.noteMarks[i]?.[n] === 'seen'))
        out.push(`the ${String(n)}s that light up aren't all of them`);
      if (v && first.marks[i]?.includes('proof') !== (v === n)) out.push('a wrong number is lit');
    });
  }

  // Where?: its squares, and why, but never the notes that go
  const where = lookView(at, { pen: 0, hint: 2, cut: null }, mv);
  const [asks, line = ''] = lookWords(at, mv, 2);
  if (!asks.endsWith('rule out?')) out.push(`Where? says "${asks}"`);
  if (Object.values(where.noteMarks).some((x) => Object.values(x).includes('cut'))) out.push('Where? shows the answer');
  if (Object.values(where.says).some((x) => /erase|crossed/.test(x ?? ''))) out.push('Where? says the answer');
  const lit = (mark: 'proof' | 'circle' | 'diamond') =>
    at.b.flatMap((v, i) => (!v && where.marks[i]?.includes(mark) ? [i] : []));
  const count = /(two|three|four|both) green squares/.exec(line)?.[1];
  if (count && lit('proof').length !== COUNT[count]) out.push(`"${line}" with ${String(lit('proof').length)} green`);
  const only = /^In (this|the outlined) (row|column|box)s?, the (\d) can only go in/.exec(line);
  if (only) {
    const kind = only[2] ?? '',
      d = Number(only[3]);
    const said =
      only[1] === 'this'
        ? units.flatMap((u, k) => (kindOf(k) === kind && mv.key.every((i) => u.includes(i)) ? [k] : []))
        : (where.beams ?? []).filter((x) => x.outline).map((x) => x.unit);
    if (!said.length || said.some((u) => kindOf(u) !== kind || !places(u, d).length || !within(places(u, d))))
      out.push(`"${line}" isn't so`);
    if (only[1] !== 'this' && new Set(said.flatMap((u) => places(u, d))).size !== mv.key.length)
      out.push(`"${line}": not all of its squares are in the outlines`);
  }
  if (subset) {
    for (const x of where.beams ?? [])
      if (!holds(x.unit)) out.push(`Where? shades a ${kindOf(x.unit)} it doesn't hold in`);
    const said = (line.match(/\d/g) ?? []).map(Number);
    if (said.length !== mv.key.length || !mv.key.every((i) => said.some((d) => has(i, d))))
      out.push(`"${line}" isn't so`);
  }
  const least = /^At least one of the green .+ is (\d).$/.exec(line);
  if (least && !lit('proof').some((i) => answer[i] === Number(least[1]))) out.push(`"${line}" isn't so`);
  const share = /^Two (green circle|pink diamond)s share a (row|column|box).$/.exec(line);
  if (share) {
    const side = lit(share[1] === 'green circle' ? 'circle' : 'diamond');
    if (!units.some((u, k) => kindOf(k) === share[2] && u.filter((i) => side.includes(i)).length > 1))
      out.push(`"${line}" isn't so`);
  }
  return out.map((x) => `${moveName(mv)} at ${mv.key.join()}: ${x}`);
}
const faultsOn = (at: SeeBoard, answer: readonly number[]) => movesOn(at).flatMap((mv) => hintFaults(at, mv, answer));
const answerOf = (at: SeeBoard) => solutions(at.b, 1)[0] ?? [];

describe('Hint and Where?', () => {
  it('point to the box where a hidden pair holds, not the column it’s also in', () => {
    const at = seeBoard(FILE.first[18]?.[0] ?? '');
    const pair = movesOn(at).find((mv) => mv.t === S.HIDDEN_SUBSET && mv.key.join() === '33,42');
    if (!pair) throw new Error('not on this board');
    expect(lookWords(at, pair, 1)).toEqual(['Look in this box.']);
    expect(lookView(at, { pen: 0, hint: 1, cut: null }, pair).beams).toEqual([{ unit: 18 + 5, outline: true }]);
  });
  it('are true of every move on every round board', () => {
    const seen = new Set<Technique>();
    for (const [text] of [...FILE.first, ...FILE.rest]) {
      const at = seeBoard(text);
      for (const mv of movesOn(at)) seen.add(mv.t);
      expect(faultsOn(at, answerOf(at)), text).toEqual([]);
    }
    expect(seen.size).toBe(13);
  });
  it('are true all the way through every long puzzle', () => {
    FILE.long.forEach(([text, needs], k) => {
      const start = seeBoard(text);
      const answer = answerOf(start);
      const rand = spotRand(spotSeed(k + 1, 0x41e7));
      const mix = new Set(needs[0]);
      for (let way = 0; way < 4; way++)
        for (let at = start; at.b.includes(0);) {
          expect(faultsOn(at, answer), text).toEqual([]);
          const all = movesOn(at);
          const mv = all[way ? rand(all.length) : 0];
          if (!mv) break;
          at = carryOn(at, mv, mix).board;
        }
    });
  });
});
