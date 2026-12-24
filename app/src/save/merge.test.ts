// Review B3: a player who used both versions (the /next/ preview and the old app after the preview imported it).
// At the switch nothing either side made may disappear: per skill the furthest progress and mastery, every answer,
// the best stats; settings and the open Play puzzle from the side used last (the other side's copy stays parked).
import { describe, expect, it } from 'vitest';
import { canon, loadOldApp } from './__tests__/oldApp';
import { recordSolve, setPlayGame, updateLesson } from './actions';
import { LIVE_KEYS, NEXT_KEYS } from './ids';
import { freshLesson } from './legacy';
import { fingerprint } from './live';
import { liveIsMoreRecent, mergeSaves } from './merge';
import { freshSave, fromLegacy, parseSave, playGameKey, toLegacy } from './model';
import { memoryAdapter, type MemoryAdapter } from './storage';
import { OLD_APP_ASIDE_KEY, PREVIEW_ASIDE_KEY, runSwitchMigration } from './switch';
import type { LessonProgress, PlayGameSave, SaveV1, SpotProgress } from './types';

const old = loadOldApp();
const T0 = Date.UTC(2026, 10, 20, 12); // the preview imported the old app's save
const HOUR = 3600_000;

const lesson = (s: SaveV1, id: string): LessonProgress | undefined => s.learn.lessons[id];
const apply = (s: SaveV1, ...fs: ((x: SaveV1) => SaveV1)[]): SaveV1 => fs.reduce((x, f) => f(x), s);
const set = (id: string, patch: Partial<LessonProgress>) => updateLesson(id, (L) => ({ ...L, ...patch }));
const answered = (n: number, from: number): { ok: boolean; time: number }[] =>
  Array.from({ length: n }, (_, k) => ({ ok: k % 3 !== 0, time: from + k * 60_000 }));
const spot = (p: Partial<SpotProgress>): SpotProgress => ({
  level: 1,
  best: 1,
  streak: 0,
  n: 0,
  prev: '',
  spent: -1,
  ...p,
});
const game = (elapsed: number, first: number): PlayGameSave => {
  const b = Array.from({ length: 81 }, () => 0);
  b[0] = first;
  const empty = Array.from({ length: 81 }, () => 0);
  const data = {
    b,
    notes: empty,
    corner: empty,
    center: empty,
    removed: empty,
    proven: empty,
    mistakes: 0,
    log: [],
    hints: [],
    last: null,
    reasons: {},
  };
  return {
    data,
    undo: [],
    redo: [],
    noteMode: false,
    markMode: null,
    lastMark: 'center',
    elapsed,
    uses: null,
    mode: 'free',
    paused: false,
    hint: 0,
  };
};

/** the old app's save as it stored it when the preview imported it */
const base = apply(
  freshSave(T0),
  set('scan', { stage: 'drill', learned: true, seen: true, attempts: answered(4, T0 - 48 * HOUR) }),
  set('notes', { stage: 'drill', learned: true, seen: true, attempts: answered(3, T0 - 47 * HOUR) }),
  (s) => ({ ...s, today: { ...s.today, days: ['2026-11-18', '2026-11-19'] }, app: { ...s.app, welcomed: true } }),
);
const oldText = (s: SaveV1): string => JSON.stringify(old.toStored(old.sanitize(toLegacy(s))));
const baseText = oldText(base);

