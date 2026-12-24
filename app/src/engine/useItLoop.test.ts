import { describe, expect, it } from 'vitest';
import { S, encodeNotes, solveNextMove, values, type UseItBoard } from '.';
import { act, open, reload, tidy, withHints } from './useItPlays';

// Do it erased a note, and the next Hint said nothing ruled it out and put it back, round and round. A later number had
// broken up the pattern (a naked pair with one square filled in), so the board alone couldn't show it any more.
const stuck = [
  { name: 'Hidden Subsets 1', t: S.HIDDEN_SUBSET, idx: 0 },
  { name: 'Two-String Kite 5', t: S.KITE, idx: 4 },
  { name: 'XYZ-Wing 1', t: S.XYZWING, idx: 0 },
];
const doIt = (s: UseItBoard) => {
  const n = s.order.length;
  for (let k = 0; k < 12; k++) {
    s = act(s, { type: 'hint' });
    if (s.done || s.msg?.did) return s;
    expect(s.msg?.marks.miss, s.msg?.text).toBeUndefined();
  }
  throw new Error(`no move after ${String(n)} numbers`);
};

describe.each(stuck)('Use it: $name', ({ t, idx }) => {
  it('numbers placed by hand and notes erased with Do it: every step moves on, and it finishes', () => {
    let s = open(t, idx);
    for (let k = 0; !s.done; k++) {
      expect(k).toBeLessThan(400);
      const put = solveNextMove(s)?.put;
      s = put ? tidy(act(s, { type: 'place', cell: put[0], digit: put[1] })) : doIt(s);
    }
    expect(s.b).toEqual(s.sol);
    expect(s.mistakes).toBe(0);
  });
  it('closing the app after every move changes nothing', () => {
    withHints(open(t, idx), (s) => (s.msg?.did && !s.done ? reload(s) : s));
  });
  it('a puzzle saved before this was fixed gets through too', () => {
    let s = open(t, idx),
      back = 0;
    for (let k = 0; !s.done; k++) {
      expect(k).toBeLessThan(600);
      s = act(s, { type: 'hint' });
      if (s.msg?.marks.miss) back++;
      // the older save: no record of what was ruled out, half way through
      if (s.order.length === 12 && s.msg?.did) delete s.ruled;
    }
    expect(back).toBeLessThan(4);
  });
  it('a note erased by mistake still comes back, after Do it moves too', () => {
    let s = open(t, idx),
      tried = 0;
    while (!s.done && tried < 8) {
      s = doIt(s);
      if (s.done || s.msg?.did?.put) continue;
      // the square's own number: nothing can ever rule that out
      const i = s.b.findIndex((n, j) => !n && values(s.m[j] ?? 0).length > 1);
      const d = s.sol[i] ?? 0;
      const before = [...s.m];
      s = act(act(s, { type: 'erase', cell: i, digit: d }), { type: 'hint' });
      expect(s.msg?.text).toBe('You erased a note nothing rules out yet. It’s back now (outlined).');
      expect(s.msg?.marks.miss).toEqual([i]);
      expect(s.m).toEqual(before);
      tried++;
    }
    expect(tried).toBeGreaterThan(0);
  });
});

it('a saved record can never hold back a square’s own number', () => {
  const s = open(S.KITE, 4);
  const all = encodeNotes(
    s.b,
    s.b.map((n) => (n ? 0 : 511)),
  );
  const kept = { b: s.b.join(''), m: [], order: [], mistakes: 0, hints: 0, hint: 0, ruled: all };
  const r = act(open(S.KITE, 4, kept), { type: 'hint' });
  expect(r.sol.every((d, i) => r.b[i] || (r.m[i] ?? 0) & (1 << (d - 1)))).toBe(true);
});
