// Find's reasons that name one square: true for every wrong answer they can be shown for, and never the answer itself.
import { describe, expect, it } from 'vitest';
import { blamesTrue, finds } from './blameCases';
import { idleShapes } from './check';
import { S, wrongWhy } from './index';

// how often there's a square to name: all of the pattern but one, and any part of it
blamesTrue(S.POINTING, { whole: 0.9, any: 0.65 });
blamesTrue(S.BOXLINE, { whole: 0.9, any: 0.65 });
blamesTrue(S.XWING, { whole: 1, any: 0.65 });
blamesTrue(S.SKYSCRAPER, { whole: 0.9, any: 0.5 });
blamesTrue(S.KITE, { whole: 0.95, any: 0.5 });
blamesTrue(S.XYWING, { whole: 0.95, any: 0.85 });
blamesTrue(S.XYZWING, { whole: 0.95, any: 0.8 });
blamesTrue(S.WWING, { whole: 0.95, any: 0.25 });

describe('X-Wing: four corners on a number that has another place in one of their lines', () => {
  it('outlines that place, on every board, for every box of four', () => {
    let tried = 0;
    let named = 0;
    const lines = [0, 1, 2, 3, 4, 5, 6, 7, 8];
    const pairs = lines.flatMap((a) => lines.filter((c) => c > a).map((c) => [a, c] as const));
    for (const [at, q] of finds(S.XWING)) {
      const { b, m, move } = q.x;
      const notes = b.map((v, i) => (v ? [] : lines.map((d) => d + 1).filter((d) => (m?.[i] ?? 0) & (1 << (d - 1)))));
      const idle = new Set(idleShapes(q.x).map((k) => k.join()));
      for (const [r, r2] of pairs)
        for (const [c, c2] of pairs) {
          const four = [r * 9 + c, r * 9 + c2, r2 * 9 + c, r2 * 9 + c2];
          const shared = (notes[four[0] ?? 0] ?? []).filter((d) => four.every((i) => notes[i]?.includes(d)));
          const extra = four.filter((i) => !move?.key.includes(i));
          if (!shared.length || extra.length < 2 || idle.has(four.join())) continue;
          tried++;
          const { words, show } = wrongWhy({ ...q, sel: new Set(four) });
          const said =
            /^The outlined square could be (\d) too\. An X-Wing needs two lines with just two places each\.$/.exec(
              words[1] ?? '',
            );
          if (!said) continue;
          named++;
          const [cell = -1, ...rest] = show.miss ?? [];
          const d = Number(said[1]);
          const label = `${at}: ${four.join()}: ${words.join(' ')}`;
          expect(rest, label).toEqual([]);
          expect(shared, label).toEqual([d]);
          expect(notes[cell]?.includes(d), label).toBe(true);
          expect(four.includes(cell) || move?.key.includes(cell), label).toBe(false);
          // it's in line with two of the four, so that line has more than two places
          const inLine = [(i: number) => Math.floor(i / 9), (i: number) => i % 9].some(
            (of) => four.filter((i) => of(i) === of(cell)).length === 2,
          );
          expect(inLine, label).toBe(true);
          expect(show.wrong, label).toEqual(extra.sort((x, y) => x - y));
        }
    }
    expect(tried).toBeGreaterThan(100);
    // the rest share several numbers: saying which one could give the answer away, so they keep the general words
    expect(named / tried).toBeGreaterThan(0.5);
  });
});
