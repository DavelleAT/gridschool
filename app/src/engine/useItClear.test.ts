import { describe, expect, it } from 'vitest';
import {
  S,
  candidates,
  notesMultiTarget,
  revealUseItNotes,
  solveNextMove,
  saveUseIt,
  startUseIt,
  submitUseItNotes,
  updateUseIt,
  changedUseIt,
  values,
  type UseItBoard,
  type UseItNotes,
} from '.';

// The pad's Erase key in Use it (design review M3): it rubs out every note in the selected empty square
describe('Use it Erase key', () => {
  it('clears the notes of the selected empty square, and only that square', () => {
    const s = startUseIt(S.HIDDEN_SINGLE, 0) as UseItBoard;
    const i = s.m.findIndex((x, j) => x && !s.b[j]);
    expect(i).toBeGreaterThanOrEqual(0);
    const r = updateUseIt({ ...s, sel: i }, { type: 'clear', cell: i });
    expect(r.board.m[i]).toBe(0);
    expect(r.board.m.filter((_, j) => j !== i)).toEqual(s.m.filter((_, j) => j !== i));
    expect(r.board.mistakes).toBe(0);
  });
  it('does nothing to a placed digit or a finished puzzle', () => {
    const s = startUseIt(S.HIDDEN_SINGLE, 0) as UseItBoard;
    const i = s.b.findIndex((n) => n > 0);
    expect(updateUseIt(s, { type: 'clear', cell: i }).board.b[i]).toBe(s.b[i]);
  });
});

// A5: erase every note, press Hint once: the notes the squares started with come back, never the answers alone
describe('Use it: erased answer notes come back with the rest (A5)', () => {
  it('erasing every note then one Hint gives back each square’s starting notes, not its answer', () => {
    let s = startUseIt(S.XWING, 1) as UseItBoard;
    const start = s.m.slice();
    const blanks = s.b.flatMap((n, i) => (n ? [] : [i]));
    for (const i of blanks) s = updateUseIt({ ...s, sel: i }, { type: 'clear', cell: i }).board;
    expect(blanks.every((i) => s.m[i] === 0)).toBe(true);
    const r = updateUseIt(s, { type: 'hint' }).board;
    expect(r.hints).toBe(1);
    expect(r.msg?.text).toBe('You erased notes nothing rules out yet. They’re back now (outlined).');
    // each square gets back its starting notes that nothing rules out, its answer always among them (Codex #1)
    for (const i of blanks) {
      expect((r.m[i] ?? 0) & ~(start[i] ?? 0)).toBe(0);
      expect((r.m[i] ?? 0) & (1 << ((r.sol[i] ?? 1) - 1))).toBeTruthy();
    }
    // most squares get more than one note back, so copying them in isn't solving it
    const one = blanks.filter((i) => values(r.m[i] ?? 0).length === 1);
    expect(one.length).toBeLessThan(blanks.length / 2);
  });
});

