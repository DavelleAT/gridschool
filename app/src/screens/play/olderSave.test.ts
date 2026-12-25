// @vitest-environment node
// A real save from when a level had 40 puzzles, with puzzle 45 half done at each level: it opens unchanged, in Play, in
// its backup code and in a restore, though number 45 now means another puzzle.
import { describe, expect, it } from 'vitest';
import {
  PLAY_KEYS,
  loadPlayLibrary,
  playPuzzle,
  readBoard,
  spotSeed,
  startPlay,
  symBoard,
  symmetry,
} from '../../engine';
import { SaveStore, memoryAdapter, readPlayGame, type SaveV1 } from '../../save';
import { makeBackupCode } from '../../save/backup';
import { parseSave } from '../../save/model';
import { restoreOpens } from '../settings/restoreCheck';
import { CODE, SAVE_TEXT } from './__tests__/da45b8bSave';
import { fromSave } from './model';

const older = (): SaveV1 => {
  const r = parseSave(SAVE_TEXT);
  if (r.kind !== 'ok') throw new Error(r.kind);
  return r.save;
};
/** Puzzle 45 as da45b8b made it: the 40 come round, turned and renumbered for this number. */
const then = async (L: number) => {
  const p = (await loadPlayLibrary())[PLAY_KEYS[L] ?? 'easy'][45 % 40]?.[0] ?? '';
  return symBoard(symmetry(spotSeed(L + 1, 46, 4099)), readBoard(p), []).b;
};
const restored = async (code: string) => {
  const r = await new SaveStore({ adapter: memoryAdapter() }).checkRestore(code, 'home', restoreOpens);
  if (!r.ok) throw new Error(r.message);
  return r.pending;
};

async function opensAsItWas(s: SaveV1) {
  const was = older();
  expect(s.play.cur).toEqual([45, 45, 45, 45]);
  for (const L of [0, 1, 2, 3]) {
    const saved = readPlayGame(s, L),
      before = readPlayGame(was, L);
    if (!saved || !before) throw new Error(`no game at level ${String(L)}`);
    const g = await startPlay(L, 45, saved.mode, undefined, fromSave(saved));
    const given = await then(L);
    expect(g.given).toEqual(given);
    expect(g.data).toEqual(before.data);
    expect([g.elapsed, g.mode, g.held]).toEqual([before.elapsed, before.mode, true]);
    expect(g.data.b.filter((d, i) => d && !given[i]).length).toBeGreaterThanOrEqual(3);
    // the number by itself now opens a new puzzle, so it's the saved board that holds it
    expect((await playPuzzle(L, 45)).given).not.toEqual(given);
  }
}

describe('a save from when a level had 40 puzzles', () => {
  it('opens its four half-done puzzles unchanged', async () => {
    await opensAsItWas(older());
  });
  it('restores from the code it made', async () => {
    await opensAsItWas(await restored(CODE));
  });
  it('restores from a code this version makes of it', async () => {
    await opensAsItWas(await restored(await makeBackupCode(older())));
  });
});