/** both versions played after the import: the preview save (as the preview stored it) and the old app's text */
function bothPlayed(
  preview: (s: SaveV1) => SaveV1,
  legacy: (s: SaveV1) => SaveV1,
): { adapter: MemoryAdapter; previewSave: SaveV1; liveText: string } {
  const imported: SaveV1 = {
    ...base,
    meta: { createdAt: T0, importedFrom: 'stillgrid-training', liveFingerprint: fingerprint(baseText) },
  };
  const previewSave = preview(imported);
  const liveText = oldText(legacy(base));
  const adapter = memoryAdapter(
    { [NEXT_KEYS.save]: JSON.stringify(previewSave), [LIVE_KEYS.store]: liveText },
    { allowLiveKeys: true },
  );
  return { adapter, previewSave, liveText };
}
const stored = (a: MemoryAdapter, key: string): SaveV1 => {
  const p = parseSave(a.data.get(key) ?? null);
  if (p.kind !== 'ok') throw new Error(key + ' is not a save');
  return p.save;
};
/** the old app's own view of the live key (a rollback shows this) */
const oldView = (a: MemoryAdapter) =>
  old.toStored(old.sanitize(JSON.parse(a.data.get(LIVE_KEYS.store) ?? '{}'))) as {
    lessons: Record<string, { mastered: boolean; stage: string }>;
  };

