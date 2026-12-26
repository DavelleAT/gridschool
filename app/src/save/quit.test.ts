// Quitting a puzzle: only the puzzle goes, and it stays gone: after a reload, from another tab, and when this save is
// merged with the old app's copy of it, which can be from before. A backup code made before may bring it back.
import { beforeAll, describe, expect, it } from 'vitest';
import { dayPuzzle, playPuzzle, puzzleCode, savePlay, skillPuzzle, S, startPlay } from '../engine';
import { openPuzzles } from '../screens/today/todayModel';
import { loadOldApp } from './__tests__/oldApp';
import { memoryTabs, settle, type Tabs } from './__tests__/tabs';
import { markPractice, recordSolve, setPlayGame } from './actions';
import { extraName, readExtra, setExtraGame, startExtra } from './extraPuzzles';
import { LIVE_KEYS } from './ids';
import { freshSave, parseSave, readPlayGame } from './model';
import { keepOwnSolve, ownSolve, puzzleKey, wasDropped } from './dares';
import { QUIT_KEY, quitExtra, quitLevel, quitSkill } from './quit';
import { readSkillPuzzle, setSkillGame, skillCounts, startSkillPuzzle } from './skillPuzzle';
import { SaveStore } from './store';
import type { PlayGameSave, SaveV1 } from './types';
import { tabWriter } from './writer';

const old = loadOldApp();
const DAY = '2026-12-25';
let game: PlayGameSave, easy: readonly number[], skill: string, sent: string, day: string;
beforeAll(async () => {
  const g = await startPlay(1, 3);
  [game, easy] = [savePlay(g), g.given];
  skill = (await skillPuzzle(S.XWING, 0)).join('');
  sent = extraName(puzzleCode((await playPuzzle(0, 6)).given.join('')));
  day = extraName(puzzleCode((await dayPuzzle(DAY)).join('')), DAY);
});
const open = (name: string, now: number) =>
  startExtra({ name, kind: 'sent', mode: 'coach', now, today: DAY, end: null });
const T = Date.now() - 60_000;
/** One of each kind left open, on a save with something to its name. */
function all(s: SaveV1 = freshSave()): SaveV1 {
  let x = recordSolve(1, 300)(markPractice('play')(s));
  x = { ...x, play: { ...x.play, level: 1, n: [0, 4, 0, 0], cur: [-1, 3, -1, -1] } };
  x = startSkillPuzzle('xwing', skill, 'coach')(setPlayGame(1, 3, game)(x));
  return open(day, T + 1)(open(sent, T)(x));
}
const quitAll = (s: SaveV1): SaveV1 =>
  [quitLevel(1, 3, easy), quitSkill(skill), quitExtra(sent, T + 9), quitExtra(day, T + 9)].reduce((x, f) => f(x), s);

describe('quitting', () => {
  it('takes the puzzle and nothing else: not a time, a count, a day or the level’s next number', () => {
    const s = all();
    expect(openPuzzles(s)).toHaveLength(4);
    const gone = quitAll(s);
    expect(openPuzzles(gone)).toEqual([]);
    expect(gone.stats).toEqual(s.stats);
    expect(gone.today).toEqual(s.today);
    expect(gone.learn.lessons).toEqual(s.learn.lessons);
    expect(skillCounts(gone)).toEqual(skillCounts(s));
    expect(gone.play).toEqual({ ...s.play, cur: [-1, -1, -1, -1], games: {} });
    // read back as any save is
    const back = parseSave(JSON.stringify(gone));
    expect(back.kind === 'ok' && openPuzzles(back.save)).toEqual([]);
  });
  it('one of them leaves the rest', () => {
    expect(openPuzzles(quitExtra(sent, T + 9)(all()))).toEqual([{ x: day }, 'skill', 1]);
    expect(openPuzzles(quitLevel(1, 3, easy)(all()))).toEqual([{ x: day }, 'skill', { x: sent }]);
  });
  it('only the puzzle that was meant: not one that has taken its place, nor one that isn’t there', () => {
    const s = all();
    for (const f of [
      quitLevel(1, 2, easy),
      quitLevel(0, 0, easy),
      quitLevel(0, -1, null),
      quitSkill('0'.repeat(81)),
      quitExtra('x', 1),
    ])
      expect(f(s)).toBe(s);
  });
  it('one that was sent, or a day’s, opens again fresh', () => {
    const s = open(day, T + 20)(open(sent, T + 20)(quitAll(all())));
    expect(readExtra(s, sent)).toMatchObject({ game: null, kind: 'sent' });
    expect(readExtra(s, day)).toMatchObject({ game: null, kind: 'day' });
  });
});

describe('the try that went', () => {
  const tries = () =>
    [easy, skill, readExtra(all(), sent)?.given ?? '', readExtra(all(), day)?.given ?? ''].map((x) => puzzleKey(x));
  const on = (given: string | undefined): PlayGameSave => ({
    ...game,
    data: { ...game.data, b: Array.from(given ?? '', Number) },
  });
  const withGames = () => {
    const s = setSkillGame('xwing', skill, on(skill))(all());
    return [sent, day].reduce((x, name) => setExtraGame(name, on(readExtra(x, name)?.given), T + 2)(x), s);
  };
  it('is remembered for every kind that was on the board, so its next solve is no first one', () => {
    const s = quitAll(withGames());
    for (const p of tries()) {
      expect(wasDropped(s, p)).toBe(true);
      const solve = { puzzle: p, id: 5, secs: 60, hints: 0, at: null, when: T };
      expect(ownSolve(keepOwnSolve(solve)(s), p)).toBeUndefined();
      expect(ownSolve(keepOwnSolve(solve)(withGames()), p)).toBeTruthy();
    }
  });
  it('isn’t one if its numbers were never seen, nor if it had been solved before', () => {
    const s = quitAll(all());
    // only the level's was opened
    expect(tries().map((p) => wasDropped(s, p))).toEqual([true, false, false, false]);
    const p = puzzleKey(readExtra(all(), sent)?.given ?? '');
    const solved = keepOwnSolve({ puzzle: p, id: 5, secs: 60, hints: 0, at: null, when: T })(withGames());
    expect(ownSolve(quitAll(solved), p)).toMatchObject({ secs: 60 });
    expect(wasDropped(quitAll(solved), p)).toBe(false);
  });
});

