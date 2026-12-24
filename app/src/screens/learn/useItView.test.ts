// Use it's words match the board under them, for every puzzle of every skill: each hint from the first to Do it, what it
// says about old notes and notes rubbed out, and a wrong number.
import { describe, expect, it } from 'vitest';
import {
  IDS,
  ORDER,
  S,
  bit,
  peers,
  pool,
  startUseIt,
  updateUseIt,
  values,
  type Technique,
  type UseItAction,
  type UseItBoard,
} from '../../engine';
import { missing } from '../boardWords';
import { triedNumber, puzzleBoard, puzzleHint, puzzleWords } from './useItView';

const boards = ORDER.flatMap((t) =>
  pool(t, 'apply').flatMap((_, i) => {
    const s = startUseIt(t, i);
    return 'b' in s ? [s] : [];
  }),
);
const skills = [...new Set(boards.map((s) => s.t))];
const step = (s: UseItBoard, a: UseItAction) => updateUseIt(s, a).board;

/** What the words name that the board doesn't show. */
function check(s: UseItBoard, wrongs: Set<string>) {
  const text = puzzleWords(s, {});
  const v = puzzleBoard(s);
  for (const w of missing(text, puzzleHint(s), v.wrong?.size ?? 0)) wrongs.add(`${IDS[s.t] ?? ''}, ${w}: ${text}`);
}

/** The puzzle played by the coach, or as far as it goes (three puzzles never get there: Hint puts back a note its own Do it
 *  took; the live app does too). By hand, the old notes are left for it to talk about. */
function play(first: UseItBoard, byHand: boolean, wrongs: Set<string>) {
  let s = first;
  for (let k = 0; k < 220 && !s.done; k++) {
    s = step(s, { type: 'hint' });
    check(s, wrongs);
    const { shown, hint, msg } = s;
    if (msg?.marks.stale)
      for (const id of msg.marks.stale) {
        const [cell = 0, digit = 0] = id.split(':').map(Number);
        s = step(s, { type: 'erase', cell, digit });
      }
    else if (byHand && hint === 3 && shown?.put) {
      s = step(s, { type: 'place', cell: shown.put[0], digit: shown.put[1] });
      check(s, wrongs);
    }
  }
}

describe('Use it names only what the board shows', () => {
  it.each(skills.map((t) => [IDS[t] ?? '', t] as [string, Technique]))('%s', { timeout: 30_000 }, (_, t) => {
    const wrongs = new Set<string>();
    boards
      .filter((x) => x.t === t)
      .slice(0, 2)
      .forEach((s, k) => {
        play(s, k % 2 === 1, wrongs);
      });
    expect([...wrongs]).toEqual([]);
  });

  it('a note rubbed out too soon comes back, outlined', () => {
    for (const s0 of boards.filter((x) => x.t !== S.SCAN)) {
      const cell = s0.b.findIndex((v, i) => !v && !!(s0.m[i] ?? 0));
      const s = step(step(s0, { type: 'erase', cell, digit: s0.sol[cell] ?? 0 }), { type: 'hint' });
      expect(s.msg?.text).toMatch(/back now \(outlined\)/);
      expect(puzzleHint(s)?.marks[cell]).toEqual(['ring']);
      expect(missing(puzzleWords(s, {}), puzzleHint(s))).toEqual([]);
    }
  });
});

describe('a wrong number (D1)', () => {
  const s0 = startUseIt(S.SCAN, 0) as UseItBoard;
  const cell = s0.b.findIndex((v, k) => !v && (peers[k] ?? []).some((j) => s0.b[j] && s0.b[j] !== s0.sol[k]));
  const cause = (peers[cell] ?? []).find((j) => s0.b[j] && s0.b[j] !== s0.sol[cell]) ?? -1;
  const digit = s0.b[cause] ?? 0;
  const tried = step({ ...s0, sel: cell }, { type: 'place', cell, digit });

  it('is shown struck in its square, with the numbers it repeats looking at it', () => {
    const v = puzzleBoard(tried);
    expect(v.values[cell]).toBe(digit);
    expect([...(v.wrong ?? [])]).toEqual([cell]);
    expect(v.clash?.at).toBe(cell);
    expect(v.clash?.by).toContain(cause);
    // the engine keeps the square empty
    expect(tried.b[cell]).toBe(0);
  });
  it('is gone once its square is left, or the right number is in', () => {
    expect(triedNumber({ ...tried, sel: (cell + 1) % 81 })).toBeNull();
    expect(triedNumber(step(tried, { type: 'place', cell, digit: s0.sol[cell] ?? 0 }))).toBeNull();
  });
  it('says what the limit does: on the first mistake, on the one that passes it, and after', () => {
    expect(puzzleWords(tried, {})).toMatch(/A 4th mistake and this one won’t count\.$/);
    let s = tried;
    for (let d = 1; s.mistakes < 4; d++)
      if (d !== s.sol[cell] && d !== digit) {
        s = { ...step(s, { type: 'place', cell, digit: d }), sel: cell };
        if (s.mistakes < 4) expect(puzzleWords(s, {})).not.toMatch(/count/);
      }
    expect(puzzleWords(s, {})).toMatch(/^That’s 4 mistakes, so this one won’t count\./);
    expect(puzzleWords({ ...s, msg: null }, {})).toBe(
      'More than 3 mistakes, so this one won’t count. You can still finish it.',
    );
  });
  it('that was still in the notes: the old notes are crossed out', () => {
    let found = 0;
    for (const b of boards.filter((x) => x.t !== S.SCAN)) {
      // place a number, leave its notes, then try it where it no longer goes
      const at = b.b.findIndex(
        (v, i) => !v && (peers[i] ?? []).some((j) => !b.b[j] && (b.m[j] ?? 0) & bit(b.sol[i] ?? 0)),
      );
      if (at < 0) continue;
      const d = b.sol[at] ?? 0;
      const s = step(b, { type: 'place', cell: at, digit: d });
      const old = (peers[at] ?? []).find((j) => !s.b[j] && values(s.m[j] ?? 0).includes(d));
      if (old === undefined) continue;
      found++;
      const bad = step({ ...s, sel: old }, { type: 'place', cell: old, digit: d });
      expect(bad.msg?.text).toMatch(/crossed out/);
      expect(missing(puzzleWords(bad, {}), puzzleHint(bad))).toEqual([]);
    }
    expect(found).toBeGreaterThan(3);
  });
});
