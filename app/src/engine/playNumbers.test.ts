// @vitest-environment node
// Which puzzle a number means. A level had 40 puzzles, which came round from number 40; now it has 200. A game left
// open from before is still on its own puzzle, told by the numbers it was given (playPuzzle).
import { describe, expect, it } from 'vitest';
import {
  PLAY_KEYS,
  loadPlayLibrary,
  playPuzzle,
  readBoard,
  savePlay,
  solutions,
  spotSeed,
  startPlay,
  startedOver,
  symBoard,
  symmetry,
  type Board,
} from '.';
import { morePuzzles } from './level-puzzles';

const NUMBERS = Array.from({ length: 201 }, (_, s) => s);
const turned = (L: number, s: number, p: string) =>
  symBoard(symmetry(spotSeed(L + 1, s + 1, 4099)), readBoard(p), []).b;
/** A game left open on `given`: a few numbers put in. */
const played = (given: Board) => {
  const answer = solutions(given, 1)[0] ?? [];
  let left = 5;
  return given.map((d, i) => d || (left-- > 0 ? (answer[i] ?? 0) : 0));
};

describe.each(PLAY_KEYS.map((key, L) => [key, L] as const))('%s', (key, L) => {
  it('every number to 200, with no game, a game from each meaning, and one from neither', async () => {
    const first = (await loadPlayLibrary())[key],
      more = morePuzzles[key];
    for (const s of NUMBERS) {
      const name = `${key} ${String(s)}`;
      // what every version with 40 a level shows at this number
      const then = turned(L, s, first[s % 40]?.[0] ?? '');
      // then the new ones as they're written, then all of them round again, turned
      const all = 40 + more.length,
        k = s % all;
      const text = k < 40 ? first[k]?.[0] : more[k - 40]?.[0];
      const now = k >= 40 && s < all ? readBoard(text ?? '') : turned(L, s, text ?? '');
      expect((await playPuzzle(L, s)).given, name).toEqual(now);
      expect((await playPuzzle(L, s, played(now))).given, name + ', now').toEqual(now);
      expect((await playPuzzle(L, s, played(then))).given, name + ', then').toEqual(then);
      // neither: what the app did before, the old puzzle at this number
      expect((await playPuzzle(L, s, new Array<number>(81).fill(0))).given, name + ', neither').toEqual(then);
    }
  });

  it('a game from before opens as it was, and starting over keeps the puzzle', async () => {
    const then = turned(L, 45, (await loadPlayLibrary())[key][5]?.[0] ?? '');
    const game = await startPlay(L, 45);
    expect(game.given).not.toEqual(then);
    expect(game.held).toBeUndefined();
    expect(startedOver(game, 'coach')).toBeNull();

    const data = { ...game.data, b: played(then) };
    const old = await startPlay(L, 45, 'coach', undefined, { ...savePlay(game), data, elapsed: 9000 });
    expect([old.given, old.data.b, old.elapsed, old.held]).toEqual([then, data.b, 9000, true]);
    const blank = startedOver(old, 'free');
    expect([blank?.data.b, blank?.elapsed, blank?.mode]).toEqual([then, 0, 'free']);
    const again = await startPlay(L, 45, 'free', undefined, blank ?? undefined);
    expect([again.given, again.data.b]).toEqual([then, then]);
  });
});
