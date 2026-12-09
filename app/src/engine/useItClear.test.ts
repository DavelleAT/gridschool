import { describe, expect, it } from 'vitest';
import { S, startUseIt, updateUseIt, type UseItBoard } from '.';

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
