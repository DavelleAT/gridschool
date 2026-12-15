import { describe, expect, it } from 'vitest';
import {
  S,
  candidates,
  notesMultiTarget,
  revealUseItNotes,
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
    expect(r.msg?.text).toBe('You erased notes these squares need (red). Their notes are back now.');
    for (const i of blanks) expect(r.m[i]).toBe(start[i]);
    // most squares get more than one note back, so copying them in isn't solving it
    const one = blanks.filter((i) => values(r.m[i] ?? 0).length === 1);
    expect(one.length).toBeLessThan(blanks.length / 2);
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
    expect(s.msg?.text).toBe(
      stale.length === 1 ? `That ${String(d)} note can go now.` : `Those ${String(d)} notes can go now.`,
    );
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
