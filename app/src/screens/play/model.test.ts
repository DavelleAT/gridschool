import { describe, expect, it } from 'vitest';
import { playEnter, playHint, startPlay } from '../../engine';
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
