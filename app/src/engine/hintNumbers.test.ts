// @vitest-environment node
// A hint names the numbers it strikes. Two numbers can point from the same two squares; joined into one move, the
// words named one of them and both were struck.
import { describe, expect, it } from 'vitest';
import {
  PLAY_KEYS,
  S,
  apply,
  available,
  candidates,
  facts,
  loadPlayLibrary,
  logicOrder,
  movesFor,
  playHint,
  playPuzzle,
  startPlay,
  type Board,
  type Move,
  type Notes,
} from '.';
import { SKILL_PUZZLES } from './skill-puzzles';
import { read } from './skillRules';

const PATTERNS = logicOrder.slice(2);

/** Whether the words for a move account for every number it strikes. */
function namesWhatItStrikes(mv: Move, b: Board, m: Notes) {
  const f = facts(mv, b, m);
  // a naked group's words list its numbers; a hidden group's say every other number goes from its squares
  if (mv.t === S.NAKED_SUBSET) return mv.cut.every(([, n]) => f.group.includes(n));
  if (mv.t === S.HIDDEN_SUBSET) return mv.cut.every(([i, n]) => mv.key.includes(i) && !f.group.includes(n));
  return mv.cut.every(([, n]) => n === f.digit) && f.why.includes(String(f.digit)) && coloringSaysWhere(mv, f);
}
/** Simple Coloring can strike one color's squares and squares outside the chain at once: the words say both. */
function coloringSaysWhere(mv: Move, f: ReturnType<typeof facts>) {
  if (mv.t !== S.COLORING) return true;
  const struck = new Set(mv.cut.map(([i]) => i)),
    inside = [...struck].some((i) => mv.key.includes(i)),
    outside = [...struck].some((i) => !mv.key.includes(i));
  return inside === f.why.includes('from every') && outside === f.why.includes('that sees both colors');
}

/** Solves as Play's coach does, and where it needs a pattern, checks every pattern move there is. */
function walk(given: readonly number[]) {
  const b = [...given],
    m = candidates(b),
    wrong: string[] = [];
  let checked = 0;
  while (b.includes(0)) {
    let next: Move | undefined;
    for (const t of logicOrder) if ((next = movesFor(b, m, t)[0])) break;
    if (!next) break;
    if (!next.put)
      for (const t of PATTERNS)
        for (const mv of movesFor(b, m, t)) {
          checked++;
          if (!namesWhatItStrikes(mv, b, m)) wrong.push(`${String(t)}: ${JSON.stringify(mv.cut)}`);
        }
    apply(b, m, next);
  }
  return { wrong, checked, solved: !b.includes(0) };
}

describe('a hint names every number it strikes', () => {
  it('Medium puzzle 3: the two pointing pairs in one place are two hints', async () => {
    const prefs = { auto: true, marks: false };
    let g = await startPlay(1, 2, 'coach', prefs);
    const said: [string, string[] | undefined][] = [];
    for (let k = 0; k < 200 && !g.data.finished; k++) {
      const mv = available(g)[0];
      if (!mv) break;
      for (let r = 0; r < 3; r++) g = playHint(g, prefs, 1);
      if (mv.t === S.POINTING && String(mv.key) === '21,23') said.push([g.message, g.marks.red]);
      g = playHint(g, prefs, 1);
    }
    expect(said).toEqual([
      [expect.stringContaining('can’t be 2.') as string, ['20:2', '25:2', '26:2']],
      [expect.stringContaining('can’t be 8.') as string, ['20:8', '25:8']],
    ]);
  });

  it('in all 160 Play puzzles', async () => {
    const library = await loadPlayLibrary();
    let checked = 0;
    for (const [L, level] of PLAY_KEYS.entries())
      for (let s = 0; s < library[level].length; s++) {
        const found = walk((await playPuzzle(L, s)).given);
        expect(found.wrong, `${level} ${String(s)}`).toEqual([]);
        expect(found.solved, `${level} ${String(s)}`).toBe(true);
        checked += found.checked;
      }
    expect(checked).toBeGreaterThan(1000);
  });

  it('in every puzzle made for a skill', () => {
    for (const [t, puzzles] of Object.entries(SKILL_PUZZLES))
      for (const [i, puzzle] of puzzles.entries()) {
        const found = walk(read(puzzle));
        expect(found.wrong, `skill ${t} puzzle ${String(i + 1)}`).toEqual([]);
        expect(found.solved).toBe(true);
      }
  });
});
