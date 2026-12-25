// The mix's round is kept in the save (C): over a reload, a backup code and other copies of the app; and which finished
// skills hang crooked on Learn (D).
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  IDS,
  S,
  checkSpot,
  hintSpot,
  nextMix,
  startKeep,
  startSpot,
  type SpotRun,
  type SpotSettings,
  type Technique,
} from '../../engine';
import { leaveMixRound, localDay, markPractice, readMixRound, type SaveV1 } from '../../save';
import { makeBackupCode, readBackupCode } from '../../save/backup';
import { freshLesson } from '../../save/legacy';
import { mergeSaves } from '../../save/merge';
import { freshSave, fromLegacy, parseSave, toLegacy } from '../../save/model';
import { logAttempt } from './model';
import { mixIsOpen, mixRoundOf, putSpotChanges, putSpotSettings, slippingSkills, spotSettingsOf } from './spotSettings';

const MIX = [S.HIDDEN_SINGLE, S.NAKED_SUBSET, S.POINTING, S.XWING] as Technique[];
const NONE = new Set<Technique>();
const NOW = Date.now();
const DAY = 86_400_000;
const today = localDay(new Date(NOW));
const reread = (s: SaveV1): SaveV1 => {
  const read = parseSave(JSON.stringify(s));
  if (read.kind !== 'ok') throw new Error('not read');
  return read.save;
};
const step = (s: SaveV1, f: (st: SpotSettings) => { state: SpotSettings }): SaveV1 => {
  const from = spotSettingsOf(s);
  return reread(putSpotChanges(from, f(from).state)(s));
};
const ask = (st: SpotSettings) => startKeep(st, MIX, NONE, NOW, today);
/** One question answered (Do it), and Next. */
const one = (s: SaveV1): SaveV1 =>
  step(step(s, ask), (st) => {
    const r = ask(st);
    const done = checkSpot(r.run as SpotRun, (r.run as SpotRun).task, r.state, NOW, true);
    return nextMix(done.run, done.state, NOW, MIX);
  });

describe('the round in the save', () => {
  it('goes on over a reload, to its ending, which is there until it’s left', () => {
    let s = freshSave();
    expect(mixIsOpen(s, NOW)).toBe(false);
    s = step(s, ask);
    const plan = readMixRound(s)?.plan;
    for (let k = 0; k < 6; k++) {
      expect(readMixRound(s)).toMatchObject({ plan, at: k, day: today });
      expect(mixIsOpen(s, NOW)).toBe(true);
      // halfway, there's no ending to leave
      expect(leaveMixRound(s)).toBe(s);
      s = one(s);
    }
    expect(readMixRound(s)).toMatchObject({ at: 6, got: Array.from({ length: 6 }, () => false) });
    expect(mixIsOpen(s, NOW)).toBe(true);
    expect(mixIsOpen(s, NOW + 2 * DAY)).toBe(false);
    const left = leaveMixRound(s);
    expect(mixIsOpen(left, NOW)).toBe(false);
    expect(leaveMixRound(left)).toBe(left);
  });
  it('a broken record is no round', () => {
    const s = one(freshSave());
    const good = readMixRound(s);
    for (const bad of [
      null,
      7,
      {},
      { ...good, day: 'x' },
      { ...good, plan: [] },
      { ...good, plan: ['nope', 'xwing'] },
      { ...good, at: 9 },
      { ...good, at: 1.5 },
      { ...good, got: [] },
      { ...good, got: [1] },
      { ...good, got: [true, true, true] },
    ]) {
      const broken = { ...s, learn: { ...s.learn, sessions: { ...s.learn.sessions, mixround: bad } } } as SaveV1;
      expect(mixRoundOf(broken), JSON.stringify(bad)).toBeUndefined();
      expect(readMixRound(step(broken, ask))).toMatchObject({ at: 0, got: [] });
    }
    // a skill with no Spot boards
    const odd = { ...s, learn: { ...s.learn, sessions: { mixround: { ...good, plan: ['scan', 'xwing'] } } } } as SaveV1;
    expect(mixRoundOf(odd)).toBeUndefined();
  });
  it('a stream opened a while ago doesn’t write its older round or turns over newer ones', () => {
    const s = one(freshSave());
    const old = spotSettingsOf(s);
    const now = putSpotSettings({ ...old, had: [S.XWING] })(one(s));
    const after = putSpotChanges(old, { ...old, how: { ...old.how, spot: 1 } })(now);
    expect(spotSettingsOf(after).had).toEqual([S.XWING]);
    expect(readMixRound(after)).toEqual(readMixRound(now));
  });
  it('the old app keeps it as it is; a backup code leaves it out and starts a new round', async () => {
    const s = one(freshSave());
    expect(fromLegacy(toLegacy(s), { now: 0 }).learn.sessions.mixround).toEqual(s.learn.sessions.mixround);
    const code = await readBackupCode(await makeBackupCode(s));
    const back = fromLegacy(code.progress, { now: 0 });
    expect(readMixRound(back)).toBeUndefined();
    expect(readMixRound(step(back, ask))).toMatchObject({ at: 0, got: [] });
  });
  it('two saves of one player: the one used last has the round, and it can go on', () => {
    const a = one(freshSave()),
      b = one(one(one(freshSave())));
    const both = mergeSaves(a, b, 'app', NOW);
    expect(readMixRound(both)).toEqual(readMixRound(a));
    // the mix's own place came from the other side: the round still asks its question
    const r = startKeep(spotSettingsOf(both), MIX, NONE, NOW, today);
    expect(IDS[r.run?.t ?? 0]).toBe(readMixRound(a)?.plan[1]);
  });
});

