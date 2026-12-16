// The switch migration (plan step 8): OWN_LIVE_KEYS is on since the switch; the preview (/next/) ran with it off.
import { describe, expect, it } from 'vitest';
import { canon, loadOldApp, oldTabGuard, undamaged, viaJSON } from './__tests__/oldApp';
import { memoryTabs, settle } from './__tests__/tabs';
import { markPractice, recordSolve, updateLesson } from './actions';
import { SHAPES } from './__tests__/shapes';
import { OWN_LIVE_KEYS } from './config';
import { LIVE_KEYS, NEXT_KEYS } from './ids';
import { fingerprint } from './live';
import { parseSave, toLegacy } from './model';
import { memoryAdapter, type MemoryAdapter } from './storage';
import { SaveStore } from './store';
import { OLD_APP_ASIDE_KEY, PREVIEW_ASIDE_KEY, reconcileFromLive, runSwitchMigration } from './switch';
import type { SaveV1 } from './types';
import { LIVE_CLAIM_PREFIX, tabWriter } from './writer';

const old = loadOldApp();
/** the live app's load (readProgress) over just these keys */
function oldRead(entries: Record<string, string>): unknown {
  for (const k of Object.keys(old.mem)) Reflect.deleteProperty(old.mem, k);
  Object.assign(old.mem, entries);
  return old.readProgress();
}
const v7 = JSON.stringify(SHAPES.find((s) => s.name === 'v7-full')?.save);
const v3 = JSON.stringify(SHAPES.find((s) => s.name === 'v3-real')?.save);
const owning = (init: Record<string, string> = {}): MemoryAdapter => memoryAdapter(init, { allowLiveKeys: true });
/** a preview tester's save: imported from the live text, then played on in the preview */
function previewOver(liveText: string): Record<string, string> {
  const a = memoryAdapter({ [LIVE_KEYS.store]: liveText }, { allowLiveKeys: false });
  const s = new SaveStore({ adapter: a, ownLiveKeys: false });
  s.update((x) => ({ ...x, stats: { solved: [4, 0, 0, 0], best: [120, null, null, null] } }));
  s.setSettings({ numbersLeft: false });
  s.update((x) => ({ ...x, app: { ...x.app, intro: 'done' } }));
  s.dispose();
  return Object.fromEntries(a.data);
}

describe('the flag', () => {
  it('is on (the switch, plan step 8)', () => {
    expect(OWN_LIVE_KEYS).toBe(true);
  });
  it('off (the preview), the store never runs the migration nor writes the live key', () => {
    const adapter = memoryAdapter({ [LIVE_KEYS.store]: v7, [LIVE_KEYS.oldStore]: v3 }, { allowLiveKeys: false });
    const store = new SaveStore({ adapter, writeDelay: 0, ownLiveKeys: false });
    store.setSettings({ sound: true });
    store.flush();
    expect(store.status.loadedFrom).toBe('live');
    expect(adapter.data.get(NEXT_KEYS.switched)).toBeUndefined();
    expect(adapter.data.get(LIVE_KEYS.store)).toBe(v7);
    expect(adapter.data.get(LIVE_KEYS.oldStore)).toBe(v3);
  });
});

