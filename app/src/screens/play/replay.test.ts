// What the board shows at every beat of every replay of the 160 puzzles.
import { describe, expect, it } from 'vitest';
import { S, bit, playPuzzle } from '../../engine';
import { openEyes } from '../../ui/board/boardLogic';
import { beatsOf, heard, viewOf } from './replay';
import { places, routeOf } from './route';

const FORTY = Array.from({ length: 40 }, (_, n) => n);
describe.each([0, 1, 2, 3])('level %i', (L) => {
  it('strikes only notes that are there and never the right one, ends on a right number, opens two pairs of eyes at most', async () => {
    for (const n of FORTY) {
      const r = routeOf((await playPuzzle(L, n)).given);
      for (const s of r.steps) {
        const beats = beatsOf(r, s);
        expect(beats[0]).toEqual({ at: 'set' });
        for (const beat of beats) {
          const v = viewOf(r, s, beat);
          expect(openEyes(v.awake ?? [], 0).eyes.size).toBeLessThanOrEqual(2);
          for (const [i, marks] of Object.entries(v.noteMarks))
            for (const [d, mark] of Object.entries(marks ?? {})) {
              expect(mark).toBe('cut');
              expect((s.m[Number(i)] ?? 0) & bit(Number(d))).toBeTruthy();
              expect(r.solution[Number(i)]).not.toBe(Number(d));
            }
          // only a "way" pretends: every other number on the board is right
          if (beat.at !== 'way') expect(v.values.every((x, i) => !x || x === r.solution[i])).toBe(true);
        }
        expect(heard(s)).not.toMatch(/undefined|NaN|: \.|out \./);
      }
    }
  });
});

it('the squares say what they are, and a struck note says so out loud', async () => {
  const r = routeOf((await playPuzzle(2, 2)).given);
  const s = r.steps.find((x) => x.mv.t === S.XWING);
  const one = r.steps.find(places);
  if (!s || !one) throw new Error('no X-Wing');
  const v = viewOf(r, s, { at: 'cut' });
  const cut = s.mv.cut[0]?.[0] ?? 0;
  expect(v.says[cut]).toBe(`can’t be ${String(s.mv.cut[0]?.[1])}`);
  expect(v.says[s.mv.key[0] ?? 0]).toBe('in the pattern');
  expect(heard(s)).toMatch(/^The pattern: (row \d, column \d; ){3}row \d, column \d\. It rules out \d from row/);
  expect(heard(one)).toMatch(/^The square is row \d, column \d\.$/);
  // before the first beat: the numbers that were in, and nothing else
  expect(viewOf(r, s, null)).toMatchObject({ values: s.b, marks: {}, beams: [], lines: [] });
});
