// The puzzle for a skill in the save: it survives reloads, backups and merges, a broken one never costs anything else,
// and the old app keeps it as it is. (The same against the version that was live before it: see IMPROVE-2's report.)
import { describe, expect, it } from 'vitest';
import { S, IDS, playEnter, savePlay, skillPuzzle, startSkillPlay, type PlayGame } from '../engine';
import { skillOpens } from '../screens/settings/restoreCheck';
import { loadOldApp } from './__tests__/oldApp';
import { backupPayload, makeBackupCode, readBackupCode, restoredSave, summaryOf } from './backup';
import { mergeSaves } from './merge';
import { freshSave, parseSave, toLegacy } from './model';
import {
  SKILL_KEY,
  offerSkill,
  readSkillPuzzle,
  recordSkillSolve,
  setSkillGame,
  skillCounts,
  skillOffered,
  skillPlaying,
  startSkillPuzzle,
} from './skillPuzzle';
import type { PlayGameSave, SaveV1 } from './types';

const prefs = { auto: false, marks: false };
const id = IDS[S.XWING] ?? '';
const saved = (g: PlayGame): PlayGameSave => savePlay(g);
/** A few numbers in, so there are undo steps. */
async function played(moves = 3): Promise<{ s: SaveV1; g: PlayGame; given: string }> {
  const board = await skillPuzzle(S.XWING, 0);
  let g = startSkillPlay(S.XWING, board, 'coach', prefs);
  for (let k = 0; k < moves; k++) {
    const i = g.data.b.indexOf(0);
    g = playEnter({ ...g, selected: i, paused: false }, g.solution[i] ?? 0, prefs, 1);
  }
  const given = board.join('');
  const s = setSkillGame(id, given, saved(g))(startSkillPuzzle(id, given, 'coach')(freshSave()));
  return { s, g, given };
}
const reload = (s: SaveV1): SaveV1 => {
  const p = parseSave(JSON.stringify(s));
  if (p.kind !== 'ok') throw new Error('did not read back');
  return p.save;
};
const withRecord = (record: unknown): SaveV1 => {
  const s = freshSave();
  return { ...s, learn: { ...s.learn, sessions: { [SKILL_KEY]: record } } };
};
/** A code made on one device, restored on another, with the engine's check. */
async function restored(s: SaveV1): Promise<SaveV1> {
  return skillOpens(restoredSave(freshSave(), await readBackupCode(await makeBackupCode(s))));
}

describe('kept in the save', () => {
  it('comes back after closing the app, undo steps too, and the levels’ puzzles never notice', async () => {
    const { s, g, given } = await played();
    const back = readSkillPuzzle(reload(s));
    expect(back).toMatchObject({ id, given, playing: true });
    expect(back?.game?.data.b).toEqual(g.data.b);
    expect(back?.game?.undo).toHaveLength(3);
    expect(reload(s).play).toEqual(freshSave().play);
    expect(reload(s).schema).toBe(1);
  });
  it('a new one counts up for its skill; the solved count goes on', async () => {
    let { s } = await played();
    s = recordSkillSolve(s);
    const next = (await skillPuzzle(S.WWING, 0)).join('');
    s = startSkillPuzzle('wwing', next, 'free')(s);
    expect(skillCounts(s)).toEqual({ n: { xwing: 1, wwing: 1 }, solved: 1 });
    expect(readSkillPuzzle(s)).toEqual({ id: 'wwing', given: next, game: null, playing: true });
    expect(s.play.mode).toBe('free');
    expect(skillCounts(startSkillPuzzle(id, next, 'coach')(s)).n).toEqual({ xwing: 2, wwing: 1 });
  });
  it('a game that isn’t the one in the record is never written over it', async () => {
    const { s, g } = await played();
    const other = (await skillPuzzle(S.WWING, 0)).join('');
    const now = startSkillPuzzle('wwing', other, 'coach')(s);
    expect(setSkillGame(id, g.given.join(''), saved(g))(now)).toBe(now);
  });
  it('a level played since puts it aside, and it stays open', async () => {
    const { s } = await played();
    const aside = skillPlaying(false)(s);
    expect(readSkillPuzzle(aside)).toMatchObject({ playing: false, given: readSkillPuzzle(s)?.given });
    expect(skillPlaying(false)(freshSave())).toEqual(expect.not.objectContaining({ [SKILL_KEY]: 1 }));
  });
  it('fits: a long game is no bigger than a level’s, whose undo steps are capped the same', async () => {
    const { s } = await played(81);
    const game = readSkillPuzzle(s)?.game;
    expect(game?.undo.length).toBeLessThanOrEqual(40);
    const bytes = JSON.stringify(s.learn.sessions[SKILL_KEY]).length;
    const level = JSON.stringify(game).length;
    // the record adds its first numbers and its counts, and that's all
    expect(bytes - level).toBeLessThan(300);
  });
});