describe('with the flag on (the switch)', () => {
  it('a live player (no preview save): the live save comes over and the live key is rewritten in its format', async () => {
    const adapter = owning({
      [LIVE_KEYS.store]: v7,
      [LIVE_KEYS.oldStore]: v3,
      [LIVE_KEYS.tab]: '1:x',
      [LIVE_KEYS.tabRequest]: '{}',
    });
    // a live tab's claim is there: the new app asks it to hand over, then takes it when nobody answers
    const store = new SaveStore({
      adapter,
      ownLiveKeys: true,
      writer: tabWriter(adapter, { liveTabKeys: true, handoffMs: 10 }),
    });
    expect(store.status.writer).toBe('starting');
    await settle(40);
    expect(store.status.loadedFrom).toBe('switch');
    expect(canon(toLegacy(store.get()))).toBe(canon(viaJSON(old.toStored(old.sanitize(undamaged(JSON.parse(v7)))))));
    expect(adapter.data.get(NEXT_KEYS.switched)).toBe('1');
    // the live app (a rollback) reads the rewritten key as the same progress
    const rewritten = adapter.data.get(LIVE_KEYS.store) ?? '';
    expect(canon(viaJSON(old.toStored(old.sanitize(JSON.parse(rewritten)))))).toBe(canon(toLegacy(store.get())));
    // the old key is gone; the live app's tab claim is the new app's now (a live tab can't save)
    expect(adapter.data.has(LIVE_KEYS.oldStore)).toBe(false);
    expect(adapter.data.get(LIVE_KEYS.tab)?.startsWith(LIVE_CLAIM_PREFIX)).toBe(true);
  });

  it('only the old v1 key: it comes over and goes', () => {
    const adapter = owning({ [LIVE_KEYS.oldStore]: v3 });
    const r = runSwitchMigration(adapter, 1);
    expect(r).toMatchObject({ source: 'live', done: true });
    expect(r.save.meta.importedFrom).toBe('stillgrid-training-v1');
    expect(adapter.data.has(LIVE_KEYS.oldStore)).toBe(false);
    expect(adapter.data.has(LIVE_KEYS.store)).toBe(true);
  });

  it('a preview tester who kept going in the preview (live save unchanged since import): the preview save wins', () => {
    const adapter = owning(previewOver(v7));
    const r = runSwitchMigration(adapter, 1);
    expect(r.source).toBe('preview');
    expect(r.save.stats.solved[0]).toBe(4);
    expect(r.save.settings.numbersLeft).toBe(false);
    expect(adapter.data.get(LIVE_KEYS.store)).toBe(JSON.stringify(toLegacy(r.save)));
  });

  it('a preview tester who went back to the live app: the two are merged, both originals are kept aside', () => {
    const init = previewOver(v7);
    const played = JSON.stringify({ ...(JSON.parse(v7) as object), days: ['2026-12-07'], v: 7 });
    init[LIVE_KEYS.store] = played;
    const adapter = owning(init);
    const r = runSwitchMigration(adapter, 1);
    expect(r.source).toBe('merge');
    // the live app's new day, and the days the preview had (merge.test.ts has the rest of the merge)
    expect(r.save.today.days).toContain('2026-12-07');
    expect(r.save.today.days.length).toBeGreaterThan(1);
    expect(adapter.data.get(OLD_APP_ASIDE_KEY)).toBe(played);
    expect(r.save.meta.liveFingerprint).toBe(fingerprint(played));
    // the new app's own extras come along
    expect(r.save.stats.solved[0]).toBe(4);
    expect(r.save.settings.numbersLeft).toBe(false);
    expect(r.save.app.intro).toBe('done');
    expect(parseSave(adapter.data.get(PREVIEW_ASIDE_KEY) ?? null).kind).toBe('ok');
  });

  // every save shape the live app can hold comes over as the live app itself reads it, and the rewritten live key
  // reads back the same in the live app (a rollback keeps it all)
  for (const shape of SHAPES.filter((x) => x.save !== null))
    it(shape.name + ': comes over as the live app reads it; the rewritten key reads back the same', () => {
      const text = JSON.stringify(shape.save);
      const adapter = owning({ [LIVE_KEYS.store]: text });
      const store = new SaveStore({ adapter, ownLiveKeys: true });
      expect(store.status).toMatchObject({ loadedFrom: 'switch', canSave: true });
      // (as the live app reads it once damage is taken out: legacy.ts reads damage as missing, R1 fix pass 4)
      const expected = canon(
        viaJSON(old.toStored(oldRead({ [LIVE_KEYS.store]: JSON.stringify(undamaged(shape.save)) }))),
      );
      expect(canon(toLegacy(store.get()))).toBe(expected);
      const rewritten = adapter.data.get(LIVE_KEYS.store) ?? '';
      expect(canon(viaJSON(old.toStored(oldRead({ [LIVE_KEYS.store]: rewritten }))))).toBe(expected);
      store.dispose(false);
    });

  it('nothing saved but a theme picked in the step 1 preview: the switch keeps that theme', () => {
    const r = runSwitchMigration(owning({ [NEXT_KEYS.theme]: 'dark' }), 1);
    expect(r).toMatchObject({ source: 'fresh', done: true });
    expect(r.save.settings.theme).toBe('dark');
  });

  it('nobody has played: a fresh save', () => {
    const r = runSwitchMigration(owning(), 1);
    expect(r).toMatchObject({ source: 'fresh', done: true });
  });

  it('runs once: the next load reads gsnext.save, and every write keeps the live key in step', () => {
    const adapter = owning({ [LIVE_KEYS.store]: v7 });
    new SaveStore({ adapter, ownLiveKeys: true }).dispose();
    const store = new SaveStore({ adapter, ownLiveKeys: true });
    expect(store.status.loadedFrom).toBe('save');
    store.setSettings({ theme: 'light', noteStyle: 'full' });
    store.flush();
    const live = JSON.parse(adapter.data.get(LIVE_KEYS.store) ?? '{}') as { theme: string; prefs: { marks: boolean } };
    expect(live.theme).toBe('light');
    expect(live.prefs.marks).toBe(false);
  });

  it('if gsnext.save cannot be written, the live keys are left as they were and it runs again next time', () => {
    const adapter = owning({ [LIVE_KEYS.store]: v7, [LIVE_KEYS.oldStore]: v3 });
    adapter.fail = true;
    const r = runSwitchMigration(adapter, 1);
    expect(r.done).toBe(false);
    expect(adapter.data.get(LIVE_KEYS.store)).toBe(v7);
    expect(adapter.data.get(LIVE_KEYS.oldStore)).toBe(v3);
    expect(adapter.data.has(NEXT_KEYS.switched)).toBe(false);
    adapter.fail = false;
    expect(runSwitchMigration(adapter, 2).done).toBe(true);
  });
});