// Codex #1: erasing one number everywhere and pressing Hint mustn't show which squares take that number. What comes
// back is every note nothing rules out yet, worked out from the board, never from the answers.
describe('Use it: Hint’s repair comes from the board, not the answers (Codex #1)', () => {
  it('erase the 1s everywhere, Hint: more than the answer squares come back, so nine passes can’t solve it', () => {
    let s = startUseIt(S.XWING, 1) as UseItBoard;
    const blanks = () => s.b.flatMap((n, i) => (n ? [] : [i]));
    // the answers this repair could give away: the squares it marks, if they were exactly the 1s
    let solvedByRepair = 0;
    for (let d = 1; d <= 9; d++) {
      for (const i of blanks())
        if ((s.m[i] ?? 0) & (1 << (d - 1)))
          s = updateUseIt({ ...s, sel: i }, { type: 'erase', cell: i, digit: d }).board;
      s = updateUseIt(s, { type: 'hint' }).board;
      const back = s.msg?.marks.miss ?? [];
      const answers = blanks().filter((i) => s.sol[i] === d);
      // the marked squares are never just the answer squares (when there's more than one place it could be)
      if (back.length && back.length === answers.length && back.every((i) => s.sol[i] === d)) solvedByRepair++;
      // the exploit: put the number in every square the repair marked
      for (const i of back) if (!s.b[i]) s = updateUseIt({ ...s, sel: i }, { type: 'place', cell: i, digit: d }).board;
    }
    expect(solvedByRepair).toBeLessThan(3);
    expect(s.done && s.counted).toBeFalsy();
    expect(s.mistakes).toBeGreaterThan(3);
  });
  it('a note a placed number or a pattern rules out stays erased; one nothing rules out comes back', () => {
    const s0 = startUseIt(S.XWING, 1) as UseItBoard;
    // the lesson's own move: its cuts are proven, so Hint leaves them erased and gives the move's hint
    let s = s0;
    const cut = solveNextMove(s0)?.cut ?? [];
    expect(cut.length).toBeGreaterThan(0);
    for (const [j, n] of cut) s = updateUseIt({ ...s, sel: j }, { type: 'erase', cell: j, digit: n }).board;
    const r = updateUseIt(s, { type: 'hint' }).board;
    expect(r.msg?.marks.miss ?? []).toEqual([]);
    for (const [j, n] of cut) expect((r.m[j] ?? 0) & (1 << (n - 1))).toBe(0);
    // a note that isn't the answer, but nothing rules out yet, comes back
    const j = s0.b.findIndex((n, i) => !n && values(s0.m[i] ?? 0).length > 2);
    const wrong = values(s0.m[j] ?? 0).find((n) => n !== s0.sol[j] && !cut.some(([a, b]) => a === j && b === n)) ?? 0;
    expect(wrong).toBeGreaterThan(0);
    s = updateUseIt({ ...s0, sel: j }, { type: 'erase', cell: j, digit: wrong }).board;
    const back = updateUseIt(s, { type: 'hint' }).board;
    expect(back.msg?.text).toBe('You erased a note nothing rules out yet. It’s back now (outlined).');
    expect(back.msg?.marks.miss).toEqual([j]);
    expect((back.m[j] ?? 0) & (1 << (wrong - 1))).toBeTruthy();
  });
});

// Codex #5: a box the player filled in right by hand stays theirs: Do it has nothing to write, so it changes nothing
describe('Notes Use it: Do it with nothing to fill doesn’t void the player’s box (Codex #5)', () => {
  it('every note right by hand, Do it: nothing changes, and Check counts', () => {
    const s = startUseIt(S.NOTES, 0) as UseItNotes;
    const fits = candidates(s.multi.x.b);
    const cellsOf = s.multi.cells ?? [];
    const own: UseItNotes = {
      ...s,
      multi: { ...s.multi, notesBy: Object.fromEntries(cellsOf.map((i) => [i, new Set(values(fits[i] ?? 0))])) },
    };
    expect(notesMultiTarget(own.multi)).toBe(-1);
    const after = revealUseItNotes(own);
    expect(after).toBe(own);
    expect(after.told).toBeUndefined();
    const r = submitUseItNotes(after, after.multi, {});
    expect(r.session.multi.state).toBe('right');
    expect(r.counts).toBe(true);
  });
});

