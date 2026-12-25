// Solved plays a puzzle's skills again. Each replay has to hold: the pattern really rules out what it strikes, whichever
// way it goes, and no right answer is ever struck. Every puzzle in the app: Play's here, Use it's in routeUseIt.test.ts,
// a skill's own in routeSkills.test.ts.
import { describe, expect, it } from 'vitest';
import { S, playPuzzle, techRank } from '../../engine';
import { candidates, solutions } from '../../engine/solver';
import { inWords, proves, routeOf, type Step, type Use } from './route';
import { faults } from './routeProof';

const FORTY = Array.from({ length: 40 }, (_, n) => n);
describe.each([0, 1, 2, 3])('level %i', (L) => {
  it('every replay of all 40 puzzles holds, and its hardest skill is the one it’s graded by', async () => {
    const out: string[] = [];
    for (const n of FORTY) {
      const { given, hardest } = await playPuzzle(L, n);
      const r = routeOf(given);
      out.push(...faults(`${String(L)}-${String(n)}`, r));
      // the hardest tile is the skill the puzzle is graded by
      expect(techRank[r.uses[0]?.t ?? S.SCAN], `${String(L)}-${String(n)}`).toBe(techRank[hardest]);
      // every step belongs to one tile
      expect(r.uses.flatMap((u) => u.at).sort((a, b) => a - b)).toEqual(r.steps.map((s) => s.k));
    }
    expect(out).toEqual([]);
  });
});

it('uses the answer it’s given, and doesn’t search for it again', async () => {
  const { given } = await playPuzzle(0, 0);
  const answer = solutions(given, 1)[0];
  if (!answer) throw new Error('no answer');
  expect(routeOf(given, undefined, answer).solution).toBe(answer);
  expect(routeOf(given).solution).toEqual(answer);
});

describe('the proof itself', () => {
  it('fails a step that strikes a note its pattern doesn’t rule out', async () => {
    const r = routeOf((await playPuzzle(2, 2)).given);
    const s = r.steps.find((x) => x.mv.t === S.XWING);
    if (!s) throw new Error('no X-Wing');
    expect(proves(s)).toBe(true);
    const n = s.mv.cut[0]?.[1] ?? 0;
    const cut = new Set(s.mv.cut.map((c) => c[0]));
    const other = s.b.findIndex((v, i) => !v && !cut.has(i) && !s.mv.key.includes(i));
    const wrong: Step = { ...s, mv: { ...s.mv, cut: [...s.mv.cut, [other, n]] } };
    expect(proves(wrong)).toBe(false);
    expect(faults('x', { ...r, steps: r.steps.map((x) => (x === s ? wrong : x)) }).join()).toContain(
      'rule the notes out',
    );
  });
  it('fails a step that strikes a right answer', async () => {
    const r = routeOf((await playPuzzle(1, 0)).given);
    const s = r.steps.find((x) => !x.mv.put);
    const at = s?.mv.cut[0]?.[0] ?? 0;
    const steps = r.steps.map((x): Step =>
      x === s ? { ...x, mv: { ...x.mv, cut: [...x.mv.cut, [at, r.solution[at] ?? 0]] } } : x,
    );
    expect(faults('x', { ...r, steps }).join()).toContain('strikes a right answer');
  });
});

it('a replay is about one number, though two can point from the same squares', async () => {
  // the third Medium puzzle has a case
  const { given } = await playPuzzle(1, 2);
  const r = routeOf(given);
  const pointing = r.steps.filter((s) => s.mv.t === S.POINTING);
  expect(pointing.length).toBeGreaterThan(0);
  for (const s of pointing) expect(new Set(s.mv.cut.map((c) => c[1])).size).toBe(1);
  expect(r.steps[0]?.m).toEqual(candidates(given));
});

it('names a skill in a sentence, one or more of them', () => {
  const u = (name: string, t: Use['t'], times = 1): string =>
    inWords({ name, t, at: Array.from({ length: times }, () => 0) });
  expect([
    u('Naked pair', S.NAKED_SUBSET),
    u('Pointing triple', S.POINTING, 2),
    u('X-Wing', S.XWING),
    u('X-Wing', S.XWING, 3),
    u('XYZ-Wing', S.XYZWING),
    u('Swordfish', S.SWORDFISH, 2),
    u('Two-String Kite', S.KITE),
    u('Empty Rectangle', S.ER),
    u('Box/line reduction', S.BOXLINE),
    u('Simple Coloring', S.COLORING),
    u('Naked single', S.NAKED_SINGLE, 1),
  ]).toEqual([
    'a naked pair',
    'pointing triples',
    'an X-Wing',
    'X-Wings',
    'an XYZ-Wing',
    'Swordfish',
    'a Two-String Kite',
    'an Empty Rectangle',
    'box/line reduction',
    'Simple Coloring',
    'naked singles',
  ]);
});