describe('review 6: live-app tabs still open at the switch, and a rollback', () => {
  const start = (init: Record<string, string>) => {
    const tabs = memoryTabs(init);
    const adapter = tabs.tab({ allowLiveKeys: true });
    const store = new SaveStore({
      adapter,
      ownLiveKeys: true,
      writer: tabWriter(adapter, { liveTabKeys: true, handoffMs: 20 }),
    });
    return { tabs, adapter, store };
  };

  it('a live tab that doesn’t answer can’t save after the switch (the new app holds its claim)', async () => {
    const { tabs, store } = start({ [LIVE_KEYS.store]: v7, [LIVE_KEYS.tab]: 'old1' });
    await settle(60);
    expect(store.getStatus().canSave).toBe(true);
    expect(tabs.data.get(LIVE_KEYS.tab)?.startsWith(LIVE_CLAIM_PREFIX)).toBe(true);
    expect(oldTabGuard(tabs.data)('old1')).toBe(false);
  });

  it('a live tab that answers writes its last progress first, and the switch brings it over', async () => {
    const tabs = memoryTabs({ [LIVE_KEYS.store]: v7, [LIVE_KEYS.tab]: 'old1' });
    const oldTab = tabs.tab({ allowLiveKeys: true });
    // the live app's answerTabRequest: save, then pass the claim
    oldTab.watch((key) => {
      if (key !== LIVE_KEYS.tabRequest) return;
      const req = JSON.parse(oldTab.get(LIVE_KEYS.tabRequest) ?? '{}') as { from: string; to: string };
      if (req.from !== 'old1') return;
      oldTab.set(LIVE_KEYS.store, JSON.stringify({ ...(JSON.parse(v7) as object), days: ['2026-12-08'] }));
      oldTab.set(LIVE_KEYS.tab, req.to);
    });
    const adapter = tabs.tab({ allowLiveKeys: true });
    const store = new SaveStore({
      adapter,
      ownLiveKeys: true,
      writer: tabWriter(adapter, { liveTabKeys: true, handoffMs: 200 }),
    });
    await settle(60);
    expect(store.getStatus().canSave).toBe(true);
    expect(store.get().today.days).toEqual(['2026-12-08']);
    expect(oldTabGuard(tabs.data)('old1')).toBe(false);
  });

  it('a rolled-back live app asks for its claim back: the new app writes what it has, hands over, and stops saving', async () => {
    const { tabs, store } = start({ [LIVE_KEYS.store]: v7 });
    await settle(60);
    store.update(markPractice('lesson', true, new Date(2026, 11, 9, 10)));
    // the live app's requestTab
    const oldTab = tabs.tab({ allowLiveKeys: true });
    oldTab.set(LIVE_KEYS.tabRequest, JSON.stringify({ from: tabs.data.get(LIVE_KEYS.tab), to: 'old2' }));
    await settle();
    expect(tabs.data.get(LIVE_KEYS.tab)).toBe('old2');
    expect(oldTabGuard(tabs.data)('old2')).toBe(true);
    expect(store.getStatus().canSave).toBe(false);
    // what the new app had went to the live key first
    const live = JSON.parse(tabs.data.get(LIVE_KEYS.store) ?? '{}') as { days: string[] };
    expect(live.days).toContain('2026-12-09');
    // and nothing more is written there
    const before = tabs.data.get(LIVE_KEYS.store);
    store.update(markPractice('play'));
    store.flush();
    expect(tabs.data.get(LIVE_KEYS.store)).toBe(before);
  });
});

