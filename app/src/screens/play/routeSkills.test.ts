// The proof in route.test.ts, on every puzzle made for a skill, tried in the order its coach tries.
import { expect, it } from 'vitest';
import { IDS, PUZZLE_SKILLS, applyTools, readBoard, skillOrder } from '../../engine';
import { SKILL_PUZZLES } from '../../engine/skill-puzzles';
import { routeOf } from './route';
import { faults } from './routeProof';

it.each(PUZZLE_SKILLS.map((t) => [IDS[t] ?? '', t] as const))(
  '%s: every replay holds, and its tiles are only skills taught by then, with this one',
  (id, t) => {
    for (const [k, text] of (SKILL_PUZZLES[t] ?? []).entries()) {
      const r = routeOf(readBoard(text), skillOrder(t));
      expect(faults(`${id} ${String(k + 1)}`, r)).toEqual([]);
      const uses = r.uses.map((u) => u.t);
      expect(uses).toContain(t);
      expect(uses.filter((x) => !applyTools(t).includes(x))).toEqual([]);
    }
  },
);
