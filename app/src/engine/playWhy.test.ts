// Play's "Why is this number here?": one short reason a player can follow, never a proof built on a mistake.
import { describe, expect, it } from 'vitest';
import { available, bit, longWhy, playEnter, playHint, playHistory, playWhy, startPlay } from '.';

const P = { auto: false, marks: false };

describe('B3: the Why is one short reason, or says there isn’t one', () => {
  it('first Hard puzzle, 7 at row 5 column 7: no chain of "First, …" steps', async () => {
    const g = await startPlay(2, 0, 'coach', P);
    const r = playEnter({ ...g, selected: 4 * 9 + 6, paused: false }, 7, P, 1);
    expect(r.data.last?.text).toBe(longWhy(7));
  });
  it(
    'every right number in each level’s first puzzle gets at most one step first, and under 500 characters',
    { timeout: 60_000 },
    async () => {
      for (const L of [0, 2]) {
        const g = await startPlay(L, 0, 'coach', P);
        for (let i = 0; i < 81; i += 2) {
          if (g.given[i]) continue;
          const text = playEnter({ ...g, selected: i }, g.solution[i] ?? 0, P, 1).data.last?.text ?? '';
          expect(text.length, `level ${String(L)} square ${String(i)}`).toBeLessThan(500);
          expect((text.match(/First,/g) ?? []).length).toBeLessThanOrEqual(1);
        }
      }
    },
  );
});

describe('A7: a Why never leans on a wrong number', () => {
  // first Easy puzzle, top row: 8 goes at R1C7 and 1 at R1C8; a wrong 9 at R1C7 made 1 look like a naked single
  const R1C7 = 6,
    R1C8 = 7;
  it('a wrong number on the board is left out of the reason, and erasing it later changes nothing', async () => {
    const e = await startPlay(0, 0, 'coach', P);
    expect([e.solution[R1C7], e.solution[R1C8]]).toEqual([8, 1]);
    const clean = playEnter({ ...e, selected: R1C8 }, 1, P, 1).data.last?.text;
    let g = playEnter({ ...e, selected: R1C7 }, 9, P, 1);
    g = playEnter({ ...g, selected: R1C8 }, 1, P, 2);
    expect(playWhy({ ...g, selected: R1C8 }, P)?.text).toBe(clean);
    g = playEnter({ ...g, selected: R1C7 }, 0, P, 3);
    const why = playWhy({ ...g, selected: R1C8 }, P)?.text;
    expect(why).toBe(clean);
    expect(why).not.toMatch(/every number except 1/);
  });
  it('a right number taken out: reasons that may have used it are worked out again from the board as it is', async () => {
    const e = await startPlay(0, 0, 'coach', P);
    let g = playEnter({ ...e, selected: R1C7 }, 8, P, 1);
    g = playEnter({ ...g, selected: R1C8 }, 1, P, 2);
    g = playEnter({ ...g, selected: R1C7 }, 0, P, 3);
    expect(g.data.reasons[R1C8]).toBeUndefined();
    expect(playWhy({ ...g, selected: R1C8 }, P)?.text).toBe(
      playEnter({ ...e, selected: R1C8 }, 1, P, 1).data.last?.text,
    );
  });
});

describe('A8: Do it rules a number out of corner and center marks too', () => {
  it('the cut number leaves both marks, after Redo as well', async () => {
    const prefs = { auto: false, marks: true };
    let g = await startPlay(1, 0, 'coach', prefs);
    // let the coach play until its next move rules notes out
    for (let k = 0; k < 400; k++) {
      const mv = available(g)[0];
      if (!mv) break;
      if (!mv.put && mv.cut.length) break;
      g = playHint(playHint(playHint(playHint(g, prefs, 1), prefs, 1), prefs, 1), prefs, 1);
    }
    const mv = available(g)[0];
    expect(mv && !mv.put && mv.cut.length).toBeTruthy();
    const [i, n] = mv?.cut[0] ?? [0, 0];
    g.data.corner[i] = (g.data.corner[i] ?? 0) | bit(n);
    g.data.center[i] = (g.data.center[i] ?? 0) | bit(n);
    for (let r = 0; r < 4; r++) g = playHint(g, prefs, 2);
    expect((g.data.corner[i] ?? 0) & bit(n)).toBe(0);
    expect((g.data.center[i] ?? 0) & bit(n)).toBe(0);
    const redone = playHistory(playHistory(g, 'undo'), 'redo');
    expect((redone.data.corner[i] ?? 0) & bit(n)).toBe(0);
    expect((redone.data.center[i] ?? 0) & bit(n)).toBe(0);
  });
});
