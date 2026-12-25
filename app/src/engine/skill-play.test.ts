import { describe, expect, it } from 'vitest';
import { IDS, S, applyTools, playHint, skillOrder, solutions, startSkillPlay } from '.';
import { SKILL_PUZZLES } from './skill-puzzles';
import { PUZZLE_SKILLS, readSkillGiven, skillPuzzle } from './skill-play';

describe.each(PUZZLE_SKILLS.map((t) => [IDS[t], t] as const))('%s', (_, t) => {
  it('has puzzles, each playable as it’s shown: one solution, and the coach finishes it with the skills taught by then', async () => {
    const list = SKILL_PUZZLES[t] ?? [];
    expect(list.length).toBeGreaterThan(0);
    for (let n = 0; n < list.length + 2; n++) {
      const given = await skillPuzzle(t, n);
      expect(solutions(given, 2)).toHaveLength(1);
      expect(readSkillGiven(t, given.join(''))).toEqual(given);
      let g = startSkillPlay(t, given);
      const used = new Set<number>();
      for (let k = 0; k < 400 && !g.data.finished; k++) {
        g = playHint(g, { auto: true, marks: false }, 1);
        if (g.shown) used.add(g.shown.t);
      }
      expect(g.data.finished).toBe(1);
      expect([...used].filter((x) => !applyTools(t).some((a) => a === x))).toEqual([]);
      expect(used.has(t)).toBe(true);
    }
  });
});

it('the skills with puzzles are the ones in the file', () => {
  expect(
    Object.keys(SKILL_PUZZLES)
      .map(Number)
      .sort((a, b) => a - b),
  ).toEqual([...PUZZLE_SKILLS].sort((a, b) => a - b));
});
it('the same puzzle comes round again turned and renumbered', async () => {
  const len = SKILL_PUZZLES[S.XWING]?.length ?? 0;
  expect(await skillPuzzle(S.XWING, 0)).not.toEqual(await skillPuzzle(S.XWING, len));
  expect(await skillPuzzle(S.XWING, 0)).toEqual(await skillPuzzle(S.XWING, 0));
});
it('every skill is tried somewhere, the later ones last', () => {
  expect(new Set(skillOrder(S.NAKED_SUBSET)).size).toBe(15);
  expect(skillOrder(S.NAKED_SUBSET).slice(0, 3)).toEqual([S.NAKED_SINGLE, S.HIDDEN_SINGLE, S.NAKED_SUBSET]);
});
it('refuses what Play couldn’t play', async () => {
  const ok = (await skillPuzzle(S.XWING, 0)).join('');
  expect(readSkillGiven(S.SCAN, ok)).toBeNull();
  expect(readSkillGiven(S.XWING, ok.slice(1))).toBeNull();
  expect(readSkillGiven(S.XWING, '0'.repeat(81))).toBeNull();
  expect(readSkillGiven(S.XWING, '11' + '0'.repeat(79))).toBeNull();
  expect(readSkillGiven(S.XWING, (solutions(Array.from(ok, Number), 1)[0] ?? []).join(''))).toBeNull();
});