describe('a record that can’t be read', () => {
  const bad: [string, (r: Record<string, unknown>) => unknown][] = [
    ['a skill this version doesn’t have', (r) => ({ ...r, id: 'jellyfish' })],
    ['too few numbers', (r) => ({ ...r, given: '123' })],
    ['a board that isn’t one', (r) => ({ ...r, game: { data: { b: 'x' } } })],
    ['a board without its first numbers', (r) => ({ ...r, given: '9'.repeat(81) })],
    ['a list', () => [1, 2]],
    ['text', () => 'broken'],
    ['nothing', () => null],
  ];
  it.each(bad)('%s: not shown, not deleted, and a new puzzle takes its place', async (_, breakIt) => {
    const { s, given } = await played();
    const record = breakIt(s.learn.sessions[SKILL_KEY] as Record<string, unknown>);
    const b = reload(withRecord(record));
    expect(readSkillPuzzle(b)).toBeNull();
    expect(b.learn.sessions[SKILL_KEY]).toEqual(record);
    const next = startSkillPuzzle(id, given, 'coach')(b);
    expect(readSkillPuzzle(next)?.given).toBe(given);
    // its counts go on when they can be read
    const counted = !!record && typeof record === 'object' && !Array.isArray(record);
    expect(skillCounts(next).n[id]).toBe(counted ? 2 : 1);
  });
  it.each(bad)('%s, in a backup code: everything else is restored', async (_, breakIt) => {
    const { s } = await played();
    s.stats.solved = [4, 0, 0, 0];
    const payload = backupPayload(s) as { learnSessions: Record<string, unknown> };
    payload.learnSessions[SKILL_KEY] = breakIt(payload.learnSessions[SKILL_KEY] as Record<string, unknown>);
    const code = 'GS0.' + Buffer.from(JSON.stringify(payload)).toString('base64url');
    const r = skillOpens(restoredSave(freshSave(), await readBackupCode(code)));
    expect(readSkillPuzzle(r)).toBeNull();
    expect(r.stats.solved[0]).toBe(4);
  });
  it('81 fair-looking numbers the coach can’t solve: left out of a restore, its counts stay', async () => {
    const empty = '1' + '0'.repeat(80);
    const r = await restored(withRecord({ id, given: empty, game: null, n: { xwing: 5 }, solved: 2 }));
    expect(readSkillPuzzle(r)).toBeNull();
    expect(skillCounts(r)).toEqual({ n: { xwing: 5 }, solved: 2 });
  });
});

