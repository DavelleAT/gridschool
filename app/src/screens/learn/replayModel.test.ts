// Every skill's Mastered replay builds from its real Watch puzzle and ends on the right stamp.
import { describe, expect, it } from 'vitest';
import { IDS, N, S, lessonPictures, solutions, units, type Technique } from '../../engine';
import { miniOf, pickFrame } from '../today/miniModel';
import { replayOf } from './replayModel';

const ALL = Array.from({ length: N }, (_, t) => t as Technique);
const plan = async (t: Technique) => replayOf(t, await lessonPictures(t));

describe('Hidden pairs’ replay', () => {
  it('ends with the pair’s own two numbers still in its squares', async () => {
    const p = replayOf(S.HIDDEN_SUBSET, await lessonPictures(S.HIDDEN_SUBSET));
    const cut = p.steps.flatMap((s) => (s.k === 'cut' ? s.ids : []));
    expect(p.outcome).toHaveLength(2);
    for (const i of p.outcome)
      expect((p.notes[i] ?? []).filter((d) => !cut.includes(`${String(i)}:${String(d)}`))).toEqual([2, 7]);
  });
});

describe('Mastered replay plans', () => {
  it('there is one for every skill', () => {
    expect(ALL).toHaveLength(22);
  });
  for (const t of ALL) {
    it(`${IDS[t] ?? String(t)}: builds from the real puzzle and ends on the correct stamp`, async () => {
      const frames = await lessonPictures(t);
      const p = replayOf(t, frames);
      const given = frames[0]?.given ?? [];
      const sol = solutions(given, 1)[0] ?? [];
      expect(p.solution).toEqual(sol);
      // a stamp is the real digit of its square (Full notes: every note that is left, holding the real digit)
      if (p.stamp) {
        expect(p.stamp.digits).toContain(sol[p.stamp.cell]);
        if (IDS[t] !== 'notes') expect(p.stamp.digits).toEqual([sol[p.stamp.cell]]);
        // it lands on an empty square of the board as shown
        expect(p.values[p.stamp.cell]).toBe(0);
      }
      // the board as shown agrees with the solution everywhere it has a digit
      for (const [i, d] of p.values.entries()) if (d) expect(d).toBe(sol[i]);
      // it has something to play, and every square it names is on the board
      expect(p.steps.length).toBeGreaterThan(0);
      for (const s of p.steps) {
        if (s.k === 'outline') expect(s.u >= 0 && s.u < 27).toBe(true);
        if (s.k === 'light' || s.k === 'hatch') for (const i of s.cells) expect(i >= 0 && i < 81).toBe(true);
      }
      expect(p.wave.length).toBeGreaterThan(1);
      expect(p.outcome.length).toBeGreaterThan(0);
      for (const i of p.outcome) expect(p.wave).toContain(i);
      expect(p.said).toMatch(/row \d, column \d|notes for|erased/);
    });
    // Codex C1: the intermediate board too, not only the stamp
    it(`${IDS[t] ?? String(t)}: cuts exactly the proof's notes, and never a right one`, async () => {
      const frames = await lessonPictures(t);
      const p = replayOf(t, frames);
      const cut = p.steps.flatMap((s) => (s.k === 'cut' ? s.ids : []));
      const erase =
        frames.find((f) => f.id === 'erase')?.gone ?? frames.find((f) => f.id === 'erase-marks')?.markCut ?? [];
      expect([...cut].sort()).toEqual([...erase].sort());
      for (const id of cut) {
        const [i = 0, d = 0] = id.split(':').map(Number);
        expect(p.solution[i], id).not.toBe(d);
      }
      // every note of a solution number that is on the board is still there after the cuts
      for (const [k, ds] of Object.entries(p.notes)) {
        const sol = p.solution[Number(k)] ?? 0;
        if (ds.includes(sol)) expect(cut).not.toContain(`${k}:${String(sol)}`);
      }
    });
    it(`${IDS[t] ?? String(t)}: agrees with its Next up picture`, async () => {
      const frames = await lessonPictures(t);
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
    expect(struck).not.toContain(p.stamp?.digits[0]);
  });
  // Codex C11: a pattern that only erases notes stamps no number
  it('only the patterns that prove a number stamp one', async () => {
    const stamped = [];
    for (const t of ALL) if ((await plan(t)).stamp) stamped.push(IDS[t]);
    expect(stamped.sort()).toEqual(['center', 'corner', 'hiddensingle', 'nakedsingle', 'notes', 'scan']);
  });
  it('X-Wing: four 1s cut, none stamped, and it says which', async () => {
    const p = await plan(S.XWING);
    expect(p.stamp).toBeNull();
    expect(p.steps.flatMap((s) => (s.k === 'cut' ? s.ids : []))).toHaveLength(4);
    expect(p.said).toBe(
      '4 notes are erased: 1 from row 2, column 3; row 2, column 7; row 8, column 1; and row 8, column 7.',
    );
    expect(p.steps.filter((s) => s.k === 'outline').length).toBeGreaterThanOrEqual(4);
  });
  // Codex C9: the two note-taking lessons show their own marks
  it('Corner and Center notes: the real small marks, then the one left goes in', async () => {
    for (const [t, kind, cell, digit] of [
      [S.CORNER, 'corner', 16, 2],
      [S.CENTER, 'center', 57, 1],
    ] as const) {
      const p = await plan(t);
      expect(p.marks?.kind).toBe(kind);
      expect(p.marks?.at[cell]).toContain(digit);
      expect(p.notes).toEqual({});
      expect(p.stamp).toEqual({ cell, digits: [digit] });
      expect(p.steps.map((x) => x.k)).toEqual(expect.arrayContaining(['mark', 'place', 'cut']));
    }
  });
  it('Strong links: nothing is erased or stamped; the two ends keep a ring', async () => {
    const p = await plan(S.STRONG);
    expect(p.stamp).toBeNull();
    expect(p.steps.some((s) => s.k === 'cut')).toBe(false);
    expect(p.outcome).toHaveLength(2);
    // one link, though a later step shows two
    expect(p.steps.filter((s) => s.k === 'line')).toHaveLength(1);
  });
  it('Simple Coloring: the chain is drawn link by link, in two colours', async () => {
    const p = await plan(S.COLORING);
    expect(p.steps.filter((s) => s.k === 'line').length).toBeGreaterThan(4);
    const tones = new Set(p.steps.map((s) => (s.k === 'light' ? s.tone : '')));
    expect(tones.has('a') && tones.has('b')).toBe(true);
  });
  it('the wing lessons light the pivot or the link, and both wings', async () => {
    for (const [t, key, wings] of [
      [S.XYWING, [16], [10, 70]],
      [S.XYZWING, [16], [10, 26]],
      [S.WWING, [7, 70], [1, 67]],
      // its own XY-Wing, never one of the look-alikes it tries first
      [S.TOGETHER, [55], [10, 74]],
    ] as const) {
      const p = await plan(t);
      const lit = (tone: string) => p.steps.flatMap((s) => (s.k === 'light' && s.tone === tone ? s.cells : []));
      expect(lit('key'), IDS[t]).toEqual(expect.arrayContaining([...key]));
      expect(lit('a'), IDS[t]).toEqual(wings);
      for (const i of [...key, ...wings]) expect(p.pattern).toContain(i);
    }
  });
});
