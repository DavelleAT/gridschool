// @vitest-environment node
// Every puzzle in level-puzzles.ts against every rule it was made to (levelRules.ts, scripts/level-puzzles.mjs), and
// Play's first 40 of each level against the same rules. (That they're new: levelPuzzlesNew.test.ts.)
import { describe, expect, it } from 'vitest';
import { PLAY_KEYS, loadPlayLibrary, readBoard } from '.';
import { morePuzzles } from './level-puzzles';
import { LEVEL_RULES, levelFit } from './levelRules';

const LEVELS = PLAY_KEYS.map((key, L) => [key, L] as const);
const RUN = 40;

describe.each(LEVELS)('%s', (key, L) => {
  it('has 160 more, and every one is a puzzle of its level', () => {
    const list = morePuzzles[key];
    expect(list).toHaveLength(160);
    const out: string[] = [];
    list.forEach(([text, hardest, uses], i) => {
      expect(text).toMatch(/^\d{81}$/);
      const fit = levelFit(readBoard(text), L);
      out.push(...fit.faults.map((f) => `${key} ${String(RUN + i + 1)}: ${f}`));
      expect([fit.hardest, fit.uses], `${key} ${String(RUN + i + 1)}`).toEqual([hardest, uses]);
    });
    expect(out).toEqual([]);
  });

  it('mixes its hardest skills in every run of 40, none taking over', () => {
    const list = morePuzzles[key],
      mix = LEVEL_RULES[L]?.mix ?? [];
    for (let at = 0; at < list.length; at += RUN) {
      const run = list.slice(at, at + RUN);
      // at least three different hardest skills from Medium up; Easy has its two
      expect(new Set(run.map((p) => p[1])).size).toBeGreaterThanOrEqual(Math.min(3, mix.length));
      for (const [t] of mix) expect(run.filter((p) => p[1] === t).length).toBeLessThanOrEqual(30);
    }
  });
});

it('the first 40 of each level are what the rules were read from', async () => {
  const library = await loadPlayLibrary();
  for (const [key, L] of LEVELS) {
    const off = library[key].flatMap(([text], i) =>
      // one Expert puzzle's way through borrows Coloring and Swordfish; a new one may not
      levelFit(readBoard(text), L)
        .faults.filter((f) => f !== 'only the level’s skills')
        // fairness is a rule the new ones are held to; some of the first 40 have an empty row
        .filter((f) => f !== 'numbers spread over the board')
        .map((f) => `${key} ${String(i + 1)}: ${f}`),
    );
    expect(off).toEqual([]);
  }
});
