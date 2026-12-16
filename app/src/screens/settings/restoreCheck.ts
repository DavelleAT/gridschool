// What Restore checks with the engine before it offers a code (Codex R1 #8): the save module reads a code's open Play
// puzzles field by field, but only the engine knows each puzzle's givens. A board that doesn't keep them is one Play
// would throw away when it opens it, so the code is refused instead of restoring as a success that loses the game.
import { applySessionKey, playPuzzle, pool, resumesUseIt, tIndex } from '../../engine';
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

const USE_IT = /^apply:([a-z]+):/;

/**
 * Each Use it board in what the restore would leave: for a puzzle the lesson has, in the kind of session that skill
 * saves, and one the lesson resumes as it was (Codex re-review #8). One the lesson would quietly start fresh, losing
 * its hints and the coach flag, refuses the code instead of being counted as in progress.
 */
export const lessonsOpen: RestoreVerify = (pending) => {
  for (const [k, saved] of Object.entries(pending.learn.sessions)) {
    const m = USE_IT.exec(k);
    if (!m) continue;
    const t = tIndex(m[1] ?? '');
    if (t < 0) return Promise.resolve(false);
    const idx = pool(t as never, 'apply').findIndex((p) => applySessionKey(t as never, p) === k);
    if (idx < 0 || !resumesUseIt(t as never, idx, saved)) return Promise.resolve(false);
  }
  return Promise.resolve(true);
};

/** Everything Restore checks with the engine before it offers a code: the open Play puzzles and the Use it boards. */
export const restoreOpens: RestoreVerify = async (pending) =>
  (await gamesOpen(pending)) && (await lessonsOpen(pending));