describe('review 7: a switch that stops halfway is finished safely', () => {
  const differs = (): Record<string, string> => {
    const init = previewOver(v7);
    init[LIVE_KEYS.store] = JSON.stringify({ ...(JSON.parse(v7) as object), days: ['2026-12-07'] });
    return init;
  };

  it('the completion mark fails: the retry keeps the original preview save aside, not the half-switched one', () => {
    const init = differs();
    const original = parseSave(init[NEXT_KEYS.save] ?? null);
    const adapter = owning(init);
    const set = adapter.set.bind(adapter);
    let failMark = true;
    adapter.set = (k, v) => (k === NEXT_KEYS.switched && failMark ? false : set(k, v));
    expect(runSwitchMigration(adapter, 1).done).toBe(false);
    failMark = false;
    const r = runSwitchMigration(adapter, 2);
    expect(r).toMatchObject({ source: 'merge', done: true });
    expect(r.save.today.days).toContain('2026-12-07');
    const aside = parseSave(adapter.data.get(PREVIEW_ASIDE_KEY) ?? null);
    expect(aside.kind === 'ok' && original.kind === 'ok' && canon(aside.save)).toBe(
      original.kind === 'ok' && canon(original.save),
    );
  });

  it('a broken preview save: recovery first (the last-good copy is what gets kept aside)', () => {
    const init = differs();
    init[NEXT_KEYS.lastGood] = init[NEXT_KEYS.save] ?? '';
    init[NEXT_KEYS.save] = '{"schema":1,';
    const adapter = owning(init);
    const r = runSwitchMigration(adapter, 1);
    expect(r.done).toBe(true);
    expect(adapter.data.get(NEXT_KEYS.corrupt)).toBe('{"schema":1,');
    const aside = parseSave(adapter.data.get(PREVIEW_ASIDE_KEY) ?? null);
    expect(aside.kind === 'ok' && aside.save.stats.solved[0]).toBe(4);
  });

  it('if the preview save can’t be kept aside, nothing is switched (and the store won’t write)', () => {
    const init = differs();
    const adapter = owning(init);
    const set = adapter.set.bind(adapter);
    adapter.set = (k, v) => (k === PREVIEW_ASIDE_KEY ? false : set(k, v));
    const r = runSwitchMigration(adapter, 1);
    expect(r.done).toBe(false);
    expect(adapter.data.get(NEXT_KEYS.save)).toBe(init[NEXT_KEYS.save]);
    expect(adapter.data.get(LIVE_KEYS.store)).toBe(init[LIVE_KEYS.store]);
    const store = new SaveStore({ adapter, ownLiveKeys: true, writer: tabWriter(adapter, { liveTabKeys: true }) });
    expect(store.getStatus().canSave).toBe(false);
    store.update(markPractice('lesson'));
    store.flush();
    expect(adapter.data.get(NEXT_KEYS.save)).toBe(init[NEXT_KEYS.save]);
  });
});

