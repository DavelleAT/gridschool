// Recovery when gsnext.save is broken, missing or empty (review 4, A1): the newest copy on the device wins. After the
// switch every write also keeps the old app's key ('stillgrid-training') in step, and the last-good copy holds the latest
// save too (Codex R1 #4); either can be behind when its write was refused, so recovery merges them. Recovery must never
// go back to yesterday's progress when a newer copy is right there, and must never bring back progress the player chose
// to erase.
import { describe, expect, it } from 'vitest';
import { markPractice, recordSolve, startOver, updateLesson } from './actions';
import { makeBackupCode } from './backup';
import { LIVE_KEYS, NEXT_KEYS } from './ids';
import { fingerprint } from './live';
import { freshSave, parseSave } from './model';
import { memoryAdapter, type MemoryAdapter } from './storage';
import { SaveStore } from './store';
import { PREVIEW_ASIDE_KEY } from './switch';

const mastered = (id: string) => updateLesson(id, (L) => ({ ...L, mastered: true, stage: 'done' }));

/** the live key (the old app's copy) as the old app would read it */
const liveLessons = (a: MemoryAdapter): Record<string, { mastered?: boolean }> =>
  (JSON.parse(a.data.get(LIVE_KEYS.store) ?? '{}') as { lessons?: Record<string, { mastered?: boolean }> }).lessons ??
  {};

/** A player after the switch: one puzzle solved (saved), then Scanning mastered (saved). */
function played(): MemoryAdapter {
  const a = memoryAdapter();
  const s = new SaveStore({ adapter: a });
  s.update(recordSolve(0, 100));
  expect(s.flush()).toBe(true);
  s.update(mastered('scan'));
  expect(s.flush()).toBe(true);
  s.dispose(false);
  return a;
}