describe('backup and restore', () => {
  it('the puzzle, its numbers and its counts come over; the undo steps stay behind, as a level’s do', async () => {
    const { s, g, given } = await played();
    const r = await restored(recordSkillSolve(s));
    expect(readSkillPuzzle(r)).toMatchObject({ id, given, game: { undo: [], redo: [] } });
    expect(readSkillPuzzle(r)?.game?.data.b).toEqual(g.data.b);
    expect(skillCounts(r)).toEqual({ n: { xwing: 1 }, solved: 1 });
    // Restore's own summary counts it as open, and its solves with the others
    expect(summaryOf(r)).toMatchObject({ open: 1, solved: 1, empty: false });
  });
  it('a solved one leaves only its counts in a code', async () => {
    const { s, g, given } = await played(81);
    expect(g.data.finished).toBeTruthy();
    const r = await restored(recordSkillSolve(setSkillGame(id, given, saved(g))(s)));
    expect(r.learn.sessions[SKILL_KEY]).toEqual({ n: { xwing: 1 }, solved: 1 });
    expect(summaryOf(s).open).toBe(0);
  });
  it('the skill Play has picked by itself comes over, on its own or with a puzzle, and isn’t picked again (I2)', async () => {
    const { s, given } = await played();
    const alone = await restored(offerSkill(id)(freshSave()));
    expect(skillOffered(alone, id)).toBe(true);
    expect(skillOffered(alone, 'wwing')).toBe(false);
    expect(alone.learn.sessions[SKILL_KEY]).toEqual({ offered: id });
    const both = await restored(offerSkill('wwing')(s));
    expect(readSkillPuzzle(both)?.given).toBe(given);
    expect(skillOffered(both, 'wwing')).toBe(true);
    // with a puzzle the coach can't play, which stays behind
    const broken = { id, given: '1' + '0'.repeat(80), game: null, n: { xwing: 5 }, solved: 2, offered: 'wwing' };
    expect(skillOffered(await restored(withRecord(broken)), 'wwing')).toBe(true);
  });
  it('one that isn’t a skill stays out of a code, and out of a restore', async () => {
    for (const offered of ['jellyfish', 7, null, ['xwing']]) {
      expect(backupPayload(withRecord({ offered })).learnSessions).toEqual({});
      const payload = { ...backupPayload(freshSave()), learnSessions: { [SKILL_KEY]: { offered } } };
      const code = 'GS0.' + Buffer.from(JSON.stringify(payload)).toString('base64url');
      expect(restoredSave(freshSave(), await readBackupCode(code)).learn.sessions).toEqual({});
    }
  });
  it('a save that never had one makes the same code as before', () => {
    expect(backupPayload(freshSave()).learnSessions).toEqual({});
  });
});

describe('two saves of one player', () => {
  it('the side used last keeps its puzzle, and each count takes the higher', async () => {
    const { s: a } = await played();
    const b = startSkillPuzzle(
      'wwing',
      (await skillPuzzle(S.WWING, 0)).join(''),
      'coach',
    )(recordSkillSolve(recordSkillSolve(freshSave())));
    for (const [recent, name] of [
      ['app', id],
      ['live', 'wwing'],
    ] as const) {
      const m = mergeSaves(a, b, recent, 0);
      expect(readSkillPuzzle(m)?.id).toBe(name);
      expect(skillCounts(m)).toEqual({ n: { xwing: 1, wwing: 1 }, solved: 2 });
    }
  });
  it('one side never had one: the other’s stays whole', async () => {
    const { s, given } = await played();
    for (const recent of ['app', 'live'] as const) {
      expect(readSkillPuzzle(mergeSaves(s, freshSave(), recent, 0))).toMatchObject({ given, game: { hint: 0 } });
      expect(readSkillPuzzle(mergeSaves(freshSave(), s, recent, 0))?.given).toBe(given);
    }
  });
  it('one that can’t be read never beats one that can', async () => {
    const { s, given } = await played();
    expect(readSkillPuzzle(mergeSaves(withRecord('junk'), s, 'app', 0))?.given).toBe(given);
    expect(mergeSaves(withRecord('junk'), freshSave(), 'app', 0).learn.sessions[SKILL_KEY]).toBe('junk');
  });
});

describe('the old app (a rollback)', () => {
  it('reads the save, saves over it, and the puzzle is still there, undo steps and all', async () => {
    const old = loadOldApp();
    const { s } = await played();
    const before = s.learn.sessions[SKILL_KEY];
    // what the new app writes to the old app's key, through the old app's own load and save
    const theirs = old.toStored(old.sanitize(JSON.parse(JSON.stringify(toLegacy(s))))) as {
      sessions: Record<string, unknown>;
      play: unknown;
    };
    expect(theirs.sessions[SKILL_KEY]).toEqual(JSON.parse(JSON.stringify(before)));
    expect(theirs.play).toMatchObject({ cur: [-1, -1, -1, -1], n: [0, 0, 0, 0] });
  });
  it('restores a new code, and just doesn’t have the puzzle', async () => {
    const old = loadOldApp();
    const s = offerSkill('wwing')((await played()).s);
    // (jsdom has no Blob streams: the uncompressed form)
    await expect(old.readBackupCode(await makeBackupCode(s, { compress: false }))).resolves.toBeTruthy();
  });
});