describe('the switch, when the player used both versions after the preview imported (review B3)', () => {
  it('the review’s case: Scanning mastered in the preview, Notes mastered in the old app: both are mastered', () => {
    const { adapter } = bothPlayed(
      (s) =>
        apply(s, set('scan', { stage: 'done', mastered: true, passed: true }), (x) => ({
          ...x,
          rev: 5,
          updatedAt: T0 + HOUR,
        })),
      (s) => apply(s, set('notes', { stage: 'done', mastered: true, passed: true })),
    );
    const r = runSwitchMigration(adapter, T0 + 10 * HOUR);
    expect(r).toMatchObject({ source: 'merge', done: true });
    for (const s of [r.save, stored(adapter, NEXT_KEYS.save)]) {
      expect(lesson(s, 'scan')?.mastered).toBe(true);
      expect(lesson(s, 'notes')?.mastered).toBe(true);
    }
    // and the old app (a rollback) shows both too
    expect(oldView(adapter).lessons.scan?.mastered).toBe(true);
    expect(oldView(adapter).lessons.notes?.mastered).toBe(true);
  });

  it('stages: per skill the furthest stage and every step reached, from either side; every answer kept', () => {
    const { adapter } = bothPlayed(
      (s) =>
        apply(
          s,
          set('xwing', { stage: 'apply', learned: true, drilled: true, seen: true, attempts: answered(5, T0 + HOUR) }),
          set('scan', {
            stage: 'apply',
            drilled: true,
            attempts: [...answered(4, T0 - 48 * HOUR), ...answered(2, T0 + HOUR)],
          }),
          set('kite', { warm: true, step: 3, seen: true }),
          (x) => ({ ...x, rev: 3, updatedAt: T0 + 2 * HOUR }),
        ),
      (s) =>
        apply(
          s,
          set('xwing', { stage: 'drill', learned: true, seen: true, attempts: answered(3, T0 + 5 * HOUR) }),
          set('scan', {
            stage: 'drill',
            applyDone: ['a1b2'],
            applyIdx: 2,
            attempts: [...answered(4, T0 - 48 * HOUR), ...answered(3, T0 + 6 * HOUR)],
          }),
          set('kite', { stage: 'drill', learned: true, seen: true }),
        ),
    );
    const s = runSwitchMigration(adapter, T0 + 10 * HOUR).save;
    expect(lesson(s, 'xwing')).toMatchObject({ stage: 'apply', learned: true, drilled: true });
    expect(lesson(s, 'xwing')?.attempts).toHaveLength(8);
    // the answers from before the import are on both sides once: kept once
    expect(lesson(s, 'scan')?.attempts).toHaveLength(9);
    expect(lesson(s, 'scan')).toMatchObject({ stage: 'apply', drilled: true, applyDone: ['a1b2'], applyIdx: 2 });
    expect(lesson(s, 'kite')).toMatchObject({ stage: 'drill', learned: true, warm: true, step: 3 });
    // in time order
    const times = lesson(s, 'scan')?.attempts.map((a) => a.time) ?? [];
    expect(times).toEqual([...times].sort((a, b) => a - b));
  });

  it('review ladders: the best Spot level from either side; the stream (and Keep sharp) where it got furthest', () => {
    const { adapter } = bothPlayed(
      (s) =>
        apply(
          s,
          set('nakedsingle', { spot: spot({ level: 3, best: 3, n: 4, got: 4, fast: 9, fast2: 30, streak: 4 }) }),
          (x) => ({
            ...x,
            learn: { ...x.learn, keep: { n: 12, id: 'scan', sn: 3, streak: 5 } },
            rev: 2,
            updatedAt: T0 + HOUR,
          }),
        ),
      (s) =>
        apply(s, set('nakedsingle', { spot: spot({ level: 2, best: 2, n: 9, got: 6, fast: 14, streak: 2 }) }), (x) => ({
          ...x,
          learn: { ...x.learn, keep: { n: 7, id: 'notes', sn: 1, streak: 1 } },
        })),
    );
    const s = runSwitchMigration(adapter, T0 + 10 * HOUR).save;
    expect(lesson(s, 'nakedsingle')?.spot).toMatchObject({
      best: 3,
      n: 9,
      got: 6,
      fast: 9,
      fast2: 30, // the live app has no best for speed 2
    });
    expect(s.learn.keep).toMatchObject({ n: 12, id: 'scan' });
  });

  it('each speed keeps the faster best of the two saves', () => {
    const side = (bests: Partial<SpotProgress>) => {
      const s = freshSave(T0);
      s.learn.lessons.kite = { ...freshLesson(), spot: { ...spot({ level: 3, best: 3 }), ...bests } };
      return s;
    };
    const a = side({ fast: 9, fast2: 30 });
    const b = side({ fast: 14, fast2: 21, fast3: 40 });
    for (const [x, y] of [
      [a, b],
      [b, a],
    ] as const)
      expect(lesson(mergeSaves(x, y, 'app', T0), 'kite')?.spot).toMatchObject({ fast: 9, fast2: 21, fast3: 40 });
  });

  it('stats and streak: the best of both; days from both', () => {
    const { adapter } = bothPlayed(
      (s) =>
        apply(s, recordSolve(0, 300), recordSolve(0, 200), (x) => ({
          ...x,
          today: {
            days: [...x.today.days, '2026-11-21'],
            streak: { days: ['2026-11-21'], did: { '2026-11-21': ['play'] } },
          },
          rev: 4,
          updatedAt: T0 + 30 * HOUR,
        })),
      (s) => ({
        ...s,
        today: {
          days: [...s.today.days, '2026-11-22'],
          streak: { days: ['2026-11-21', '2026-11-22'], did: { '2026-11-21': ['lesson'], '2026-11-22': ['spot'] } },
        },
      }),
    );
    const s = runSwitchMigration(adapter, T0 + 60 * HOUR).save;
    expect(s.stats).toEqual({ solved: [2, 0, 0, 0], best: [200, null, null, null] });
    expect(s.today.days).toEqual(['2026-11-18', '2026-11-19', '2026-11-21', '2026-11-22']);
    expect(s.today.streak.days).toEqual(['2026-11-21', '2026-11-22']);
    expect([...(s.today.streak.did['2026-11-21'] ?? [])].sort()).toEqual(['lesson', 'play']);
  });

  it('settings and the open puzzle come from the side used last; the other side’s copies stay parked', () => {
    // the old app was used last (an answer after the preview's last save)
    const { adapter, previewSave, liveText } = bothPlayed(
      (s) =>
        apply(
          s,
          (x) => ({
            ...x,
            settings: { ...x.settings, sound: true },
            play: { ...x.play, n: [3, 0, 0, 0], cur: [2, -1, -1, -1] },
          }),
          setPlayGame(0, 2, game(100, 5)),
          (x) => ({ ...x, app: { ...x.app, intro: 'done' }, rev: 6, updatedAt: T0 + 2 * HOUR }),
        ),
      (s) =>
        apply(
          s,
          (x) => ({
            ...x,
            settings: { ...x.settings, theme: 'dark' },
            play: { ...x.play, n: [5, 1, 0, 0], cur: [4, -1, -1, -1] },
          }),
          setPlayGame(0, 4, game(40, 7)),
          set('notes', { attempts: [...answered(3, T0 - 47 * HOUR), { ok: true, time: T0 + 3 * HOUR }] }),
        ),
    );
    const s = runSwitchMigration(adapter, T0 + 10 * HOUR).save;
    expect(s.settings).toMatchObject({ theme: 'dark', sound: false });
    // only the new app has the intro: from the preview
    expect(s.app.intro).toBe('done');
    expect(s.play.cur).toEqual([4, -1, -1, -1]);
    expect(s.play.n).toEqual([5, 1, 0, 0]);
    expect((s.play.games[playGameKey(0, 4)] as PlayGameSave).elapsed).toBe(40);
    // both originals are on disk, untouched
    expect(canon(stored(adapter, PREVIEW_ASIDE_KEY))).toBe(canon(previewSave));
    expect(adapter.data.get(OLD_APP_ASIDE_KEY)).toBe(liveText);
  });

  it('the preview used last (it saved after the old app’s last practice day): its settings and puzzle', () => {
    const { adapter } = bothPlayed(
      (s) =>
        apply(
          s,
          (x) => ({
            ...x,
            settings: { ...x.settings, sound: true },
            play: { ...x.play, n: [3, 0, 0, 0], cur: [2, -1, -1, -1] },
          }),
          setPlayGame(0, 2, game(100, 5)),
          (x) => ({ ...x, rev: 6, updatedAt: Date.UTC(2026, 10, 25, 12) }),
        ),
      (s) =>
        apply(
          s,
          (x) => ({
            ...x,
            settings: { ...x.settings, theme: 'dark' },
            play: { ...x.play, n: [5, 0, 0, 0], cur: [4, -1, -1, -1] },
          }),
          setPlayGame(0, 4, game(40, 7)),
          (x) => ({ ...x, today: { ...x.today, days: [...x.today.days, '2026-11-21'] } }),
        ),
    );
    const s = runSwitchMigration(adapter, Date.UTC(2026, 10, 26)).save;
    expect(s.settings).toMatchObject({ theme: 'auto', sound: true });
    expect(s.play.cur).toEqual([2, -1, -1, -1]);
    expect(s.play.n).toEqual([5, 0, 0, 0]);
    expect((s.play.games[playGameKey(0, 2)] as PlayGameSave).elapsed).toBe(100);
  });

  it('a preview that changed nothing since it imported: the old app’s side counts as the newer one', () => {
    const { adapter } = bothPlayed(
      (s) => ({ ...s, rev: 0, updatedAt: T0 }),
      (s) => ({ ...s, settings: { ...s.settings, sound: true } }),
    );
    expect(runSwitchMigration(adapter, T0 + HOUR).save.settings.sound).toBe(true);
  });

  it('a retry after a failed write makes the same save (from the parked copies)', () => {
    const { adapter } = bothPlayed(
      (s) => apply(s, set('scan', { stage: 'done', mastered: true }), (x) => ({ ...x, rev: 5, updatedAt: T0 + HOUR })),
      (s) => apply(s, set('notes', { stage: 'done', mastered: true })),
    );
    const setKey = adapter.set.bind(adapter);
    let failMark = true;
    adapter.set = (k, v) => (k === NEXT_KEYS.switched && failMark ? false : setKey(k, v));
    const first = runSwitchMigration(adapter, T0 + 10 * HOUR);
    expect(first.done).toBe(false);
    failMark = false;
    const again = runSwitchMigration(adapter, T0 + 10 * HOUR);
    expect(again).toMatchObject({ source: 'merge', done: true });
    expect(canon(again.save)).toBe(canon(first.save));
  });

  it('if the old app’s save can’t be parked, nothing is switched', () => {
    const { adapter, liveText, previewSave } = bothPlayed(
      (s) => ({ ...s, rev: 2, updatedAt: T0 + HOUR }),
      (s) => apply(s, set('notes', { mastered: true, stage: 'done' })),
    );
    const setKey = adapter.set.bind(adapter);
    adapter.set = (k, v) => (k === OLD_APP_ASIDE_KEY ? false : setKey(k, v));
    expect(runSwitchMigration(adapter, T0 + HOUR).done).toBe(false);
    expect(adapter.data.get(LIVE_KEYS.store)).toBe(liveText);
    expect(canon(stored(adapter, NEXT_KEYS.save))).toBe(canon(previewSave));
  });
});