describe('recovery keeps the newest copy (A1)', () => {
  it('the setup: the save, the last-good copy and the old app’s copy all have the mastery (Codex R1 #4)', () => {
    const a = played();
    const main = parseSave(a.data.get(NEXT_KEYS.save) ?? null);
    const lastGood = parseSave(a.data.get(NEXT_KEYS.lastGood) ?? null);
    expect(main.kind === 'ok' && main.save.learn.lessons.scan?.mastered).toBe(true);
    expect(lastGood.kind === 'ok' && lastGood.save.learn.lessons.scan?.mastered).toBe(true);
    expect(liveLessons(a).scan?.mastered).toBe(true);
  });

  const corruptions: [string, (a: MemoryAdapter) => void][] = [
    ['broken JSON', (a) => a.data.set(NEXT_KEYS.save, '{"schema":1,"learn":')],
    ['gone', (a) => a.data.delete(NEXT_KEYS.save)],
    ['an empty schema-only object', (a) => a.data.set(NEXT_KEYS.save, '{"schema":1}')],
    ['schema 1 with empty sections', (a) => a.data.set(NEXT_KEYS.save, '{"schema":1,"learn":{},"play":{}}')],
  ];
  for (const [name, corrupt] of corruptions)
    it('gsnext.save ' + name + ': the mastery stays, in the save and in the old app’s copy', () => {
      const a = played();
      corrupt(a);
      const store = new SaveStore({ adapter: a });
      expect(store.get().learn.lessons.scan?.mastered).toBe(true);
      // the new app's own extras come from the last-good copy
      expect(store.get().stats.solved[0]).toBe(1);
      const saved = parseSave(a.data.get(NEXT_KEYS.save) ?? null);
      expect(saved.kind === 'ok' && saved.save.learn.lessons.scan?.mastered).toBe(true);
      expect(liveLessons(a).scan?.mastered).toBe(true);
      // and it reads the same after another visit
      store.dispose();
      expect(new SaveStore({ adapter: a }).get().learn.lessons.scan?.mastered).toBe(true);
    });

  /** gsnext.save with its learn section swapped for `learn` (the rest as written) */
  const damageLearn = (a: MemoryAdapter, learn: unknown) => {
    const raw = JSON.parse(a.data.get(NEXT_KEYS.save) ?? '{}') as Record<string, unknown>;
    a.data.set(NEXT_KEYS.save, JSON.stringify({ ...raw, learn }));
  };

  it('R1-C1: a schema 1 save whose learn section is only {lessons:{scan:null}} is damaged: the mirror keeps the mastery', () => {
    const a = memoryAdapter();
    const s = new SaveStore({ adapter: a });
    s.update(mastered('scan'));
    expect(s.flush()).toBe(true);
    s.dispose(false);
    damageLearn(a, { lessons: { scan: null } });
    const damaged = a.data.get(NEXT_KEYS.save);
    const store = new SaveStore({ adapter: a });
    expect(store.get().learn.lessons.scan?.mastered).toBe(true);
    expect(store.status.recovered).toBe(true);
    const saved = parseSave(a.data.get(NEXT_KEYS.save) ?? null);
    expect(saved.kind === 'ok' && saved.save.learn.lessons.scan?.mastered).toBe(true);
    expect(liveLessons(a).scan?.mastered).toBe(true);
    // the damaged copy is kept aside, not lost
    expect(a.data.get(NEXT_KEYS.corrupt)).toBe(damaged);
  });

  it('R1-C1: damaged skill records (null, empty, an array, a missing skill) are recovery cases, never empty progress', () => {
    const full = parseSave(played().data.get(NEXT_KEYS.save) ?? null);
    if (full.kind !== 'ok') throw new Error('no save');
    const text = (lessons: Record<string, unknown>) =>
      JSON.stringify({ ...full.save, learn: { ...full.save.learn, lessons } });
    const withoutScan: Record<string, unknown> = { ...full.save.learn.lessons };
    delete withoutScan.scan;
    for (const lessons of [
      { ...full.save.learn.lessons, scan: null },
      { ...full.save.learn.lessons, scan: {} },
      { ...full.save.learn.lessons, scan: [] },
      { ...full.save.learn.lessons, scan: { stage: 'done', mastered: 'yes', attempts: [] } },
      withoutScan,
    ])
      expect(parseSave(text(lessons)).kind).toBe('unreadable');
    // every save this app has written since schema 1 began still reads: the full save, and one from before the intro
    // flag and the best time kept with a solved puzzle (optional fields added later)
    expect(parseSave(JSON.stringify(full.save)).kind).toBe('ok');
    const oldApp: Record<string, unknown> = { ...full.save.app };
    delete oldApp.intro;
    expect(parseSave(JSON.stringify({ ...full.save, app: oldApp })).kind).toBe('ok');
  });

  it('R1-C1: what the damaged save still holds is kept too (a solve only it has)', () => {
    const a = played();
    const raw = JSON.parse(a.data.get(NEXT_KEYS.save) ?? '{}') as { stats: { solved: number[] } };
    raw.stats.solved[0] = 5;
    a.data.set(NEXT_KEYS.save, JSON.stringify({ ...raw, learn: { lessons: { scan: null } } }));
    const store = new SaveStore({ adapter: a });
    expect(store.get().learn.lessons.scan?.mastered).toBe(true);
    expect(store.get().stats.solved[0]).toBe(5);
  });

  for (const [name, corrupt] of corruptions)
    it('R1-C4: gsnext.save ' + name + ' after a write that held a solve and a mastery: both stay', () => {
      const a = memoryAdapter();
      const s = new SaveStore({ adapter: a });
      s.update(mastered('scan'));
      s.update(recordSolve(0, 123));
      expect(s.flush()).toBe(true);
      s.dispose(false);
      corrupt(a);
      const store = new SaveStore({ adapter: a });
      expect(store.get().learn.lessons.scan?.mastered).toBe(true);
      expect(store.get().stats).toMatchObject({ solved: [1, 0, 0, 0], best: [123, null, null, null] });
    });

  it('a schema-only object is not a save: it is kept aside and the visit says it recovered', () => {
    const a = played();
    a.data.set(NEXT_KEYS.save, '{"schema":1}');
    const store = new SaveStore({ adapter: a });
    expect(store.status.recovered).toBe(true);
    expect(a.data.get(NEXT_KEYS.corrupt)).toBe('{"schema":1}');
    expect(parseSave('{"schema":1}').kind).toBe('unreadable');
  });

  it('the first look (before this tab knows it saves) already shows the recovered mastery', () => {
    const a = played();
    a.data.set(NEXT_KEYS.save, 'garbage');
    const store = new SaveStore({
      adapter: a,
      writer: {
        state: 'starting',
        start: () => undefined,
        takeOver: () => undefined,
        holds: () => false,
        release: () => undefined,
        stop: () => undefined,
      },
    });
    expect(store.status.writer).toBe('starting');
    expect(store.get().learn.lessons.scan?.mastered).toBe(true);
    // a tab that doesn't save writes nothing
    expect(a.data.get(NEXT_KEYS.save)).toBe('garbage');
  });

  it('the old app’s copy refused while the save went in: recovery keeps what either copy has', () => {
    const a = memoryAdapter();
    const s = new SaveStore({ adapter: a });
    s.update(mastered('scan'));
    s.flush();
    // storage now refuses the old app's key (only)
    const set = a.set.bind(a);
    a.set = (k, v) => (k === LIVE_KEYS.store ? false : set(k, v));
    s.update(mastered('notes'));
    expect(s.flush()).toBe(false); // told: the old app's copy is behind
    s.update(mastered('nakedsingle'));
    s.flush();
    s.dispose(false);
    a.set = set;
    // the save is lost; the last-good copy has Scanning and Notes, the old app's copy only Scanning
    a.data.set(NEXT_KEYS.save, '{broken');
    const store = new SaveStore({ adapter: a });
    expect(store.get().learn.lessons.scan?.mastered).toBe(true);
    expect(store.get().learn.lessons.notes?.mastered).toBe(true);
    expect(liveLessons(a).notes?.mastered).toBe(true);
  });

  it('a Start over is not undone by a broken save: no copy brings the old progress back', () => {
    const a = played();
    a.data.set(NEXT_KEYS.corrupt, 'an old unreadable save');
    a.data.set(PREVIEW_ASIDE_KEY, a.data.get(NEXT_KEYS.save) ?? '');
    const s = new SaveStore({ adapter: a });
    expect(s.startOver()).toBe(true);
    expect(s.get().learn.lessons.scan?.mastered).toBe(false);
    // the copies kept aside go too ("every lesson, streak and puzzle on this phone goes")
    expect(a.data.has(NEXT_KEYS.corrupt)).toBe(false);
    expect(a.data.has(PREVIEW_ASIDE_KEY)).toBe(false);
    s.dispose(false);
    a.data.set(NEXT_KEYS.save, '{broken');
    const store = new SaveStore({ adapter: a });
    expect(store.get().learn.lessons.scan?.mastered).toBe(false);
    expect(store.get().stats.solved[0]).toBe(0);
    expect(liveLessons(a).scan?.mastered).toBe(false);
  });

  describe('R1-C6: the old app’s copy refused during a Start over or a restore', () => {
    /** storage refuses only the old app's key; returns the undo */
    const refuseLive = (a: MemoryAdapter) => {
      const set = a.set.bind(a);
      a.set = (k, v) => (k === LIVE_KEYS.store ? false : set(k, v));
      return () => {
        a.set = set;
      };
    };
    const kiteCode = () => makeBackupCode(mastered('kite')(freshSave()));
    const replacements: [string, (s: SaveStore) => Promise<void>][] = [
      [
        'Start over',
        (s) => {
          expect(s.startOver()).toBe(true);
          return Promise.resolve();
        },
      ],
      [
        'a restore',
        async (s) => {
          const check = await s.checkRestore(await kiteCode());
          if (!check.ok) throw new Error(check.message);
          expect(s.applyRestore(check).ok).toBe(true);
        },
      ],
    ];
    for (const [name, replace] of replacements) {
      it(name + ': a broken save later can’t bring the old progress back', async () => {
        const a = played();
        const s = new SaveStore({ adapter: a });
        const allow = refuseLive(a);
        await replace(s);
        // the old app's copy refused it: a failed save, said as on main (Codex re-review #6)
        expect(s.status.saveFailed).toBe(true);
        expect(liveLessons(a).scan?.mastered).toBe(true); // the old app's copy is still behind
        s.dispose(false);
        allow();
        a.data.set(NEXT_KEYS.save, '{broken');
        const store = new SaveStore({ adapter: a });
        expect(store.get().learn.lessons.scan?.mastered).toBe(false);
        expect(store.get().stats.solved[0]).toBe(0);
        // and the old app's copy caught up as this visit started
        expect(liveLessons(a).scan?.mastered).toBe(false);
      });

      it(name + ': the next visit doesn’t take the old app’s stale copy for the old app’s own play', async () => {
        const a = played();
        const s = new SaveStore({ adapter: a });
        const allow = refuseLive(a);
        await replace(s);
        s.dispose(false);
        allow();
        const store = new SaveStore({ adapter: a });
        expect(store.get().learn.lessons.scan?.mastered).toBe(false);
        expect(liveLessons(a).scan?.mastered).toBe(false);
      });

      it(
        name +
          ': the failed save clears once the old app’s copy is written again, with no change needed (Codex re-review #6)',
        async () => {
          const a = played();
          const s = new SaveStore({ adapter: a });
          const allow = refuseLive(a);
          await replace(s);
          expect(s.status.saveFailed).toBe(true);
          expect(s.flush()).toBe(false);
          allow();
          expect(s.flush()).toBe(true);
          expect(s.status.saveFailed).toBe(false);
          expect(liveLessons(a).scan?.mastered).toBe(false);
          s.dispose(false);
        },
      );

      it(name + ': the old app’s copy is written again on later saves, quietly, once storage takes it', async () => {
        const a = played();
        const s = new SaveStore({ adapter: a });
        const allow = refuseLive(a);
        await replace(s);
        allow();
        s.update(markPractice('lesson'));
        expect(s.flush()).toBe(true);
        expect(liveLessons(a).scan?.mastered).toBe(false);
        expect(a.data.get(NEXT_KEYS.liveSync)).toBe(fingerprint(a.data.get(LIVE_KEYS.store) ?? ''));
        s.dispose(false);
      });
    }
  });

  it('a Start over whose write is refused changes nothing and says so', () => {
    const a = played();
    const s = new SaveStore({ adapter: a });
    a.fail = true;
    expect(s.startOver()).toBe(false);
    expect(s.get().learn.lessons.scan?.mastered).toBe(true);
    a.fail = false;
    s.dispose();
    expect(new SaveStore({ adapter: a }).get().learn.lessons.scan?.mastered).toBe(true);
  });

  it('a Start over keeps the settings, as before', () => {
    const a = played();
    const s = new SaveStore({ adapter: a });
    s.setSettings({ sound: true });
    expect(s.startOver()).toBe(true);
    expect(s.get().settings.sound).toBe(true);
    expect(s.get().app.welcomed).toBe(false);
    // and the recipe the screens used still means the same thing
    expect(startOver(s.get()).learn.lessons.scan?.mastered).toBe(false);
  });
});
