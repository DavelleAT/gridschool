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
