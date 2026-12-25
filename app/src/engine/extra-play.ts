// A puzzle from elsewhere: typed in, sent in a link, or read back from a save or a backup code. It can be any 81 numbers,
// so it's checked before anything plays it. The check never runs long (answers.ts).
import { oneAnswer, runAll } from './answers';
import type { Technique } from './curriculum';
import { isBoardText, readBoard } from './position';
import { LEVEL_SKILLS } from './skill-play';
import { trace } from './solver';
import type { Board } from './types';

export interface CheckedPuzzle {
  given: Board;
  solution: Board;
}
// the pages ask at every change, and a puzzle is checked the once
const checked = new Map<string, CheckedPuzzle | null>();
const KEPT = 100;
/** One that has been checked some other way (a few milliseconds at a time, say) needn't be again. */
export function rememberPuzzle(text: string, puzzle: CheckedPuzzle | null): void {
  if (checked.size >= KEPT) checked.clear();
  checked.set(text, puzzle);
}

/** The puzzle, or null for anything that isn't 81 numbers with exactly one answer, or that can't be checked. */
export function readExtraGiven(text: string): CheckedPuzzle | null {
  const known = checked.get(text);
  if (known !== undefined) return known;
  if (!isBoardText(text)) return null;
  const given = readBoard(text),
    solution = runAll(oneAnswer(given));
  const puzzle = solution && { given, solution };
  rememberPuzzle(text, puzzle);
  return puzzle;
}

/** The level a puzzle belongs to, 0 to 3: the first whose skills are enough. Null: the coach can't explain all of it. */
export function levelOfPuzzle(given: Board): number | null {
  const { done, steps } = trace(given);
  if (!done) return null;
  const uses = new Set<Technique>(steps.map((mv) => mv.t));
  const L = LEVEL_SKILLS.findIndex((skills) => [...uses].every((t) => skills.includes(t)));
  return L < 0 ? LEVEL_SKILLS.length - 1 : L;
}
