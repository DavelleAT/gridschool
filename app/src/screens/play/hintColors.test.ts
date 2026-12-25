// The words of a hint match the board under it: a hint never names a color, a shape or a line that isn't there. Real
// puzzles, played by the coach from the first hint to the last, until every skill has given one.
import { describe, expect, it } from 'vitest';
import { T, playHint, playPuzzle, playWhy, startPlay, type PlayGame, type Technique } from '../../engine';
import { missing } from '../boardWords';
import { hintView } from './hintView';
import { wrongSquares } from './model';

/** Every hint of a puzzle, all three rungs, then Do it; and the reason under each number the coach puts in. */
async function play(L: number, n: number, learned: Technique[] | undefined, seen: Set<Technique>, wrongs: string[]) {
  const prefs = { auto: false, marks: false, ...(learned ? { learned } : {}) };
  let g: PlayGame = { ...(await startPlay(L, n, 'coach', prefs)), paused: false };
  for (let k = 0; k < 400 && !g.data.finished; k++) {
    for (const rung of [1, 2, 3]) {
      g = playHint(g, prefs, k);
      expect(g.hint).toBe(rung);
      const v = hintView(g);
      expect(v, 'every hint shows something').not.toBeNull();
      for (const w of missing(g.message, v)) wrongs.push(`${w}: ${g.message}`);
      // Coloring says which set loses the number: that's the set whose notes are crossed out
      const set = /from every (?:green (circle)|pink (diamond))/.exec(g.message);
      if (set)
        for (const [i] of g.shown?.cut ?? [])
          if (!v?.marks[i]?.includes((set[1] ?? set[2]) as 'circle' | 'diamond'))
            wrongs.push('wrong set: ' + g.message);
    }
    if (g.shown) seen.add(g.shown.t);
    const at = g.shown?.put?.[0];
    g = playHint(g, prefs, k);
    // no marks are up while "Why is this number here?" is read
    if (at !== undefined && !g.data.finished) {
      const why = playWhy({ ...g, selected: at }, prefs)?.text ?? '';
      for (const w of missing(why, hintView(g))) wrongs.push(`${w}: ${why}`);
    }
  }
}

/** Every skill the Play puzzles use, and a few puzzles that use them all between them. */
async function puzzles(): Promise<{ list: [number, number][]; skills: Set<Technique> }> {
  const skills = new Set<Technique>();
  const list: [number, number][] = [];
  for (const L of [0, 1, 2, 3])
    for (let n = 0; n < 60; n++) {
      const adds = Object.keys((await playPuzzle(L, n)).uses)
        .map((t) => Number(t) as Technique)
        .filter((t) => !skills.has(t));
      adds.forEach((t) => skills.add(t));
      if (adds.length) list.push([L, n]);
    }
  return { list, skills };
}

describe('hints name only what the board shows', () => {
  it.each([
    ['skills learned', undefined],
    ['no skill learned yet', []],
  ] as const)('%s', { timeout: 120_000 }, async (_, learned) => {
    const seen = new Set<Technique>();
    const wrongs: string[] = [];
    const { list, skills } = await puzzles();
    for (const [L, n] of list) await play(L, n, learned && [...learned], seen, wrongs);
    expect([...new Set(wrongs)]).toEqual([]);
    const never = [...skills].filter((t) => !seen.has(t)).map((t) => T[t]?.name);
    expect(never).toEqual([]);
  });
  it('a wrong number is said to be wrong, and is shown so; nothing says it’s crossed out', async () => {
    const prefs = { auto: false, marks: false };
    const g = { ...(await startPlay(0, 0, 'coach', prefs)), paused: false };
    const i = g.given.findIndex((v) => !v);
    g.data.b[i] = ((g.solution[i] ?? 1) % 9) + 1;
    const told = playHint(g, prefs, 0);
    expect(told.message).toBe('One of your numbers isn’t right. Fix it and the coach can help again.');
    expect(missing(told.message, hintView(told), wrongSquares(told, false).size)).toEqual([]);
  });
  it('the check itself fails on a color that isn’t there', () => {
    expect(missing('Look at the red square.', null)).toEqual(['red']);
    expect(missing('The green circles (outlined).', null)).toEqual(['green', 'circle', 'outlined']);
    // a wrong number isn't crossed out, only a note is; and words about one need one on the board
    expect(missing('Two of your numbers aren’t right (crossed out).', null, 2)).toEqual(['crossed out']);
    expect(missing('One of your numbers isn’t right.', null, 1)).toEqual([]);
    expect(missing('One of your numbers isn’t right.', null)).toEqual(['wrong number']);
  });
});
