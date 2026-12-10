import { describe, expect, it } from 'vitest';
import { S, applyKey, pool, startUseIt, updateUseIt, useItSubline, type UseItBoard } from '../../engine';
import { keepUseIt, openUseItIndex, practicedMove, restoreUseIt, travelUseIt } from './useItSave';

const T = S.NAKED_SINGLE;

function solveByCoach(s: UseItBoard): UseItBoard {
  let b = s;
  for (let k = 0; k < 400 && !b.done; k++) b = updateUseIt(b, { type: 'hint' }).board;
  return b;
}

/** Every empty square filled with its answer, by hand (no hints). */
function solveByHand(s: UseItBoard): UseItBoard {
  let b = s;
  for (const [i, d] of s.sol.entries())
    if (!b.done && !b.b[i]) b = updateUseIt({ ...b, sel: i }, { type: 'place', cell: i, digit: d }).board;
  return b;
}

/** A wrong digit in the first empty square: the k-th one tried there (the same one again counts once, T11). */
function wrongDigit(s: UseItBoard, k = 0): UseItBoard {
  const i = s.b.findIndex((n) => n === 0);
  const d = (((s.sol[i] ?? 1) + k) % 9) + 1;
  return updateUseIt({ ...s, sel: i }, { type: 'place', cell: i, digit: d }).board;
}

describe('Use it between visits', () => {
  it('A5: a solved puzzle comes back solved, with its result', () => {
    const solved = solveByHand(startUseIt(T, 0) as UseItBoard);
    expect(solved.done).toBe(true);
    const back = restoreUseIt(T, 0, keepUseIt(solved)) as UseItBoard;
    expect(back.done).toBe(true);
    expect(back.counted).toBe(true);
    expect(back.hints).toBe(solved.hints);
    expect(back.b).toEqual(solved.b);
  });

  it('A5: a solve with too many wrong digits comes back as not counted', () => {
    let s = startUseIt(T, 0) as UseItBoard;
    for (let k = 0; k < 4; k++) s = wrongDigit(s, k);
    expect(s.mistakes).toBe(4);
    const back = restoreUseIt(T, 0, keepUseIt(solveByCoach(s))) as UseItBoard;
    expect(back.done).toBe(true);
    expect(back.counted).toBe(false);
  });

  it('A5: Use it reopens on the solved puzzle while its card is kept, else on the next unsolved one', () => {
    const p0 = pool(T, 'apply')[0];
    if (!p0) throw new Error('no puzzle');
    const L = {
      stage: 'apply' as const,
      step: 0,
      attempts: [],
      mastered: false,
      applied: true,
      passed: false,
      seen: true,
      recent: [],
      applyIdx: 0,
      applyDone: [applyKey(p0)],
    };
    const solved = keepUseIt(solveByCoach(startUseIt(T, 0) as UseItBoard));
    expect(openUseItIndex(T, L, (k) => (k === 0 ? solved : undefined))).toBe(0);
    expect(openUseItIndex(T, L, () => undefined)).not.toBe(0);
  });

  it('review2 #2: the same wrong number in the same square after a reload counts once', () => {
    const once = wrongDigit(startUseIt(T, 0) as UseItBoard);
    expect(once.mistakes).toBe(1);
    const back = restoreUseIt(T, 0, keepUseIt(once)) as UseItBoard;
    expect(back.mistakes).toBe(1);
    expect(wrongDigit(back).mistakes).toBe(1);
    expect(wrongDigit(back, 1).mistakes).toBe(2);
  });

  it('A11: Notes on (erasing notes) comes back on', () => {
    const s = { ...(startUseIt(T, 0) as UseItBoard), mode: 'erase' as const };
    expect((restoreUseIt(T, 0, keepUseIt(s)) as UseItBoard).mode).toBe('erase');
    const off = { ...s, mode: 'place' as const };
    expect((restoreUseIt(T, 0, keepUseIt(off)) as UseItBoard).mode).toBe('place');
  });

  it('A10: a digit placed or a wrong digit counts as practice; looking at a hint does not', () => {
    const s = startUseIt(T, 0) as UseItBoard;
    const look = updateUseIt(s, { type: 'hint' }).board;
    expect(practicedMove(s, look)).toBe(false);
    expect(practicedMove(s, wrongDigit(s))).toBe(true);
    let b = s;
    while (b.order.length === 0) b = updateUseIt(b, { type: 'hint' }).board;
    expect(practicedMove(s, b)).toBe(true);
  });
});

describe('what counts in Use it (T10, owner: Hint and Where? count; Show me and Do it don’t)', () => {
  const hint = (s: UseItBoard): UseItBoard => updateUseIt(s, { type: 'hint' }).board;
  it('Hint and Where?, then solved by hand: it counts', () => {
    const s = solveByHand(hint(hint(startUseIt(T, 0) as UseItBoard)));
    expect(s.done).toBe(true);
    expect(s.told).toBeUndefined();
    expect(s.counted).toBe(true);
  });

  it('Show me once: it doesn’t count, the card says why, and a reload keeps it', () => {
    const shown = hint(hint(hint(startUseIt(T, 0) as UseItBoard)));
    expect(shown.told).toBe(true);
    const back = restoreUseIt(T, 0, keepUseIt(shown)) as UseItBoard;
    expect(back.told).toBe(true);
    const s = solveByHand(back);
    expect(s.counted).toBe(false);
    expect(useItSubline(T, s, {})).toBe('It doesn’t count: Show me or Do it was used. Hint and Where? are fine.');
    const kept = restoreUseIt(T, 0, keepUseIt(s)) as UseItBoard;
    expect(kept.done && kept.counted).toBe(false);
  });

  it('Do it all the way: it doesn’t count', () => {
    expect(solveByCoach(startUseIt(T, 0) as UseItBoard).counted).toBe(false);
  });

  it('review2 #1: Scanning: a number placed, Show me, then Undo to before it, then solved by hand: still doesn’t count, after a reload too', () => {
    const start = startUseIt(S.SCAN, 0) as UseItBoard;
    const i = start.b.findIndex((n) => n === 0);
    const placed = updateUseIt({ ...start, sel: i }, { type: 'place', cell: i, digit: start.sol[i] ?? 0 }).board;
    let shown = placed;
    for (let k = 0; k < 10 && !shown.told; k++) shown = hint(shown);
    expect(shown.told).toBe(true);
    expect(shown.order.length).toBe(1);
    const undone = travelUseIt(shown, start);
    expect(undone.told).toBe(true);
    const redone = travelUseIt(undone, placed);
    expect(redone.told).toBe(true);
    const back = restoreUseIt(S.SCAN, 0, keepUseIt(undone)) as UseItBoard;
    expect(back.told).toBe(true);
    const s = solveByHand(back);
    expect(s.done).toBe(true);
    expect(s.counted).toBe(false);
    expect(solveByHand(undone).counted).toBe(false);
  });

  it('review2 #1: Do it, then Undo the move it made: still doesn’t count', () => {
    const start = startUseIt(S.SCAN, 0) as UseItBoard;
    let b = start;
    while (b.order.length === 0) b = hint(b);
    expect(b.told).toBe(true);
    const undone = travelUseIt(b, start);
    expect(undone.told).toBe(true);
    expect(solveByHand(undone).counted).toBe(false);
  });
});
