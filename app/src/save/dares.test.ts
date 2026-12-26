// Dares in the save: your first solve of a puzzle is the one that counts, friends' times wait, and it all comes through a
// reload, a backup code, Start over and an older version of the app.
import { describe, expect, it } from 'vitest';
import { loadOldApp } from './__tests__/oldApp';
import { startOver } from './actions';
import { backupPayload, makeBackupCode, readBackupCode, restoredSave } from './backup';
import {
  DARE_KEY,
  dropTry,
  friendSolves,
  keepFriendSolve,
  keepOwnSolve,
  markSentBack,
  ownSolve,
  puzzleKey,
  readDares,
  setDareName,
  solveId,
  wasDropped,
  type FriendSolve,
  type OwnSolve,
} from './dares';
import { mergeSaves } from './merge';
import { freshSave, hasNoProgress, parseSave, toLegacy } from './model';
import type { SaveV1 } from './types';

const [A, B] = [puzzleKey('1'.repeat(81)), puzzleKey('1'.repeat(80) + '2')];
const own = (puzzle: string, secs: number, when: number): OwnSolve => ({
  puzzle,
  id: solveId(puzzle, when),
  secs,
  hints: 0,
  at: 'Az9',
  when,
});
const friend = (puzzle: string, id: number, name = 'Maya', secs = 238): FriendSolve => ({
  puzzle,
  id,
  secs,
  hints: 0,
  name,
  at: null,
});
const all = (...changes: ((s: SaveV1) => SaveV1)[]) => changes.reduce((s, change) => change(s), freshSave());
const withRecord = (record: unknown): SaveV1 => {
  const s = freshSave();
  return { ...s, learn: { ...s.learn, sessions: { [DARE_KEY]: record } } };
};
const reload = (s: SaveV1): SaveV1 => {
  const p = parseSave(JSON.stringify(s));
  if (p.kind !== 'ok') throw new Error('did not read back');
  return p.save;
};
const mine = () =>
  all(setDareName('Davelle'), keepOwnSolve(own(A, 252, 1000)), keepFriendSolve(friend(A, 7)), markSentBack(A, null));

describe('the record', () => {
  it('the first solve of a puzzle is the one kept', () => {
    const s = all(keepOwnSolve(own(A, 252, 1000)), keepOwnSolve(own(A, 100, 2000)), keepOwnSolve(own(B, 9, 3000)));
    expect(ownSolve(s, A)).toEqual(own(A, 252, 1000));
    expect(readDares(s).own.map((x) => x.puzzle)).toEqual([B, A]);
  });
  it('a time that can’t be sent isn’t kept', () => {
    expect(ownSolve(all(keepOwnSolve(own(A, 0, 1))), A)).toBeUndefined();
  });
  it('friends: the one opened last is the one being played against, each once', () => {
    const s = all(keepFriendSolve(friend(A, 1)), keepFriendSolve(friend(A, 2)), keepFriendSolve(friend(A, 1)));
    expect(friendSolves(s, A).map((x) => x.id)).toEqual([1, 2]);
    expect(friendSolves(s, B)).toEqual([]);
    expect(keepFriendSolve(friend(A, 1))(s)).toBe(s);
  });
  it('a time goes back to one friend at a time, and opening their link again doesn’t forget it', () => {
    let s = all(keepFriendSolve(friend(A, 1)), keepFriendSolve(friend(A, 2)), markSentBack(A, 1));
    s = keepFriendSolve(friend(A, 1))(s);
    expect(friendSolves(s, A).map((x) => [x.id, !!x.back])).toEqual([
      [1, true],
      [2, false],
    ]);
  });
  it('a name taken out of a dare since is gone here too, and one put in is here; what went back stays', () => {
    let s = all(keepFriendSolve(friend(A, 1)), markSentBack(A, 1), keepFriendSolve(friend(A, 1, '')));
    expect(friendSolves(s, A)).toEqual([{ ...friend(A, 1, ''), back: true }]);
    s = keepFriendSolve(friend(A, 2))(s);
    s = keepFriendSolve(friend(A, 1, 'Zoe'))(s);
    expect(friendSolves(s, A).map((x) => [x.name, !!x.back])).toEqual([
      ['Zoe', true],
      ['Maya', false],
    ]);
  });
  it('a try that was dropped is remembered, and the solve after it isn’t the first', () => {
    const s = all(dropTry(A), dropTry(A), keepOwnSolve(own(A, 60, 5)), keepOwnSolve(own(B, 60, 6)));
    expect([wasDropped(s, A), wasDropped(s, B)]).toEqual([true, false]);
    expect(readDares(s).own.map((x) => x.puzzle)).toEqual([B]);
    expect(readDares(s).dropped).toEqual([A]);
    expect(wasDropped(reload(s), A)).toBe(true);
    // solved first, it stays solved: dropping a later go changes nothing
    expect(dropTry(B)(s)).toBe(s);
  });
  it('comes back after closing the app', () => {
    const s = mine();
    expect(readDares(reload(s))).toEqual(readDares(s));
    expect(ownSolve(reload(s), A)?.back).toBe(true);
    expect(readDares(s).name).toBe('Davelle');
  });
  it('a broken record costs only what’s broken', () => {
    for (const bad of [null, 5, [], { own: 5, friends: 'x', name: 3 }])
      expect(readDares(reload(withRecord(bad)))).toEqual({ name: '', asked: false, own: [], friends: [], dropped: [] });
    const s = withRecord({
      name: '<b>Al</b> 🙂',
      own: [own(A, 252, 1), { ...own(B, 1, 1), secs: 'x' }, null],
      dropped: [A, A, 5, 'x', '__proto__'],
      friends: [friend(A, 1, 'x'.repeat(50)), { ...friend(A, 2), puzzle: '__proto__' }, { ...friend(B, 3), at: '<' }],
    });
    expect(readDares(s).name).toBe('bAlb');
    expect(readDares(s).own).toHaveLength(1);
    expect(readDares(s).dropped).toEqual([A]);
    expect(readDares(s).friends.map((x) => [x.id, x.name.length, x.at])).toEqual([
      [1, 12, null],
      [3, 4, null],
    ]);
  });
  it('stays small: 300 solves, the latest 20 with their order, 40 friends, 300 dropped', () => {
    let s = freshSave();
    for (let i = 0; i < 350; i++) {
      const p = puzzleKey(String(i));
      s = dropTry(puzzleKey(`x${String(i)}`))(s);
      s = keepFriendSolve(friend(p, i))(keepOwnSolve({ ...own(p, 100, i + 1), at: 'A'.repeat(60) })(s));
    }
    const r = readDares(s);
    expect([r.own.length, r.own.filter((x) => x.at).length, r.friends.length, r.dropped.length]).toEqual([
      300, 20, 40, 300,
    ]);
    expect(JSON.stringify(s.learn.sessions[DARE_KEY]).length).toBeLessThan(50_000);
  });
});

