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
        expect(o.text.length, o.text).toBeLessThanOrEqual(85);
        expect(o.text).not.toMatch(/somewhere|blocked|already/);
      }
      const others = all.filter((o) => /other empty square/.test(o.text));
      for (const o of others) expect(o.text, o.text).toMatch(/ sees? an? \d in (its|their) /);
    }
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
