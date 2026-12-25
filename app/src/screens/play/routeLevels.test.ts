// The proof in route.test.ts, on Play's puzzles past the first 40 of each level.
import { describe, expect, it } from 'vitest';
import { LEVEL_SKILLS, S, readBoard, techRank } from '../../engine';
import { morePuzzles } from '../../engine/level-puzzles';
import { routeOf } from './route';
import { faults } from './routeProof';

describe.each(['easy', 'medium', 'hard', 'expert'] as const)('%s', (key) => {
  it('every replay holds, with only the level’s skills, the hardest the one it’s graded by', () => {
    const L = ['easy', 'medium', 'hard', 'expert'].indexOf(key),
      out: string[] = [];
    morePuzzles[key].forEach(([text, hardest], i) => {
      const r = routeOf(readBoard(text)),
        name = `${key} ${String(i + 41)}`;
      out.push(...faults(name, r));
      expect(techRank[r.uses[0]?.t ?? S.SCAN], name).toBe(techRank[hardest]);
      expect(
        r.uses.filter((u) => !LEVEL_SKILLS[L]?.includes(u.t)),
        name,
      ).toEqual([]);
    });
    expect(out).toEqual([]);
  });
});
