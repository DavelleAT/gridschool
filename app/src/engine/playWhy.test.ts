// Play's "Why is this number here?": one short reason a player can follow, never a proof built on a mistake.
import { describe, expect, it } from 'vitest';
import { S, available, bit, longWhy, playEnter, playHint, playHistory, playWhy, savePlay, startPlay } from '.';

const P = { auto: false, marks: false };

describe('B3: the Why is one short reason, or says there isn’t one', () => {
  it('first Hard puzzle, 7 at row 5 column 7: no chain of "First, …" steps', async () => {
    const g = await startPlay(2, 0, 'coach', P);
    const r = playEnter({ ...g, selected: 4 * 9 + 6, paused: false }, 7, P, 1);
    expect(r.data.last?.text).toBe(longWhy(7));
  });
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

describe('A8: Do it rules a number out of corner and center notes too', () => {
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

describe('Codex #3: a reason saved by an older version is never shown', () => {
  // what main saved: Easy R1C7 = 9 (wrong), R1C8 = 1, R1C7 erased left this false line; Hard R5C7 = 7 a 7,493-character
  // chain naming patterns the player hasn't learned
  const FALSE = 'This square’s row, column and box already use every number except 1. Only one number fits: 1.';
  const LONG = 'First, a skyscraper: ' + 'these notes go. '.repeat(470);
  const R1C8 = 7,
    R5C7 = 4 * 9 + 6;
  it('Why works the reason out from the board, for the game as loaded, after Undo and after Redo', async () => {
    for (const [L, i, old] of [
      [0, R1C8, FALSE],
      [2, R5C7, LONG],
    ] as const) {
      const fresh = await startPlay(L, 0, 'coach', P);
      const n = fresh.solution[i] ?? 0;
      const placed = playEnter({ ...fresh, selected: i, paused: false }, n, P, 1);
      // the save as main wrote it: the old line kept as this square's reason, in the game and in its history
      const saved = savePlay(placed);
      const stale = (d: typeof saved.data) => ({
        ...d,
        reasons: { [i]: { cell: i, text: old } },
        last: { cell: i, text: old },
      });
      const before = savePlay(playEnter({ ...placed, selected: (i + 1) % 81 }, 0, P, 2));
      const oldSave = {
        ...saved,
        data: stale(saved.data),
        undo: [...saved.undo.map(stale)],
        redo: [stale(before.data)],
      };
      const g = { ...(await startPlay(L, 0, 'coach', P, oldSave)), selected: i, paused: false };
      const why = playWhy(g, { ...P, learned: [] })?.text ?? '';
      expect(why).not.toBe(old);
      expect(why.length).toBeGreaterThan(0);
      expect(why.length).toBeLessThan(500);
      expect(why).not.toMatch(/skyscraper|every number except 1\./);
      const undone = playHistory(g, 'undo');
      const redone = { ...playHistory(undone, 'redo'), selected: i };
      expect(playWhy(redone, { ...P, learned: [] })?.text).not.toBe(old);
    }
  });
});

describe('T9, T10: said once', () => {
  it('a naked single’s reason ends where it’s made, and a number the coach put in is marked as told', async () => {
    let g = await startPlay(0, 0, 'coach', P);
    const said: string[] = [];
    for (let k = 0; k < 60 && !g.data.finished; k++) {
      const mv = playHint(g, P, 1).shown;
      for (let r = 0; r < 3; r++) g = playHint(g, P, 1);
      if (mv?.t === S.NAKED_SINGLE) said.push(g.message);
      const at = mv?.put?.[0] ?? -1;
      g = playHint(g, P, 1);
      if (at >= 0) expect(g.data.reasons[at]?.told).toBe(true);
    }
    const plain = said.filter((t) => t.startsWith('This square’s row, column and box already use'));
    expect(plain.length).toBeGreaterThan(0);
    for (const t of plain) expect(t).toMatch(/every number except \d\.$/);
    // one they put in themselves isn't
    const fresh = await startPlay(0, 0, 'coach', P);
    const i = fresh.given.indexOf(0);
    expect(playEnter({ ...fresh, selected: i }, fresh.solution[i] ?? 0, P, 1).data.reasons[i]?.told).toBeUndefined();
  });
});

describe('Codex #4: the Why points at nothing it can’t show, and calls nothing an earlier move that wasn’t played', () => {
  // the Why is words only: no squares are marked, red or outlined while it shows
  const CUES = /\b(these|those|marked|red|outlined)\b|earlier move/i;
  it('fresh Easy, 8 at row 6 column 2: the step first is named in words, then why 8 is left', async () => {
    const g = await startPlay(0, 0, 'coach', P);
    const i = 5 * 9 + 1;
    expect(g.solution[i]).toBe(8);
    const placed = { ...playEnter({ ...g, selected: i, paused: false }, 8, P, 1), selected: i };
    const why = playWhy(placed, { ...P, learned: [] })?.text ?? '';
    expect(why).toMatch(
      /^First, a pattern in the notes( in [^:]+)? rules out \d( and \d)* (in this square|from other squares in .+)\. That leaves /,
    );
    expect(why).not.toMatch(CUES);
  });
  it(
    'every right number in each level’s first puzzle: a reason, short, with no cue the board doesn’t show',
    { timeout: 120_000 },
    async () => {
      for (const L of [0, 1, 2, 3]) {
        const g = await startPlay(L, 0, 'coach', P);
        for (let i = 0; i < 81; i++) {
          if (g.given[i]) continue;
          const placed = { ...playEnter({ ...g, selected: i, paused: false }, g.solution[i] ?? 0, P, 1), selected: i };
          for (const prefs of [{ ...P, learned: [] }, P]) {
            const why = playWhy(placed, prefs)?.text ?? '';
            const at = `level ${String(L)} square ${String(i)}: ${why}`;
            expect(why.length, at).toBeGreaterThan(20);
            expect(why.length, at).toBeLessThan(500);
            expect(why, at).not.toMatch(CUES);
            expect((why.match(/First,/g) ?? []).length, at).toBeLessThanOrEqual(1);
          }
          // and the reason kept with the number as it goes in (Codex #7)
          const kept = placed.data.last?.text ?? '';
          const at = `level ${String(L)} square ${String(i)}, kept: ${kept}`;
          expect(kept.length, at).toBeGreaterThan(20);
          expect(kept.length, at).toBeLessThan(500);
          expect((kept.match(/First,/g) ?? []).length, at).toBeLessThanOrEqual(1);
        }
      }
    },
  );
});