describe('mergeSaves', () => {
  const full = apply(
    base,
    set('xwing', {
      stage: 'apply',
      learned: true,
      drilled: true,
      warm: true,
      seen: true,
      attempts: answered(6, T0),
      recent: ['xwing:drill:1', 'xwing:drill:2'],
      applyDone: ['k1'],
      applyIdx: 1,
      watchFrame: 4,
      watchStep: 'look',
      spot: spot({ level: 2, best: 3, n: 5, got: 2, fast: 20, fast2: 31 }),
    }),
    set('scan', { stage: 'done', mastered: true, passed: true, cheer: true }),
    recordSolve(1, 250),
    (s) => ({ ...s, app: { ...s.app, intro: 'skipped' }, settings: { ...s.settings, showTimer: false } }),
  );

  it('a save merged with itself is the same save (a rollback and back with no play changes nothing)', () => {
    for (const recent of ['app', 'live'] as const) {
      const m = mergeSaves(full, fromLegacy(toLegacy(full), { now: T0 }), recent, T0);
      const strip = (s: SaveV1) => ({ ...s, rev: 0, updatedAt: 0 });
      expect(canon(strip(m))).toBe(canon(strip(full)));
    }
  });

  it('nothing mastered, learned or answered on either side disappears (every pair of skills)', () => {
    const ids = ['scan', 'notes', 'xwing', 'kite', 'er'];
    for (const a of ids)
      for (const b of ids) {
        const A = apply(base, set(a, { mastered: true, stage: 'done', attempts: answered(2, T0 + HOUR) }));
        const B = apply(base, set(b, { learned: true, attempts: answered(2, T0 + 2 * HOUR) }));
        for (const recent of ['app', 'live'] as const) {
          const m = mergeSaves(A, B, recent, T0);
          expect(lesson(m, a)?.mastered).toBe(true);
          expect(lesson(m, b)?.learned).toBe(true);
          expect(lesson(m, a)?.attempts.length).toBeGreaterThanOrEqual(2);
          expect(lesson(m, b)?.attempts.length).toBeGreaterThanOrEqual(2);
        }
      }
  });

  it('which side was used last: the old app only when it has an answer or a practice day after the app’s last save', () => {
    const app = { ...base, rev: 3, updatedAt: T0 + 5 * HOUR };
    expect(liveIsMoreRecent(app, base)).toBe(false);
    expect(liveIsMoreRecent(app, apply(base, set('kite', { attempts: [{ ok: true, time: T0 + 6 * HOUR }] })))).toBe(
      true,
    );
    expect(liveIsMoreRecent(app, { ...base, today: { ...base.today, days: ['2026-11-22'] } })).toBe(true);
    // the same day as the app's last save: can't tell, so the old app (it was the app players used)
    expect(liveIsMoreRecent(app, { ...base, today: { ...base.today, days: ['2026-11-20'] } })).toBe(true);
    expect(liveIsMoreRecent({ ...app, rev: 0 }, base)).toBe(true);
  });
});
