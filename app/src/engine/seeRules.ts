// What a board in see-boards.ts has to be, for scripts/see-boards.mjs (which makes them) and see.test.ts (which checks
// them). The app doesn't import this.
import { S, logicOrder, type Technique } from './curriculum';
import { SEE_SKILLS, afterMove, byStrike, fillIn, hintMove, movesOn, type SeeBoard } from './see';
import { solutions, trace, values } from './solver';
import { spotRand, spotSeed } from './spot-stream';

export const FIRST = 40;
export const REST = 80;
export const LONG = 30;
/** Open squares: the first board is nearly full, and none is so empty that its notes can't be read on a small phone. */
export const FIRST_OPEN = { min: 8, max: 20 } as const;
export const REST_OPEN = { min: 20, max: 34 } as const;
export const LONG_OPEN = { min: 28, max: 50 } as const;
/** "One long puzzle": this many moves for whoever has just the skills it needs, and for whoever has them all. */
export const LONG_MOVES = { min: 3, max: 8 } as const;
/** A month of taking turns with the mix: 16 rounds at the most. */
export const ROUNDS = 16;

export const openOn = (at: SeeBoard): number => at.b.filter((v) => !v).length;
/** The skills with a move on a board, the easiest to see first. */
export const skillsOn = (at: SeeBoard): Technique[] => [...new Set(movesOn(at).map((mv) => mv.t))];
/** One answer, and no number goes in before a note is crossed out. */
export const isStart = (at: SeeBoard): boolean =>
  solutions(at.b, 2).length === 1 && fillIn(at).order.length === 0 && at.b.includes(0);

/** How many of their moves finish it, with only these skills and numbers going in by themselves; 0 if they don't. */
export function movesWith(at: SeeBoard, skills: readonly Technique[]): number {
  const r = trace(at.b, -1, [S.NAKED_SINGLE, S.HIDDEN_SINGLE, ...logicOrder.filter((t) => skills.includes(t))]);
  return r.done ? r.steps.filter((mv) => !mv.put).length : 0;
}
const longEnough = (n: number) => n >= LONG_MOVES.min && n <= LONG_MOVES.max;
/** Every least set, of one skill or two, that finishes it in a fair number of moves. */
export function needsOf(at: SeeBoard): Technique[][] {
  const alone = SEE_SKILLS.filter((t) => longEnough(movesWith(at, [t])));
  const others = SEE_SKILLS.filter((t) => !alone.includes(t) && !movesWith(at, [t]));
  return [
    ...alone.map((t) => [t]),
    ...others.flatMap((a, k) =>
      others
        .slice(k + 1)
        .filter((b) => longEnough(movesWith(at, [a, b])))
        .map((b) => [a, b]),
    ),
  ];
}
/** Long for someone with every skill too, and never over in one move. */
export const isLong = (at: SeeBoard): boolean =>
  longEnough(movesWith(at, SEE_SKILLS)) && movesOn(at).every((mv) => fillIn(afterMove(at, mv)).board.b.includes(0));
/**
 * Plays it through `ways` times, each strike any true one there is, whoever's skill it is. False if a set of skills that
 * finishes it is ever left without a move: a true strike can spoil a pattern (rare, but one puzzle in thirty had it).
 * What's left is rarer still, and carryOn sees to it.
 */
export function neverStuck(start: SeeBoard, needs: readonly (readonly Technique[])[], ways: number, seed = 1): boolean {
  const mixes = needs.map((set) => new Set(set));
  for (let way = 0; way < ways; way++) {
    const rand = spotRand(spotSeed(seed, way, 0x57ac));
    let at = start;
    while (at.b.includes(0)) {
      const all = movesOn(at);
      if (!mixes.every((mix) => hintMove(all, mix))) return false;
      const notes = at.m.flatMap((x, i) => (at.b[i] ? [] : values(x).map((n) => [i, n] as const)));
      let mv;
      while (!mv && notes.length) {
        const [note] = notes.splice(rand(notes.length), 1);
        if (note) mv = byStrike(at, all, new Set(), note[0], note[1]);
      }
      if (!mv) return false;
      at = fillIn(afterMove(at, mv)).board;
    }
  }
  return true;
}
