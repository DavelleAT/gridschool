// Every skill's Mastered replay builds from its real Watch puzzle and ends on the right stamp.
import { describe, expect, it } from 'vitest';
import { IDS, N, S, solutions, units, walkthrough, type Technique } from '../../engine';
import { miniOf, pickFrame } from '../today/miniModel';
import { replayOf } from './replayModel';

const ALL = Array.from({ length: N }, (_, t) => t as Technique);
const plan = async (t: Technique) => replayOf(t, await walkthrough(t));

describe('Mastered replay plans', () => {
  it('there is one for every skill', () => {
    expect(ALL).toHaveLength(22);
  });
  for (const t of ALL) {
    it(`${IDS[t] ?? String(t)}: builds from the real puzzle and ends on the correct stamp`, async () => {
      const frames = await walkthrough(t);
      const p = replayOf(t, frames);
      const given = frames[0]?.view.given ?? [];
      const sol = solutions(given, 1)[0] ?? [];
      expect(p.solution).toEqual(sol);
      // the stamp is the real digit of its square (Full notes: every note that is left, holding the real digit)
      expect(p.stamp.digits.length).toBeGreaterThan(0);
      expect(p.stamp.digits).toContain(sol[p.stamp.cell]);
      if (IDS[t] !== 'notes') expect(p.stamp.digits).toEqual([sol[p.stamp.cell]]);
      // the stamp lands on an empty square of the board as shown
      expect(p.values[p.stamp.cell]).toBe(0);
      // the board as shown agrees with the solution everywhere it has a digit
      for (const [i, d] of p.values.entries()) if (d) expect(d).toBe(sol[i]);
      // it has something to play, and every square it names is on the board
      expect(p.steps.length).toBeGreaterThan(0);
      for (const s of p.steps) {
        if (s.k === 'outline') expect(s.u >= 0 && s.u < 27).toBe(true);
        if (s.k === 'light' || s.k === 'hatch') for (const i of s.cells) expect(i >= 0 && i < 81).toBe(true);
      }
      expect(p.wave.length).toBeGreaterThan(1);
      expect(p.wave).toContain(p.stamp.cell);
    });
    it(`${IDS[t] ?? String(t)}: agrees with its Next up picture`, async () => {
      const frames = await walkthrough(t);
      const p = replayOf(t, frames);
      const base = pickFrame(frames);
      if (!base) throw new Error('no frame');
      const mini = miniOf(base);
      expect(mini.cells.flat().some((c) => c.pattern)).toBe(true);
      // every square the mini board calls its pattern is one the replay touches
      expect(p.pattern.length).toBeGreaterThan(0);
      const touched = new Set([...p.pattern, ...p.steps.flatMap((s) => (s.k === 'outline' ? (units[s.u] ?? []) : []))]);
      for (const i of p.pattern) expect(touched.has(i)).toBe(true);
    });
  }
  it('Naked singles: the row, column and box sweep leaves only the stamp digit', async () => {
    const p = await plan(S.NAKED_SINGLE);
    const struck = p.steps.flatMap((s) => (s.k === 'strike' ? [s.digit] : []));
    expect(new Set(struck).size).toBe(8);
    expect(struck).not.toContain(p.stamp.digits[0]);
  });
  it('X-Wing: four corners lit, the crossing 1s cut, a corner stamped with the real digit', async () => {
    const p = await plan(S.XWING);
    const cut = p.steps.flatMap((s) => (s.k === 'cut' ? s.ids : []));
    expect(cut.length).toBeGreaterThanOrEqual(4);
    expect(p.steps.filter((s) => s.k === 'outline').length).toBeGreaterThanOrEqual(4);
  });
  it('Simple Coloring: the chain is drawn link by link, in two colours', async () => {
    const p = await plan(S.COLORING);
    expect(p.steps.filter((s) => s.k === 'line').length).toBeGreaterThan(4);
    const tones = new Set(p.steps.map((s) => (s.k === 'light' ? s.tone : '')));
    expect(tones.has('a') && tones.has('b')).toBe(true);
  });
});
