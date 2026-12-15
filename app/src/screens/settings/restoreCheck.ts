// What Restore checks with the engine before it offers a code (Codex R1 #8): the save module reads a code's open Play
// puzzles field by field, but only the engine knows each puzzle's givens. A board that doesn't keep them is one Play
// would throw away when it opens it, so the code is refused instead of restoring as a success that loses the game.
import { playPuzzle } from '../../engine';
import { readPlayGame, type RestoreVerify } from '../../save';

export const gamesOpen: RestoreVerify = async (pending) => {
  for (let L = 0; L < pending.play.cur.length; L++) {
    const n = pending.play.cur[L] ?? -1;
    const game = readPlayGame(pending, L);
    if (n < 0 || !game) continue;
    const { given } = await playPuzzle(L, n);
    if (!game.data.b.every((v, i) => !given[i] || v === given[i])) return false;
  }
  return true;
};
