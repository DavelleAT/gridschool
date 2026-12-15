// Restore checks an open Play puzzle against its puzzle's givens before anything is replaced (Codex R1 #8): a board
// Play would throw away when it opens it refuses the code instead of restoring as a success that loses the game.
import { describe, expect, it } from 'vitest';
import { playPuzzle, startPlay } from '../../engine';
import { SaveStore, memoryAdapter, playGameKey, readPlayGame, type SaveV1 } from '../../save';
import { makeBackupCode } from '../../save/backup';
import { freshSave } from '../../save/model';
import { gamesOpen } from './restoreCheck';

const noNotes = () => Array.from({ length: 81 }, () => 0);
function withGame(b: number[]): SaveV1 {
  const s = freshSave();
  const game = {
    data: {
      b,
      notes: noNotes(),
      corner: noNotes(),
      center: noNotes(),
      removed: noNotes(),
      proven: noNotes(),
      mistakes: 0,
      log: [],
      hints: [],
      last: null,
      reasons: {},
    },
    undo: [],
    redo: [],
    noteMode: false,
    markMode: null,
    lastMark: 'center',
    elapsed: 5,
    uses: null,
    mode: 'coach',
    paused: false,
    hint: 0,
  };
  return { ...s, play: { ...s.play, n: [1, 0, 0, 0], cur: [0, -1, -1, -1], games: { [playGameKey(0, 0)]: game } } };
}

describe('Restore checks open Play puzzles against their givens (Codex R1 #8)', () => {
  it('a board that doesn’t fit its puzzle (81 zeros) is refused before anything changes', async () => {
    const store = new SaveStore({ adapter: memoryAdapter() });
    const r = await store.checkRestore(await makeBackupCode(withGame(noNotes())), 'home', gamesOpen);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.message).toBe('That code didn’t work. Copy the whole thing, starting with GS.');
  });

  it('a board that fits comes over, and Play opens it as it was', async () => {
    const { given } = await playPuzzle(0, 0);
    const b = [...given];
    const empty = b.indexOf(0);
    b[empty] = 7;
    const store = new SaveStore({ adapter: memoryAdapter() });
    const r = await store.checkRestore(await makeBackupCode(withGame(b)), 'home', gamesOpen);
    if (!r.ok) throw new Error(r.message);
    const saved = readPlayGame(r.pending, 0);
    if (!saved) throw new Error('no game');
    const g = await startPlay(0, 0, 'coach', undefined, saved as never);
    expect(g.data.b[empty]).toBe(7);
    expect(g.elapsed).toBe(5);
  });
});
