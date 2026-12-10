import { describe, expect, it } from 'vitest';
import { S, hintName, playEnter, playHint, playHintsGiven, playStuckOn, startPlay, type PlayGame } from '../../engine';
import { repairBoard } from '../../save/model';
import { quietMistakeHint, wrongSquares } from './model';

const prefs = { auto: false, marks: false };

async function withWrongDigit() {
  const g = await startPlay(0, 0, 'coach', prefs);
  const i = g.given.findIndex((n) => !n);
  const wrong = ((g.solution[i] ?? 1) % 9) + 1;
  return playEnter({ ...g, selected: i, paused: false }, wrong, prefs, 0);
}

describe('the coach and Show mistakes (audit A6)', () => {
  it('mistakes hidden: the hint says a digit is wrong without painting it', async () => {
    const g = await withWrongDigit();
    const raw = playHint(g, prefs, 0);
    expect(raw.marks.bad?.length).toBe(1);
    const quiet = quietMistakeHint(raw, false);
    expect(quiet.marks.bad).toBeUndefined();
    expect(quiet.message).not.toContain('(red)');
    expect(quiet.message).toMatch(/isn’t right/);
    expect(wrongSquares(quiet, false).size).toBe(wrongSquares(g, false).size);
  });
  it('mistakes shown: the hint is the engine’s', async () => {
    const raw = playHint(await withWrongDigit(), prefs, 0);
    expect(quietMistakeHint(raw, true)).toBe(raw);
  });
});

describe('the Solved card’s hints and practice (P2, P5)', () => {
  const withHints = (hints: PlayGame['data']['hints']) =>
    startPlay(0, 0, 'coach', prefs).then((g) => {
      g.data.hints = hints;
      return g;
    });
  it('names each hinted technique once, in order; only Hint presses count, not their later rungs', async () => {
    const g = await withHints([
      { t: S.POINTING, tier: 1, n: 2 },
      { t: S.POINTING, tier: 2, n: 2 },
      { t: S.NAKED_SUBSET, tier: 1, n: 2 },
      { t: S.POINTING, tier: 1, n: 2 },
      { t: S.SCAN, tier: 1 },
    ]);
    expect(playHintsGiven(g).map((h) => h.name)).toEqual(['pointing pair', 'naked pair', 'scanning']);
    expect(hintName(S.NAKED_SINGLE)).toBe('naked single');
    expect(hintName(S.XWING)).toBe('X-Wing');
  });
  it('practice goes to the hardest technique hinted, and nothing without hints', async () => {
    expect(
      playStuckOn(
        await withHints([
          { t: S.NAKED_SUBSET, tier: 1, n: 2 },
          { t: S.SCAN, tier: 1 },
        ]),
      ),
    ).toBe(S.NAKED_SUBSET);
    expect(playStuckOn(await withHints([]))).toBeNull();
  });
  it('a Hint press keeps a pair’s size so its name is right', async () => {
    let g = await startPlay(0, 0, 'coach', prefs);
    g = playHint({ ...g, paused: false }, prefs, 0);
    expect(g.data.hints).toHaveLength(1);
    expect(playHintsGiven(g)).toHaveLength(1);
  });
});

describe('the best before a solve, kept with the puzzle (P3)', () => {
  const board = (was: unknown) => ({ b: Array.from({ length: 81 }, () => 0), was });
  it('a time or null stays; anything else goes', () => {
    expect(repairBoard(board(303))?.was).toBe(303);
    expect(repairBoard(board(null))?.was).toBeNull();
    expect(repairBoard(board('5:03'))).not.toHaveProperty('was');
    expect(repairBoard(board(-1))).not.toHaveProperty('was');
  });
});
