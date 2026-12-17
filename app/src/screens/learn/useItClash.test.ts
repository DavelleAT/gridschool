import { describe, expect, it } from 'vitest';
import { S, peers, startUseIt, updateUseIt, type UseItBoard } from '../../engine';
import { triedClash } from './useItClash';

// D1: a wrong number in Use it shows as Play shows a clash, while its square is still selected
describe('Use it: a wrong number shows its clash (D1)', () => {
  it('the number tried and the one it repeats; gone once the square is left or the number is right', () => {
    const s0 = startUseIt(S.SCAN, 0) as UseItBoard;
    const i = s0.b.findIndex((v, k) => !v && (peers[k] ?? []).some((j) => s0.b[j] && s0.b[j] !== s0.sol[k]));
    const cause = (peers[i] ?? []).find((j) => s0.b[j] && s0.b[j] !== s0.sol[i]) ?? -1;
    const d = s0.b[cause] ?? 0;
    const tried = { ...updateUseIt({ ...s0, sel: i }, { type: 'place', cell: i, digit: d }).board, sel: i };
    expect(tried.mistakes).toBe(1);
    const [hit] = triedClash(tried);
    expect(hit?.[1]).toBe(i);
    expect(tried.b[hit?.[0] ?? -1]).toBe(d);
    // the square left: nothing shows
    expect(triedClash({ ...tried, sel: (i + 1) % 81 })).toEqual([]);
    // the right number: nothing shows
    const right = updateUseIt(tried, { type: 'place', cell: i, digit: s0.sol[i] ?? 0 }).board;
    expect(triedClash(right)).toEqual([]);
  });
});
