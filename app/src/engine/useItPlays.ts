// Every Use it puzzle, played through, for the tests in useItHints1-4.test.ts (split so they run at once): with Hint and
// Do it only, and by hand with Hint asked at every step. Test-only.
import { describe, expect, it } from 'vitest';
import {
  IDS,
  ORDER,
  S,
  pool,
  saveUseIt,
  solveNextMove,
  staleNotes,
  startUseIt,
  updateUseIt,
  type Technique,
  type UseItAction,
  type UseItBoard,
} from '.';

export const open = (t: Technique, idx: number, saved?: Parameters<typeof startUseIt>[2]): UseItBoard => {
  const s = startUseIt(t, idx, saved);
  if (!('b' in s)) throw new Error('no board');
  return s;
};
export const act = (s: UseItBoard, a: UseItAction) => updateUseIt({ ...s, sel: 'cell' in a ? a.cell : s.sel }, a).board;
export const reload = (s: UseItBoard) => open(s.t, s.idx, saveUseIt(s) as Parameters<typeof startUseIt>[2]);

/** Everything a hint reads or changes: the same twice means the hints are going round. */
const state = (s: UseItBoard) =>
  JSON.stringify([s.b, s.m, s.hint, [...s.nudged].sort((a, b) => a - b), s.hint ? '' : (s.msg?.marks.stale ?? '')]);
/** No hint takes back a move made right. */
const keeps = (s: UseItBoard) => {
  expect(s.msg?.marks.miss, s.msg?.text).toBeUndefined();
  for (const [i, d] of s.sol.entries())
    if (!s.b[i] && s.t !== S.SCAN) expect((s.m[i] ?? 0) & (1 << (d - 1))).toBeTruthy();
};

/** Hint, Where?, Show me, Do it, until it's solved. `each` stands in for what happens between hints (a reload). */
export function withHints(s: UseItBoard, each: (s: UseItBoard) => UseItBoard = (x) => x) {
  const seen = new Set([state(s)]);
  while (!s.done) {
    s = act(s, { type: 'hint' });
    keeps(s);
    expect(seen.has(state(s)), 'a board came round again').toBe(false);
    seen.add(state(s));
    s = each(s);
  }
  expect(s.b).toEqual(s.sol);
}

/** The notes a number you placed leaves out of date, erased by hand. */
export function tidy(s: UseItBoard) {
  for (const id of s.done ? [] : staleNotes(s)) {
    const [cell = 0, digit = 0] = id.split(':').map(Number);
    s = act(s, { type: 'erase', cell, digit });
  }
  return s;
}

/** One step by hand: the number placed and the notes it leaves erased, or the notes the pattern rules out erased. */
export function byHand(s: UseItBoard) {
  const mv = solveNextMove(s);
  if (!mv) throw new Error('nothing to do');
  if (mv.put) s = act(s, { type: 'place', cell: mv.put[0], digit: mv.put[1] });
  else for (const [cell, digit] of mv.cut) s = act(s, { type: 'erase', cell, digit });
  return tidy(s);
}

/** The puzzles of one part of `of`, dealt round so the parts take about as long as each other. */
export function playPart(part: number, of: number) {
  const all = ORDER.filter((t) => t !== S.NOTES).flatMap((t) =>
    pool(t, 'apply').map((_, idx) => ({ t, idx, name: `${IDS[t] ?? ''} ${String(idx + 1)}` })),
  );
  describe('Use it: a hint never takes back a right move, and the hints finish every puzzle', () => {
    it.each(all.filter((_, k) => k % of === part))(
      '$name',
      ({ t, idx }) => {
        withHints(open(t, idx));
        let s = open(t, idx);
        for (let k = 0; !s.done; k++) {
          expect(k, 'by hand it gets there').toBeLessThan(400);
          s = byHand(s);
          if (!s.done) keeps(act(s, { type: 'hint' }));
        }
        expect(s.mistakes).toBe(0);
      },
      30_000,
    );
  });
}
