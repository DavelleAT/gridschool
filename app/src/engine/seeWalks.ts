// The long puzzles, played through: the easiest move each time, the hardest, only moves they haven't mastered, and one
// look ahead wherever there is one. Whatever is crossed out, the skills it needs still finish it. In two test files, so
// they run side by side.
import { describe, expect, it } from 'vitest';
import type { Technique } from './curriculum';
import { SEE_BOARDS as FILE } from './see-boards';
import { answerOf, proveBoard } from './seeProof';
import {
  SEE_SKILLS,
  afterMove,
  byStrike,
  carryOn,
  fillIn,
  hintMove,
  lookAhead,
  movesOn,
  seeBoard,
  type Mix,
  type SeeBoard,
} from './see';
import { values } from './solver';
import { spotRand, spotSeed } from './spot-stream';
import type { Move } from './types';

type Choose = (all: readonly Move[], at: SeeBoard, mix: Mix) => Move | undefined;
const aheads = (at: SeeBoard): Move[] =>
  at.m.flatMap((x, i) => (at.b[i] ? [] : values(x).flatMap((n) => lookAhead(at, i, n) ?? [])));

export function proveLong(part: number, parts: number) {
  const mine = FILE.long.map((x, k) => [k, x] as const).filter(([k]) => k % parts === part);
  describe('a long puzzle', () => {
    it.each(mine)('%i ends on its answer, every way through', (k, [text, needs]) => {
      const start = seeBoard(text);
      const answer = answerOf(start);
      const rand = spotRand(spotSeed(k + 1, 0x10e7));
      const any = <T>(list: readonly T[]): T | undefined => list[rand(list.length)];
      const hint: Choose = (all, _, mix) => hintMove(all, mix);
      const ways: Choose[] = [
        hint,
        (all) => all.at(-1),
        (all, _, mix) => any(all.filter((mv) => !mix.has(mv.t))) ?? hintMove(all, mix),
        (all, at) => any(aheads(at)) ?? any(all),
        (all) => any(all),
      ];
      const walk = (mix: Mix, choose: Choose, proof: boolean) => {
        let at = start;
        for (let moves = 1; ; moves++) {
          const all = proof ? proveBoard(at, mix, answer, text) : movesOn(at);
          expect(hintMove(all, mix), `${text}: Hint has a move of theirs`).toBeDefined();
          const mv = choose(all, at, mix);
          if (!mv) throw new Error('no move');
          at = fillIn(afterMove(at, mv)).board;
          if (!at.b.includes(0)) {
            expect(at.b).toEqual(answer);
            return moves;
          }
        }
      };
      const all = new Set<Technique>(SEE_SKILLS);
      for (const choose of ways) expect(walk(all, choose, true)).toBeGreaterThanOrEqual(2);
      // and with just the skills it needs
      for (const set of needs) walk(new Set(set), hint, false);
      // any true strike at all, whoever's skill it is: there's always a move of theirs next
      for (let way = 0; way < 80; way++) {
        const mix = new Set(any(needs));
        for (let at = start; at.b.includes(0);) {
          const moves = movesOn(at);
          expect(hintMove(moves, mix), text).toBeDefined();
          const notes = at.m.flatMap((x, i) => (at.b[i] ? [] : values(x).map((n) => [i, n] as const)));
          let mv: Move | undefined;
          while (!mv) {
            const [i, n] = any(notes) ?? [0, 0];
            mv = byStrike(at, moves, mix, i, n);
          }
          const { board, order } = carryOn(at, mv, mix);
          expect(new Set(order).size).toBe(board.b.filter(Boolean).length - at.b.filter(Boolean).length);
          expect(board.b.every((v, i) => !v || v === answer[i])).toBe(true);
          at = board;
        }
      }
    });
  });
}
