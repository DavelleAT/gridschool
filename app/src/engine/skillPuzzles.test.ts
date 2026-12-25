// @vitest-environment node
// Every puzzle in skill-puzzles.ts against every rule it was made to (skillRules.ts, scripts/skill-puzzles.mjs).
import { describe, expect, it } from 'vitest';
import {
  S,
  applyTools,
  skillOrder,
  solutions,
  spotSeed,
  symBoard,
  symmetry,
  trace,
  IDS,
  type Move,
  type Technique,
} from '.';
import { SKILL_PUZZLES } from './skill-puzzles';
import {
  MOST_USES,
  PATTERN_SKILLS,
  PER_SKILL,
  canonical,
  coachMoves,
  exhaust,
  existingPuzzles,
  looksFair,
  read,
} from './skillRules';

const all = PATTERN_SKILLS.flatMap((t) =>
  (SKILL_PUZZLES[t] ?? []).map((puzzle, i) => ({ t, puzzle, name: `${IDS[t] ?? ''} ${String(i + 1)}` })),
);

/** A route finishes with taught skills only, and comes to the skill once or a few times. */
function expectRoute(steps: readonly { t: Technique }[], t: Technique) {
  expect(steps.filter((s) => !applyTools(t).includes(s.t))).toEqual([]);
  const used = steps.filter((s) => s.t === t).length;
  expect(used).toBeGreaterThanOrEqual(1);
  expect(used).toBeLessThanOrEqual(MOST_USES);
}

describe('a puzzle that fits a skill', () => {
  it('has twelve for every pattern skill Learn teaches, in teaching order', () => {
    expect(PATTERN_SKILLS).toEqual([
      S.NAKED_SUBSET,
      S.HIDDEN_SUBSET,
      S.POINTING,
      S.BOXLINE,
      S.XWING,
      S.SKYSCRAPER,
      S.KITE,
      S.ER,
      S.COLORING,
      S.SWORDFISH,
      S.XYWING,
      S.XYZWING,
      S.WWING,
    ]);
    expect(Object.keys(SKILL_PUZZLES).length).toBe(PATTERN_SKILLS.length);
    for (const t of PATTERN_SKILLS) expect(SKILL_PUZZLES[t]?.length, IDS[t]).toBe(PER_SKILL);
  });

  it.each(all)('$name: 24 to 34 numbers, spread out, and one answer', ({ puzzle }) => {
    expect(puzzle).toMatch(/^\d{81}$/);
    expect(looksFair(read(puzzle))).toBe(true);
    expect(solutions(read(puzzle), 2)).toHaveLength(1);
  });

  it.each(all.filter((p) => p.t !== S.HIDDEN_SUBSET))(
    '$name: needs its skill, once or a few times, and nothing taught later',
    ({ t, puzzle }) => {
      const b = read(puzzle),
        tools = applyTools(t),
        rest = tools.filter((x) => x !== t);
      const taught = trace(b, -1, tools);
      expect(taught.done, 'the skills taught by then finish it').toBe(true);
      expect(trace(b, t, tools).done, 'without the skill').toBe(false);
      expect(exhaust(b, rest), 'without the skill, by every move there is').toContain(0);
      // Play's solver and coach, trying every skill in their own order, never reach for one not taught yet
      const play = trace(b),
        coach = coachMoves(b);
      expect([play.done, coach.done]).toEqual([true, true]);
      for (const steps of [taught.steps, play.steps, coach.moves]) expectRoute(steps, t);
    },
  );

  // Hidden pairs' own, looser rule: a puzzle only a hidden group opens is too rare to fill a list
  it.each(all.filter((p) => p.t === S.HIDDEN_SUBSET))(
    '$name: naked pairs and triples can’t finish it, hidden groups can, and the coach comes to one',
    ({ t, puzzle }) => {
      const b = read(puzzle),
        naked = [S.NAKED_SINGLE, S.HIDDEN_SINGLE, S.NAKED_SUBSET],
        noQuads = (mv: Move) => mv.t !== S.NAKED_SUBSET || mv.key.length < 4;
      expect(exhaust(b, naked, noQuads), 'singles with naked pairs and triples').toContain(0);
      expect(exhaust(b, [...naked, t], noQuads), 'with hidden pairs, triples and quads too').not.toContain(0);
      // the route the taught skills take, and the one the coach takes on a skill's puzzle
      const taught = trace(b, -1, applyTools(t)),
        coach = coachMoves(b, skillOrder(t));
      expect([taught.done, coach.done]).toEqual([true, true]);
      for (const steps of [taught.steps, coach.moves]) expectRoute(steps, t);
    },
  );

  it('is new: no board the app has, and no other in the set, turned, flipped, renumbered or shuffled', async () => {
    const old = await existingPuzzles();
    const forms = all.map((p) => canonical(p.puzzle));
    expect(forms.filter((f) => old.has(f))).toEqual([]);
    expect(new Set(forms).size).toBe(all.length);
  });

  it('knows a puzzle in disguise', () => {
    const { puzzle } = all[0] ?? { puzzle: '' };
    const b = read(puzzle);
    const quarterTurn = b.map((_, i) => b[(8 - (i % 9)) * 9 + Math.floor(i / 9)] ?? 0);
    const mirrored = b.map((_, i) => b[Math.floor(i / 9) * 9 + 8 - (i % 9)] ?? 0);
    const renumbered = b.map((d) => (d ? (d % 9) + 1 : 0));
    const shuffled = [1, 2, 3].map((k) => symBoard(symmetry(spotSeed(k)), b, []).b);
    for (const other of [quarterTurn, mirrored, renumbered, ...shuffled])
      expect(canonical(other.join(''))).toBe(canonical(puzzle));
    expect(canonical(all[1]?.puzzle ?? '')).not.toBe(canonical(puzzle));
  });
});
