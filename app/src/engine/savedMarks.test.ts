// @vitest-environment node
// What the coach has ruled out is kept in the save. A damaged mark there can rule out a right number, and the coach would
// go on to put in a wrong one: on every kind of puzzle, opening it drops such a mark, and keeps the rest.
import { describe, expect, it } from 'vitest';
import {
  S,
  bit,
  playHint,
  playPuzzle,
  readBoard,
  readExtraGiven,
  savePlay,
  skillPuzzle,
  startExtraPlay,
  startPlay,
  startSkillPlay,
  type PlayGame,
  type SavedPlay,
} from '.';

const prefs = { auto: true, marks: false };
const INKALA = '800000000003600000070090200050007000000045700000100030001000068008500010090000400';

const kinds: [string, (saved?: SavedPlay) => PlayGame | Promise<PlayGame>][] = [
  ['a level’s', (saved) => startPlay(0, 0, 'coach', prefs, saved)],
  ['a skill’s', async (saved) => startSkillPlay(S.XWING, await skillPuzzle(S.XWING, 0), 'coach', prefs, saved)],
  [
    'one from elsewhere',
    (saved) => {
      const puzzle = readExtraGiven(INKALA);
      if (!puzzle) throw new Error('not a puzzle');
      return startExtraPlay('x', puzzle, 'coach', prefs, saved);
    },
  ],
];

describe.each(kinds)('%s puzzle', (_, open) => {
  it('a mark that rules out a right number goes, in the steps back too; the others stay', async () => {
    const g = await open();
    const { solution } = g;
    const saved = savePlay(g);
    const hurt = structuredClone(saved.data);
    const wrongToo = (i: number) => bit(((solution[i] ?? 0) % 9) + 1);
    for (const i of g.given.keys()) {
      hurt.removed[i] = bit(solution[i] ?? 0) | wrongToo(i);
      hurt.proven[i] = bit(solution[i] ?? 0) | wrongToo(i);
    }
    const back = await open({ ...saved, data: hurt, undo: [hurt], redo: [hurt], hint: 2 });
    for (const d of [back.data, back.undo[0], back.redo[0]])
      for (const k of ['removed', 'proven'] as const) expect(d?.[k], k).toEqual(solution.map((__, i) => wrongToo(i)));
  });
});

it('the coach never puts in a wrong number after one square’s mark is damaged', async () => {
  const boards = [INKALA, (await playPuzzle(3, 0)).given.join('')];
  for (const text of boards) {
    const puzzle = readExtraGiven(text);
    if (!puzzle) throw new Error('not a puzzle');
    const saved = savePlay(startExtraPlay('x', puzzle, 'coach', prefs));
    for (const [i, n] of readBoard(text).entries()) {
      if (n) continue;
      const data = structuredClone(saved.data);
      data.removed[i] = bit(puzzle.solution[i] ?? 0);
      let g = startExtraPlay('x', puzzle, 'coach', prefs, { ...saved, data });
      for (let k = 0; k < 4; k++) g = playHint(g, prefs, 1);
      expect(
        g.data.b.every((d, j) => !d || d === puzzle.solution[j]),
        `${String(i)}: ${g.data.b.join('')}`,
      ).toBe(true);
    }
  }
});
