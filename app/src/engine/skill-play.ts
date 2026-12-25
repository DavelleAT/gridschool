// A puzzle for one skill: it needs the skill, and nothing taught after it (skill-puzzles.ts, its own download). The save
// keeps the puzzle itself, 81 numbers, never its place in that file, so the file can change without touching a game.
import { MAIN, S, applyTools, logicOrder, type Technique } from './curriculum';
import { isBoardText, readBoard } from './position';
import { spotSeed, symBoard, symmetry } from './spot-stream';
import { peers, trace } from './solver';
import type { Board } from './types';

/** The skills that have puzzles, in the order Learn teaches them: every pattern. (A test holds it to the file.) */
export const PUZZLE_SKILLS: readonly Technique[] = MAIN.filter(
  (t) => logicOrder.includes(t) && t !== S.NAKED_SINGLE && t !== S.HIDDEN_SINGLE,
);

/** Every skill the puzzles of each level, Easy to Expert, can use. (A test holds it to them.) */
export const LEVEL_SKILLS: readonly (readonly Technique[])[] = [
  [S.NAKED_SINGLE, S.HIDDEN_SINGLE],
  [S.NAKED_SINGLE, S.HIDDEN_SINGLE, S.NAKED_SUBSET, S.HIDDEN_SUBSET, S.POINTING, S.BOXLINE],
  [
    S.NAKED_SINGLE,
    S.HIDDEN_SINGLE,
    S.NAKED_SUBSET,
    S.POINTING,
    S.BOXLINE,
    S.XWING,
    S.SWORDFISH,
    S.SKYSCRAPER,
    S.KITE,
    S.COLORING,
    S.ER,
  ],
  [
    S.NAKED_SINGLE,
    S.HIDDEN_SINGLE,
    S.NAKED_SUBSET,
    S.POINTING,
    S.BOXLINE,
    S.XWING,
    S.XYWING,
    S.SKYSCRAPER,
    S.KITE,
    S.XYZWING,
    S.WWING,
    S.ER,
  ],
];

/** What the coach tries on a skill's puzzle: the skills taught up to it first, so it never reaches for a later one. */
export function skillOrder(t: Technique): readonly Technique[] {
  const taught = applyTools(t);
  return [...taught, ...logicOrder.filter((x) => !taught.includes(x))];
}

/** The nth puzzle for a skill, turned and renumbered as Play's are, so one that comes round again looks new. */
export async function skillPuzzle(t: Technique, n: number): Promise<Board> {
  const { SKILL_PUZZLES } = await import('./skill-puzzles');
  const list = SKILL_PUZZLES[t];
  const text = list?.[n % list.length];
  if (!text || n < 0) throw new RangeError('No puzzle for this skill');
  return symBoard(symmetry(spotSeed(t + 1, n + 1, 5003)), readBoard(text), []).b;
}

/**
 * A skill's puzzle as a save or a backup code has it, or null when Play couldn't play it: a skill with no puzzles, not 81
 * numbers, numbers that clash, or a board the coach can't finish. One it can finish has one solution: every step is forced.
 */
export function readSkillGiven(t: Technique, text: string): Board | null {
  if (!PUZZLE_SKILLS.includes(t) || !isBoardText(text)) return null;
  const given = readBoard(text);
  if (given.every(Boolean) || given.filter(Boolean).length < 17) return null;
  const clash = (b: Board) => b.some((n, i) => n > 0 && (peers[i] ?? []).some((j) => b[j] === n));
  if (clash(given)) return null;
  const end = trace(given, -1, [...skillOrder(t)]);
  return end.done && !clash(end.b) ? given : null;
}