// A6: Do it in the Notes Use it can fill the whole box; the box then doesn't count toward mastery
describe('Notes Use it: Do it gives feedback but no credit (A6)', () => {
  const fill = (s: UseItNotes) => {
    let x = s;
    for (let k = 0; k < 20 && notesMultiTarget(x.multi) >= 0; k++) x = revealUseItNotes(x);
    return x;
  };
  it('a box filled by Do it is right, says it doesn’t count, and records nothing; the flag survives a reload', () => {
    const s = startUseIt(S.NOTES, 0) as UseItNotes;
    const filled = fill(s);
    expect(filled.told).toBe(true);
    const kept = saveUseIt(filled);
    expect(kept).toMatchObject({ told: true });
    expect((startUseIt(S.NOTES, 0, kept ?? undefined) as UseItNotes).told).toBe(true);
    const r = submitUseItNotes(filled, filled.multi, {});
    expect(r.session.multi.state).toBe('right');
    expect(r.counts).toBe(false);
    expect(r.lesson).toEqual({});
    expect(r.session.multi.fb?.text).toMatch(/doesn’t count: Do it was used/);
  });
  it('the same box written by hand counts', () => {
    const s = startUseIt(S.NOTES, 0) as UseItNotes;
    const m = candidates(s.multi.x.b);
    const notesBy = Object.fromEntries((s.multi.cells ?? []).map((i) => [i, new Set(values(m[i] ?? 0))]));
    const r = submitUseItNotes(s, { ...s.multi, notesBy }, {});
    expect(r.counts).toBe(true);
    expect(r.lesson.applied).toBe(true);
  });
});

// A14 (owner Q5): the solve still counts, and the coach steps in when a placed number leaves notes out of date
describe('Use it: a nudge when notes go out of date (A14)', () => {
  it('placing a number that leaves notes behind outlines them and says they can go; erasing them clears it', () => {
    let s = startUseIt(S.ELIM, 0) as UseItBoard;
    // the first right number that leaves a note behind in its row, column or box
    const i = s.b.findIndex(
      (n, j) => !n && s.m.some((m, k) => k !== j && !s.b[k] && m & (1 << ((s.sol[j] ?? 1) - 1)) && sees(j, k)),
    );
    expect(i).toBeGreaterThanOrEqual(0);
    const d = s.sol[i] ?? 0;
    s = updateUseIt({ ...s, sel: i }, { type: 'place', cell: i, digit: d }).board;
    const stale = s.msg?.marks.stale ?? [];
    expect(stale.length).toBeGreaterThan(0);
    expect(s.msg?.text).toBe(stale.length === 1 ? `That ${String(d)} can go now.` : `Those ${String(d)}s can go now.`);
    expect(s.msg?.marks.key).toEqual([i]);
    const [j] = (stale[0] ?? '0:0').split(':').map(Number);
    s = updateUseIt({ ...s, sel: j ?? 0 }, { type: 'erase', cell: j ?? 0, digit: d }).board;
    expect(s.msg).toBeNull();
  });
  it('a number that leaves nothing behind says nothing', () => {
    let s = startUseIt(S.ELIM, 0) as UseItBoard;
    const i = s.b.findIndex(
      (n, j) => !n && !s.m.some((m, k) => k !== j && !s.b[k] && m & (1 << ((s.sol[j] ?? 1) - 1)) && sees(j, k)),
    );
    if (i < 0) return;
    s = updateUseIt({ ...s, sel: i }, { type: 'place', cell: i, digit: s.sol[i] ?? 0 }).board;
    expect(s.msg).toBeNull();
  });
});
const sees = (a: number, b: number) =>
  Math.floor(a / 9) === Math.floor(b / 9) ||
  a % 9 === b % 9 ||
  (Math.floor(a / 27) === Math.floor(b / 27) && Math.floor((a % 9) / 3) === Math.floor((b % 9) / 3));

// B16: Start over is there once anything changed, notes alone included
describe('Use it: Start over after notes alone (B16)', () => {
  it('a fresh board has nothing to start over; one erased note does', () => {
    const s = startUseIt(S.XWING, 1) as UseItBoard;
    expect(changedUseIt(s)).toBe(false);
    const i = s.m.findIndex((x, j) => x && !s.b[j]);
    const d = values(s.m[i] ?? 0)[0] ?? 1;
    const r = updateUseIt({ ...s, sel: i }, { type: 'erase', cell: i, digit: d }).board;
    expect(r.order).toHaveLength(0);
    expect(changedUseIt(r)).toBe(true);
    // and after a reload
    const kept = saveUseIt(r);
    expect(changedUseIt(startUseIt(S.XWING, 1, kept ?? undefined) as UseItBoard)).toBe(true);
  });
});
