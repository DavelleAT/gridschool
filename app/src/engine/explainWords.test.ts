/* eslint-disable @typescript-eslint/no-non-null-assertion -- a missing board should fail the test */
import { describe, expect, it } from 'vitest';
import { S, buildDrillTask, pool, promptFor } from './index';

// C17 (Review 4, fresh eyes #30, uiux-codex #20): Scanning's why options differed by wording ("has a 5 somewhere in
// its column", "is blocked by a 5 in its row or column, so only this one is left") and ran to three lines at 320.
describe('Scanning why options differ by the idea, in the same words (C17)', () => {
  it('every board: short, and every "every other square" option says "sees"', () => {
    const P = pool(S.SCAN, 'drill');
    for (let idx = 0; idx < P.length; idx++) {
      const all = buildDrillTask(S.SCAN, 'explain', 'drill', idx).opts!.all;
      for (const o of all) {
        expect(o.text.length, o.text).toBeLessThanOrEqual(70);
        expect(o.text).not.toMatch(/somewhere|blocked|already/);
      }
      const others = all.filter((o) => /other empty square/.test(o.text));
      for (const o of others) expect(o.text, o.text).toMatch(/ sees? an? \d( in (its|their) |\.)/);
    }
  });
});

// Codex R5 #2: the right Scanning option was the only one with " or " on every board, so one word gave it away. Across
// every drill board, no surface rule (has this word, has these two words in a row, starts with this word, is the
// longest, is the shortest) picks out exactly the right option on all of them. Naked and Hidden singles too (fresh
// Claude #57).
describe('no one cue in the wording picks the right why option (C17, Codex R5 #2)', () => {
  const words = (t: string) =>
    t
      .toLowerCase()
      .replace(/[.,:’']/g, ' ')
      .split(/\s+/)
      .filter(Boolean);
  const cues = (t: string) => {
    const w = words(t);
    return new Set([...w, ...w.slice(1).map((x, k) => `${w[k] ?? ''} ${x}`), 'first:' + (w[0] ?? '')]);
  };
  // every skill with a why question (R7b: the harder ones ran to 140 characters, the right one often the longest)
  const asked = Object.entries(S).filter(
    ([, t]) => t !== S.TOGETHER && pool(t, 'drill').some((_, i) => buildDrillTask(t, 'explain', 'drill', i).opts?.all),
  );
  it('covers the skills that ask why', () => {
    expect(asked.length).toBeGreaterThanOrEqual(19);
  });
  for (const [name, t] of asked)
    it(name, () => {
      const boards = pool(t, 'drill').map((_, idx) => buildDrillTask(t, 'explain', 'drill', idx).opts!.all);
      // two lines at 320 at most (measured in e2e/round7b.spec.ts, F4)
      for (const o of boards.flat()) expect(o.text.length, o.text).toBeLessThanOrEqual(60);
      for (const all of boards) expect(new Set(all.map((o) => o.text)).size).toBe(all.length);
      const seen = new Set(boards.flatMap((all) => all.flatMap((o) => [...cues(o.text)])));
      const giveaways = [...seen].filter((c) =>
        boards.every((all) => all.every((o) => cues(o.text).has(c) === !!o.right)),
      );
      expect(giveaways).toEqual([]);
      const by = (pick: (n: number[]) => number) =>
        boards.every((all) => {
          const n = all.map((o) => o.text.length);
          const at = n.indexOf(pick(n));
          return n.filter((x) => x === n[at]).length === 1 && !!all[at]?.right;
        });
      expect(
        by((n) => Math.max(...n)),
        'the longest is always right',
      ).toBe(false);
      expect(
        by((n) => Math.min(...n)),
        'the shortest is always right',
      ).toBe(false);
    });
});

// B20's leftover (Review 4, R3 report): the expert check's Coloring question ran to six lines at 320.
describe('the Coloring erase question is one short line (B20)', () => {
  it('every drill board', () => {
    const P = pool(S.COLORING, 'drill');
    for (let idx = 0; idx < P.length; idx++) {
      const text = promptFor(buildDrillTask(S.COLORING, 'cut', 'drill', idx)).text;
      expect(text, text).toMatch(/^Erase (each|every) \d /);
      expect(text.length, text).toBeLessThanOrEqual(70);
    }
  });
});

// D2 (Review 4): the two colors are told apart by shape too, blue's notes circles and orange's diamonds, and the
// question names the shapes, so a color-blind player can answer it
describe('the Coloring questions name the shapes as well as the colors (D2)', () => {
  it('every drill board and every lesson board', () => {
    const P = pool(S.COLORING, 'drill');
    let named = 0;
    for (const mode of ['drill', 'learn'] as const)
      for (let idx = 0; idx < P.length; idx++) {
        const text = promptFor({ ...buildDrillTask(S.COLORING, 'cut', 'drill', idx), mode }).text;
        if (/both colors|a blue square|two squares|two circles/.test(text)) {
          named++;
          expect(text, text).toMatch(/circles.*diamonds/);
        }
      }
    expect(named, 'some boards ask about both colors').toBeGreaterThan(0);
  });

  it('a why option that names one color names its shape', () => {
    let named = 0;
    pool(S.COLORING, 'drill').forEach((_, idx) => {
      for (const o of buildDrillTask(S.COLORING, 'explain', 'drill', idx).opts!.all)
        if (/\b(blue|orange)\b/i.test(o.text)) {
          named++;
          expect(o.text).toMatch(/circles|diamonds/);
        }
    });
    expect(named).toBeGreaterThan(0);
  });
});