describe('verification blocker: the rebuild back after a rollback (flag off in the app)', () => {
  const openRebuild = (tabs: ReturnType<typeof memoryTabs>): SaveStore => {
    const adapter = tabs.tab({ allowLiveKeys: true });
    return new SaveStore({
      adapter,
      ownLiveKeys: true,
      writer: tabWriter(adapter, { liveTabKeys: true, handoffMs: 20 }),
    });
  };
  /** cutover, then the rolled-back live app takes the save and masters Notes there */
  const cutoverThenRollbackPlay = async () => {
    const tabs = memoryTabs({ [LIVE_KEYS.store]: v7 });
    const first = openRebuild(tabs);
    await settle(60);
    expect(first.getStatus()).toMatchObject({ loadedFrom: 'switch', canSave: true });
    first.update(recordSolve(1, 300)); // the new app's own stats: they stay
    first.setSettings({ numbersLeft: false });
    first.flush();
    // rollback: the live app asks for its claim and gets it
    const liveTab = tabs.tab({ allowLiveKeys: true });
    liveTab.set(LIVE_KEYS.tabRequest, JSON.stringify({ from: tabs.data.get(LIVE_KEYS.tab), to: 'old2' }));
    await settle();
    expect(first.getStatus().canSave).toBe(false);
    first.dispose(false);
    // the live app saves Notes mastery in its own format
    const live = JSON.parse(tabs.data.get(LIVE_KEYS.store) ?? '{}') as {
      lessons: Record<string, Record<string, unknown>>;
    };
    live.lessons.notes = { ...live.lessons.notes, mastered: true };
    liveTab.set(LIVE_KEYS.store, JSON.stringify(old.toStored(old.sanitize(live))));
    return tabs;
  };
  const notesIn = (tabs: ReturnType<typeof memoryTabs>) => {
    const next = parseSave(tabs.data.get(NEXT_KEYS.save) ?? null);
    const live = JSON.parse(tabs.data.get(LIVE_KEYS.store) ?? '{}') as {
      lessons: Record<string, { mastered?: boolean }>;
    };
    return {
      next: next.kind === 'ok' && !!next.save.learn.lessons.notes?.mastered,
      live: !!live.lessons.notes?.mastered,
    };
  };

  it('redeployed: progress made on the live app is kept, not written over by the older gsnext.save', async () => {
    const tabs = await cutoverThenRollbackPlay();
    expect(notesIn(tabs)).toEqual({ next: false, live: true });
    const again = openRebuild(tabs);
    await settle(60);
    expect(again.getStatus().canSave).toBe(true);
    // the review toggled Sound here, which mirrored the stale save over stillgrid-training
    again.setSettings({ sound: !again.get().settings.sound });
    again.flush();
    expect(notesIn(tabs)).toEqual({ next: true, live: true });
    expect(again.get().learn.lessons.notes?.mastered).toBe(true);
    // the new app's own extras survive
    expect(again.get().stats.solved[1]).toBe(1);
    expect(again.get().settings.numbersLeft).toBe(false);
    expect(again.getStatus().loadedFrom).toBe('live');
  });

  it('a rebuild tab left open takes the save back later: the same', async () => {
    const tabs = memoryTabs({ [LIVE_KEYS.store]: v7 });
    const rebuild = openRebuild(tabs);
    await settle(60);
    const liveTab = tabs.tab({ allowLiveKeys: true });
    liveTab.set(LIVE_KEYS.tabRequest, JSON.stringify({ from: tabs.data.get(LIVE_KEYS.tab), to: 'old2' }));
    await settle();
    const live = JSON.parse(tabs.data.get(LIVE_KEYS.store) ?? '{}') as {
      lessons: Record<string, Record<string, unknown>>;
    };
    live.lessons.notes = { ...live.lessons.notes, mastered: true };
    liveTab.set(LIVE_KEYS.store, JSON.stringify(old.toStored(old.sanitize(live))));
    rebuild.takeOver();
    await settle(60);
    expect(rebuild.getStatus().canSave).toBe(true);
    rebuild.setSettings({ sound: !rebuild.get().settings.sound });
    rebuild.flush();
    expect(notesIn(tabs)).toEqual({ next: true, live: true });
  });

  it('the same when gsnext.save is broken by then and the last-good copy stands in', async () => {
    const tabs = await cutoverThenRollbackPlay();
    tabs.data.set(NEXT_KEYS.lastGood, tabs.data.get(NEXT_KEYS.save) ?? '');
    tabs.data.set(NEXT_KEYS.save, '{"schema":1,');
    const again = openRebuild(tabs);
    await settle(60);
    expect(again.getStatus()).toMatchObject({ loadedFrom: 'live', recovered: true, canSave: true });
    expect(notesIn(tabs)).toEqual({ next: true, live: true });
    expect(again.get().stats.solved[1]).toBe(1);
  });

  it('no play on the live app since: gsnext.save is used as it is', async () => {
    const tabs = memoryTabs({ [LIVE_KEYS.store]: v7 });
    const first = openRebuild(tabs);
    await settle(60);
    first.update(markPractice('play', true, new Date(2026, 11, 8, 9)));
    first.flush();
    first.pause();
    const before = tabs.data.get(NEXT_KEYS.save);
    const again = openRebuild(tabs);
    await settle(60);
    expect(again.getStatus()).toMatchObject({ loadedFrom: 'save', canSave: true });
    expect(tabs.data.get(NEXT_KEYS.save)).toBe(before);
  });
});

