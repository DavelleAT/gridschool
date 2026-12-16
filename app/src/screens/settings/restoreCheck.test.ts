// Restore checks an open Play puzzle against its puzzle's givens before anything is replaced (Codex R1 #8): a board
// Play would throw away when it opens it refuses the code instead of restoring as a success that loses the game.
import { describe, expect, it } from 'vitest';
import { applySessionKey, playPuzzle, pool, startPlay, startUseIt, tIndex } from '../../engine';
import { SaveStore, memoryAdapter, playGameKey, readPlayGame, type SaveV1 } from '../../save';
import { makeBackupCode } from '../../save/backup';
import { freshSave } from '../../save/model';
import { gamesOpen, restoreOpens } from './restoreCheck';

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

describe('Restore only counts and offers Use it boards the lesson resumes (Codex re-review #8)', () => {
  const XWING = tIndex('xwing'),
    NOTES = tIndex('notes');
  const first = (t: number) => {
    const p = pool(t as never, 'apply')[0];
    if (!p) throw new Error('no Use it puzzle');
    return { p, key: applySessionKey(t as never, p) };
  };
  const withSessions = (sessions: Record<string, unknown>): SaveV1 => {
    const s = freshSave();
    return { ...s, learn: { ...s.learn, sessions } };
  };
  const check = async (sessions: Record<string, unknown>) =>
    new SaveStore({ adapter: memoryAdapter() }).checkRestore(
      await makeBackupCode(withSessions(sessions)),
      'home',
      restoreOpens,
    );

  it('an X-Wing board of 81 zeros (the lesson would start it fresh, without the coach flag) is refused', async () => {
    const { key } = first(XWING);
    const r = await check({
      [key]: { b: '0'.repeat(81), m: [], order: [], mistakes: 0, hints: 3, hint: 0, told: true },
    });
    expect(r.ok).toBe(false);
  });

  it('a board for a puzzle no lesson has, or in the other kind of session, is refused', async () => {
    const { p } = first(XWING);
    expect((await check({ ['apply:xwing:zzzzzz']: { b: p.b, hints: 1 } })).ok).toBe(false);
    // an X-Wing session saved as a Notes one, a Notes session saved as a board
    expect((await check({ [first(XWING).key]: { cell: 0, hints: 1, hint: 0, notesBy: {} } })).ok).toBe(false);
    expect((await check({ [first(NOTES).key]: { b: first(NOTES).p.b, hints: 1 } })).ok).toBe(false);
  });

  it('a board that fits comes over, is counted, and the lesson resumes it with the coach flag', async () => {
    const { key } = first(XWING);
    const fresh = startUseIt(XWING as never, 0);
    if (!('b' in fresh)) throw new Error('no board');
    const empty = fresh.b.findIndex((n) => !n);
    const b = [...fresh.b];
    b[empty] = fresh.sol[empty] ?? 0;
    const saved = { b: b.join(''), m: [], order: [empty], mistakes: 0, hints: 3, hint: 0, told: true as const };
    const r = await check({ [key]: saved });
    if (!r.ok) throw new Error(r.message);
    expect(r.inCode.open).toBe(1);
    const back = startUseIt(XWING as never, 0, r.pending.learn.sessions[key] as never);
    expect('b' in back && back.b[empty]).toBe(b[empty]);
    expect('told' in back && back.told).toBe(true);
  });

  it('a Notes board that fits comes over too', async () => {
    const { key } = first(NOTES);
    const r = await check({ [key]: { cell: -1, hints: 1, hint: 0, notesBy: {}, told: true } });
    expect(r.ok).toBe(true);
  });
});