describe('played past midnight', () => {
  afterEach(() => {
    vi.useRealTimers();
  });
  const before = new Date(2026, 11, 25, 23, 58),
    after = new Date(2026, 11, 26, 0, 3);
  const two = [S.POINTING, S.XWING] as Technique[];
  const deal = (st: SpotSettings) => startKeep(st, two, NONE, Date.now(), localDay(new Date()));
  /** Three right and Next, then a hint on question four, before midnight: the save, and the stream still open on it. */
  const upToFour = () => {
    vi.useFakeTimers({ now: before, toFake: ['Date'] });
    let live = deal(spotSettingsOf(freshSave()));
    let s = putSpotChanges(spotSettingsOf(freshSave()), live.state)(freshSave());
    const go = (next: { state: SpotSettings; run: unknown }) => {
      s = reread(putSpotChanges(live.state, next.state)(s));
      live = next as typeof live;
    };
    const run = () => live.run as SpotRun;
    for (let k = 0; k < 3; k++) {
      go(checkSpot(run(), { ...run().task, sel: new Set(run().task.x.move?.key) }, live.state, Date.now()));
      go(nextMix(run(), live.state, Date.now(), two));
    }
    go(hintSpot(run(), live.state));
    return { go, run, state: () => live.state, save: () => s };
  };
  it('a miss after midnight takes the round into the new day, though the question was late already', () => {
    const at = upToFour();
    expect(readMixRound(at.save())).toMatchObject({ day: '2026-12-25', at: 3, got: [true, true, true], late: true });
    const { t, board } = at.run();
    vi.setSystemTime(after);
    at.go(checkSpot(at.run(), { ...at.run().task, sel: new Set([0]) }, at.state(), Date.now()));
    expect(readMixRound(at.save())).toMatchObject({ day: '2026-12-26', at: 3, got: [true, true, true], late: true });
    const back = deal(spotSettingsOf(at.save()));
    expect(back.state.round).toMatchObject({ at: 3, got: [true, true, true] });
    expect(back.run).toMatchObject({ t, board, task: { tries: 1 } });
  });
  it('so does another hint; Spot by itself doesn’t', () => {
    const at = upToFour();
    vi.setSystemTime(after);
    const s = at.save();
    const was = spotSettingsOf(s);
    const solo = startSpot(S.XWING, was, Date.now());
    const alone = checkSpot(solo.run as SpotRun, (solo.run as SpotRun).task, solo.state, Date.now(), true);
    expect(readMixRound(putSpotChanges(was, alone.state)(s))?.day).toBe('2026-12-25');
    at.go(hintSpot(at.run(), at.state()));
    expect(readMixRound(at.save())?.day).toBe('2026-12-26');
  });
});

describe('the skills that are slipping, on Learn', () => {
  const known = (...list: [t: Technique, ...attempts: [days: number, ok?: boolean][]][]): SaveV1 => {
    const s = freshSave();
    for (const [t, ...attempts] of list)
      s.learn.lessons[IDS[t] ?? ''] = {
        ...freshLesson(),
        mastered: true,
        attempts: attempts.map(([days, ok = true]) => ({ ok, time: NOW - days * DAY })),
      };
    return s;
  };
  const slip = (s: SaveV1) => slippingSkills(s, NOW);
  it('due, or missed; not one practiced in its time, never practiced, not mastered, or without Spot', () => {
    expect(slip(known([S.POINTING, [22]], [S.XWING, [2]], [S.BOXLINE, [0, false]], [S.KITE]))).toEqual([
      S.POINTING,
      S.BOXLINE,
    ]);
    expect(slip(known([S.SCAN, [90]], [S.STRONG, [90]]))).toEqual([]);
    const s = known([S.XWING, [90]]);
    s.learn.lessons.xwing = { ...freshLesson(), attempts: [{ ok: true, time: NOW - 90 * DAY }] };
    expect(slip(s)).toEqual([]);
  });
  it('one right answer straightens it, however many were missed before; it’s back the next day if it’s still due', () => {
    let s = known([S.XWING, [40, false], [39, false], [38, false], [30, false]]);
    expect(slip(s)).toEqual([S.XWING]);
    s = logAttempt(S.XWING, false, NOW)(s);
    expect(slip(s)).toEqual([S.XWING]);
    s = logAttempt(S.XWING, true, NOW)(s);
    expect(slip(s)).toEqual([]);
    expect(slippingSkills(s, NOW + 1.1 * DAY)).toEqual([S.XWING]);
  });
  it('back after months: three at most, the longest-waiting first', () => {
    const s = known([S.POINTING, [90]], [S.XWING, [120]], [S.BOXLINE, [80]], [S.KITE, [100]], [S.ER, [70]]);
    expect(slip(s)).toEqual([S.XWING, S.KITE, S.POINTING]);
  });
  it('a miss in the mix hangs there', () => {
    let s = known(...MIX.map((t): [Technique, [number]] => [t, [2]]));
    expect(slip(s)).toEqual([]);
    s = step(s, ask);
    const t = spotSettingsOf(s).round?.plan[0] as Technique;
    const r = ask(spotSettingsOf(s));
    const done = checkSpot(r.run as SpotRun, (r.run as SpotRun).task, r.state, NOW, true);
    s = markPractice('keep', false)(logAttempt(t, done.attempt ?? true, NOW)(s));
    expect(slip(s)).toEqual([t]);
  });
});