describe('a rollback and back keeps everything the new app keeps (the old app drops what it doesn’t know)', () => {
  it('every field survives the old app’s own load and save, then the reconcile', () => {
    // the new app's save, every field set, as the switch leaves it
    const a = owning({ [LIVE_KEYS.store]: v7 });
    const store = new SaveStore({ adapter: a, ownLiveKeys: true });
    store.update(recordSolve(2, 400));
    store.update((s) => ({ ...s, app: { ...s.app, intro: 'skipped' } }));
    // the lesson fields the new screens write
    store.update(
      updateLesson('xwing', (L) => ({
        ...L,
        stage: 'apply',
        seen: true,
        learned: true,
        drilled: true,
        warm: true,
        cheer: true,
        watchFrame: 3,
        watchStep: 'look',
        applyIdx: 1,
        applyDone: ['xwing:apply:0'],
      })),
    );
    store.setSettings({ numbersLeft: false });
    store.flush();
    const before = parseSave(a.data.get(NEXT_KEYS.save) ?? null);
    if (before.kind !== 'ok') throw new Error('no save');
    store.dispose(false);
    // rollback: the old app loads the live key and saves it again (any change at all rewrites the whole key)
    const rolled = JSON.stringify(old.toStored(old.sanitize(JSON.parse(a.data.get(LIVE_KEYS.store) ?? '{}'))));
    const played = JSON.parse(rolled) as { days: string[] };
    played.days = [...played.days, '2026-12-10'];
    a.data.set(LIVE_KEYS.store, JSON.stringify(played));
    // redeploy
    const back = reconcileFromLive(a, before.save, 2);
    expect(back).not.toBeNull();
    if (!back) return;
    expect(back.today.days).toContain('2026-12-10');
    const strip = (s: SaveV1) => ({
      ...s,
      rev: 0,
      updatedAt: 0,
      meta: null,
      today: { ...s.today, days: [] },
    });
    expect(JSON.parse(canon(strip(back))) as unknown).toEqual(JSON.parse(canon(strip(before.save))) as unknown);
  });
});