// ---------------------------------------------------------------- the old app's copy, from before

function openNew(tabs: Tabs, refuse = new Set<string>()) {
  const adapter = tabs.tab({ allowLiveKeys: true });
  const set = adapter.set.bind(adapter);
  adapter.set = (k, v) => (refuse.has(k) ? false : set(k, v));
  return new SaveStore({
    adapter,
    ownLiveKeys: true,
    writer: tabWriter(adapter, { liveTabKeys: true, handoffMs: 20 }),
  });
}
/** Quit, with the old app's copy refused; then a rollback, a change of Sound there, and this app again. */
async function behind(before: (s: SaveV1) => SaveV1, quit: (s: SaveV1) => SaveV1): Promise<SaveV1> {
  const tabs = memoryTabs({});
  const refuse = new Set<string>();
  const store = openNew(tabs, refuse);
  await settle(60);
  store.update(before);
  expect(store.flush()).toBe(true);
  refuse.add(LIVE_KEYS.store);
  store.update(quit);
  expect(store.flush()).toBe(false);
  const live = tabs.tab({ allowLiveKeys: true });
  live.set(LIVE_KEYS.tabRequest, JSON.stringify({ from: tabs.data.get(LIVE_KEYS.tab), to: 'old2' }));
  await settle(40);
  live.set(LIVE_KEYS.tab, 'old2');
  const p = old.toStored(old.sanitize(JSON.parse(tabs.data.get(LIVE_KEYS.store) ?? '{}'))) as {
    prefs: { sound: boolean };
  };
  p.prefs.sound = true;
  live.set(LIVE_KEYS.store, JSON.stringify(old.toStored(old.sanitize(p))));
  store.dispose(false);
  const again = openNew(tabs);
  await settle(60);
  expect(again.getStatus()).toMatchObject({ canSave: true, loadedFrom: 'live' });
  const s = again.get();
  expect(s.settings.sound).toBe(true);
  again.dispose();
  return s;
}

describe('merged with a copy from before (a rollback and back)', () => {
  it('without quitting, all four are there', async () => {
    expect(openPuzzles(await behind(all, markPractice('lesson')))).toHaveLength(4);
  });
  it('quit, none of them comes back', async () => {
    const s = await behind(all, quitAll);
    expect(openPuzzles(s)).toEqual([]);
    expect(s.play.n).toEqual([0, 4, 0, 0]);
    expect(skillCounts(s).n).toEqual({ xwing: 1 });
    expect(s.learn.sessions[QUIT_KEY]).toBeTruthy();
  });
  it('one started or opened again since is the one that’s there', async () => {
    const next = savePlay(await startPlay(1, 4));
    const s = await behind(all, (x) => {
      const y = quitAll(x);
      const z = { ...y, play: { ...y.play, n: [0, 5, 0, 0], cur: [-1, 4, -1, -1] } };
      return open(sent, T + 20)(startSkillPuzzle('xwing', skill, 'coach')(setPlayGame(1, 4, next)(z)));
    });
    expect(readPlayGame(s, 1)?.data.b).toEqual(next.data.b);
    expect(s.play.games).toHaveProperty(['play:1:4']);
    expect(s.play.games).not.toHaveProperty(['play:1:3']);
    expect(readSkillPuzzle(s)?.given).toBe(skill);
    expect(readExtra(s, sent)?.at).toBe(T + 20);
    expect(readExtra(s, day)).toBeNull();
  });
  it('the next one at the level is kept with what’s on it, when only its quit had reached the copy', async () => {
    const next = savePlay(await startPlay(1, 4));
    const start = (x: SaveV1): SaveV1 =>
      setPlayGame(1, 4, next)({ ...x, play: { ...x.play, n: [0, 5, 0, 0], cur: [-1, 4, -1, -1] } });
    const quit = (x: SaveV1) => quitLevel(1, 3, easy)(all(x));
    const s = await behind(quit, start);
    expect(s.play.cur).toEqual([-1, 4, -1, -1]);
    expect(readPlayGame(s, 1)?.data.b).toEqual(next.data.b);
    // but not one the old app has had since: it was started there too, and is over
    const had = await behind((x) => ({ ...quit(x), play: { ...quit(x).play, n: [0, 5, 0, 0] } }), start);
    expect(had.play.cur).toEqual([-1, -1, -1, -1]);
  });
});

it('a backup code from before brings it back; one from after doesn’t', async () => {
  const store = new SaveStore({ adapter: memoryTabs({}).tab(), writeDelay: 0 });
  await settle(20);
  store.update(all);
  const before = await store.makeBackupCode();
  store.update(quitAll);
  const after = await store.makeBackupCode();
  const from = async (code: string) => {
    const r = await store.checkRestore(code);
    if (!r.ok || !store.applyRestore(r).ok) throw new Error('refused');
    return openPuzzles(store.get()).length;
  };
  expect(await from(after)).toBe(0);
  expect(await from(before)).toBe(4);
  store.flush();
  expect(store.getStatus().saveFailed).toBe(false);
});