describe('beside the rest of the save', () => {
  it('a friend’s time and a name are not progress', () => {
    expect(hasNoProgress(mine())).toBe(true);
  });
  it('Start over keeps the name and nothing else', () => {
    expect(readDares(startOver(mine()))).toEqual({ name: 'Davelle', asked: true, own: [], friends: [], dropped: [] });
  });
  it('a backup code carries the name; the times stay with the phone that has them', async () => {
    expect(backupPayload(freshSave()).learnSessions).toEqual({});
    expect(backupPayload(mine()).learnSessions).toEqual({ [DARE_KEY]: { name: 'Davelle', asked: true } });
    const other = all(setDareName('Someone'), keepOwnSolve(own(B, 60, 5)), keepFriendSolve(friend(B, 9)));
    const back = readDares(restoredSave(other, await readBackupCode(await makeBackupCode(mine()))));
    expect([back.name, back.own.length, back.friends.length]).toEqual(['Davelle', 1, 1]);
    // a code from before this has no name: the phone's own stays
    const old = await readBackupCode(await makeBackupCode(freshSave()));
    expect(readDares(restoredSave(other, old)).name).toBe('Someone');
  });
  it('two saves together: every puzzle once, by its first solve', () => {
    const a = all(setDareName('Davelle'), keepOwnSolve(own(A, 100, 2000)), keepFriendSolve(friend(A, 1)));
    const b = all(keepOwnSolve(own(A, 252, 1000)), keepOwnSolve(own(B, 60, 3000)), keepFriendSolve(friend(B, 2)));
    const r = readDares(mergeSaves(a, b, 'app', 0));
    expect(r.name).toBe('Davelle');
    expect(r.own.map((x) => [x.puzzle, x.secs])).toEqual([
      [B, 60],
      [A, 252],
    ]);
    expect(r.friends.map((x) => x.id).sort()).toEqual([1, 2]);
    // dropped on either side; solved first on one, it counts
    const both = mergeSaves(all(dropTry(A)), all(dropTry(B), keepOwnSolve(own(puzzleKey('c'), 9, 1))), 'app', 0);
    expect(readDares(both).dropped).toEqual([A, B]);
  });
  it('an older version keeps it as it is, and opens a new code', async () => {
    const old = loadOldApp();
    const theirs = old.toStored(old.sanitize(JSON.parse(JSON.stringify(toLegacy(mine()))))) as {
      sessions: Record<string, unknown>;
    };
    expect(theirs.sessions[DARE_KEY]).toEqual(mine().learn.sessions[DARE_KEY]);
    await expect(old.readBackupCode(await makeBackupCode(mine(), { compress: false }))).resolves.toBeTruthy();
  });
});

it('two puzzles never share a key, and neither do two solves', () => {
  expect(A).toMatch(/^[0-9a-z]{11}$/);
  expect(new Set(Array.from({ length: 5000 }, (_, i) => puzzleKey(String(i)))).size).toBe(5000);
  expect(solveId(A, 1)).not.toBe(solveId(A, 2));
  expect(solveId(A, 1)).toBeLessThan(2 ** 30);
});
