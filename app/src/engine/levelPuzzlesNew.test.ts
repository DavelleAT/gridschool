// @vitest-environment node
// No puzzle in level-puzzles.ts is one the app had, or another of them, in disguise. Its own file, so it runs beside
// levelPuzzles.test.ts.
import { expect, it } from 'vitest';
import { PLAY_KEYS } from '.';
import { morePuzzles } from './level-puzzles';
import { LEVEL_RULES } from './levelRules';
import { canonical, existingPuzzles } from './skillRules';
import { SKILL_PUZZLES } from './skill-puzzles';

it('every new one is new: no board the app has, and no other, turned, flipped, renumbered or shuffled', async () => {
  const old = await existingPuzzles({
    min: Math.min(...LEVEL_RULES.map((r) => r.givens[0])),
    max: Math.max(...LEVEL_RULES.map((r) => r.givens[1])),
  });
  for (const p of Object.values(SKILL_PUZZLES).flat()) old.add(canonical(p));
  const forms = PLAY_KEYS.flatMap((key) => morePuzzles[key].map(([p]) => canonical(p)));
  expect(forms.filter((f) => old.has(f))).toEqual([]);
  expect(new Set(forms).size).toBe(forms.length);
});
