// Review B2: the old app's key ('stillgrid-training') is the copy a rollback runs on. A write to it, or to the record
// of what was written there (gsnext.live-sync), that storage refuses must not count as saved: the player is told
// (saveFailed), it's retried, the spare copy (last-good) gives way first, and a redeploy after a rollback keeps both
// sides' progress. Also a cached /next/ preview (the flag off) that moves gsnext.save on without the old app's key.
import { describe, expect, it } from 'vitest';
import { loadOldApp } from './__tests__/oldApp';
import { memoryTabs, settle, type Tabs } from './__tests__/tabs';
import { SHAPES } from './__tests__/shapes';
import { updateLesson } from './actions';
import { LIVE_KEYS, NEXT_KEYS } from './ids';
import { fingerprint } from './live';
import { parseSave, toLegacy } from './model';
import type { MemoryAdapter } from './storage';
import { SaveStore } from './store';
import type { SaveV1 } from './types';
import { tabWriter } from './writer';

const old = loadOldApp();
const v7 = JSON.stringify(SHAPES.find((s) => s.name === 'v7-full')?.save);
const master = (id: string) => updateLesson(id, (L) => ({ ...L, stage: 'done', mastered: true, passed: true }));

/** the new app (flag on), in a new tab; `refuse` lists keys its storage won't write */
function openNew(tabs: Tabs, refuse: Set<string> = new Set()): { store: SaveStore; adapter: MemoryAdapter } {
  const adapter = tabs.tab({ allowLiveKeys: true });
  const set = adapter.set.bind(adapter);
  adapter.set = (k, v) => (refuse.has(k) ? false : set(k, v));
  const store = new SaveStore({
    adapter,
    ownLiveKeys: true,
    writer: tabWriter(adapter, { liveTabKeys: true, handoffMs: 20 }),
  });
  return { store, adapter };
}

/** a rollback: the old app opens, takes its claim back and saves a change through its own code */
async function rollbackAndPlay(
  tabs: Tabs,
  change: (p: { lessons: Record<string, Record<string, unknown>>; prefs: { sound: boolean } }) => void,
): Promise<void> {
  const liveTab = tabs.tab({ allowLiveKeys: true });
  liveTab.set(LIVE_KEYS.tabRequest, JSON.stringify({ from: tabs.data.get(LIVE_KEYS.tab), to: 'old2' }));
  await settle(40);
  liveTab.set(LIVE_KEYS.tab, 'old2');
  const p = old.toStored(old.sanitize(JSON.parse(tabs.data.get(LIVE_KEYS.store) ?? '{}'))) as Parameters<
    typeof change
  >[0];
  change(p);
  liveTab.set(LIVE_KEYS.store, JSON.stringify(old.toStored(old.sanitize(p))));
}

const primary = (tabs: Tabs): SaveV1 => {
  const p = parseSave(tabs.data.get(NEXT_KEYS.save) ?? null);
  if (p.kind !== 'ok') throw new Error('no save');
  return p.save;
};
/** what the old app shows (a rollback) */
const oldShows = (tabs: Tabs) =>
  old.toStored(old.sanitize(JSON.parse(tabs.data.get(LIVE_KEYS.store) ?? '{}'))) as {
    lessons: Record<string, { mastered: boolean } | undefined>;
    prefs: { sound: boolean };
  };

describe('a refused write to the old app’s key is a failed save (review B2)', () => {
  it('the review’s case: the mirror refused, then rollback, a Sound change there, redeploy: Swordfish stays mastered', async () => {
    const tabs = memoryTabs({ [LIVE_KEYS.store]: v7 });
    const refuse = new Set<string>();
    const { store } = openNew(tabs, refuse);
    await settle(60);
    expect(store.getStatus()).toMatchObject({ loadedFrom: 'switch', canSave: true, saveFailed: false });
    expect(oldShows(tabs).lessons.swordfish?.mastered).toBe(false);
    // storage now refuses only the old app's key (near the quota)
    refuse.add(LIVE_KEYS.store);
    store.update(master('swordfish'));
    expect(store.flush()).toBe(false);
    expect(store.getStatus().saveFailed).toBe(true);
    expect(primary(tabs).learn.lessons.swordfish?.mastered).toBe(true);
    // rollback: the old app has the save as the mirror last had it, and changes Sound
    const sound = !store.get().settings.sound;
    await rollbackAndPlay(tabs, (p) => {
      expect(p.lessons.swordfish?.mastered).toBe(false);
      p.prefs.sound = sound;
    });
    expect(store.getStatus().canSave).toBe(false);
    store.dispose(false);
    // redeploy, with room again: both sides' changes
    const { store: again } = openNew(tabs);
    await settle(60);
    expect(again.getStatus()).toMatchObject({ canSave: true, saveFailed: false });
    expect(again.get().learn.lessons.swordfish?.mastered).toBe(true);
    expect(again.get().settings.sound).toBe(sound);
    expect(primary(tabs).learn.lessons.swordfish?.mastered).toBe(true);
    expect(oldShows(tabs).lessons.swordfish?.mastered).toBe(true);
    expect(oldShows(tabs).prefs.sound).toBe(sound);
  });

  it('the record of the mirror (gsnext.live-sync) refused: also a failed save; rollback and back keep both sides', async () => {
    const tabs = memoryTabs({ [LIVE_KEYS.store]: v7 });
    const refuse = new Set<string>();
    const { store } = openNew(tabs, refuse);
    await settle(60);
    refuse.add(NEXT_KEYS.liveSync);
    store.update(master('swordfish'));
    expect(store.flush()).toBe(false);
    expect(store.getStatus().saveFailed).toBe(true);
    // the old app's key got it, so a rollback shows it
    expect(oldShows(tabs).lessons.swordfish?.mastered).toBe(true);
    const sound = !store.get().settings.sound;
    await rollbackAndPlay(tabs, (p) => {
      p.lessons.notes = { ...p.lessons.notes, stage: 'done', mastered: true, passed: true };
      p.prefs.sound = sound;
    });
    store.dispose(false);
    const { store: again } = openNew(tabs);
    await settle(60);
    expect(again.get().learn.lessons.swordfish?.mastered).toBe(true);
    expect(again.get().learn.lessons.notes?.mastered).toBe(true);
    expect(again.get().settings.sound).toBe(sound);
    expect(tabs.data.get(NEXT_KEYS.liveSync)).toBe(fingerprint(tabs.data.get(LIVE_KEYS.store) ?? ''));
  });

  it('a redeploy with no rollback play keeps the app’s newer save, and finishes the old app’s copy', async () => {
    const tabs = memoryTabs({ [LIVE_KEYS.store]: v7 });
    const refuse = new Set<string>([]);
    const { store } = openNew(tabs, refuse);
    await settle(60);
    refuse.add(LIVE_KEYS.store);
    store.setSettings({ sound: !store.get().settings.sound });
    store.update(master('xwing'));
    expect(store.flush()).toBe(false);
    const sound = store.get().settings.sound;
    store.pause();
    store.dispose(false);
    const { store: again } = openNew(tabs);
    await settle(60);
    expect(again.getStatus()).toMatchObject({ canSave: true, saveFailed: false, loadedFrom: 'save' });
    expect(again.get().settings.sound).toBe(sound);
    expect(oldShows(tabs).lessons.xwing?.mastered).toBe(true);
    expect(oldShows(tabs).prefs.sound).toBe(sound);
  });

  it('room again in the same visit: the next write (even with nothing new) finishes the old app’s copy', async () => {
    const tabs = memoryTabs({ [LIVE_KEYS.store]: v7 });
    const refuse = new Set<string>();
    const { store } = openNew(tabs, refuse);
    await settle(60);
    refuse.add(LIVE_KEYS.store);
    store.update(master('kite'));
    expect(store.flush()).toBe(false);
    refuse.clear();
    expect(store.flush()).toBe(true);
    expect(store.getStatus().saveFailed).toBe(false);
    expect(oldShows(tabs).lessons.kite?.mastered).toBe(true);
    expect(tabs.data.get(NEXT_KEYS.liveSync)).toBe(fingerprint(tabs.data.get(LIVE_KEYS.store) ?? ''));
  });

  it('near the quota the spare copy gives way to the old app’s key (the save and its mirror come first)', async () => {
    const tabs = memoryTabs({ [LIVE_KEYS.store]: v7 });
    const { store, adapter } = openNew(tabs);
    await settle(60);
    store.update(master('swordfish'));
    store.flush();
    expect(tabs.data.has(NEXT_KEYS.lastGood)).toBe(true);
    // room for what is stored now and the change, not for the spare copy next to it
    const used = (): number => [...tabs.data].reduce((n, [k, v]) => n + k.length + v.length, 0);
    const limit = used() + 600;
    const set = adapter.set.bind(adapter);
    adapter.set = (k, v) => {
      const after = used() - (tabs.data.get(k)?.length ?? 0) + v.length;
      return after <= limit && set(k, v);
    };
    store.update(updateLesson('kite', (L) => ({ ...L, recent: ['z'.repeat(400)] })));
    expect(store.flush()).toBe(true);
    expect(store.getStatus().saveFailed).toBe(false);
    expect(primary(tabs).learn.lessons.kite?.recent).toEqual(['z'.repeat(400)]);
    expect(tabs.data.get(LIVE_KEYS.store)).toBe(JSON.stringify(toLegacy(primary(tabs))));
  });
});

describe('a cached /next/ preview (the flag off) moves gsnext.save on after the switch (review B2)', () => {
  /** the switch, then the new app closes and the old preview build saves Swordfish mastered */
  async function previewPlays(): Promise<Tabs> {
    const tabs = memoryTabs({ [LIVE_KEYS.store]: v7 });
    const { store } = openNew(tabs);
    await settle(60);
    store.pause();
    store.dispose(false);
    const adapter = tabs.tab({ allowLiveKeys: false });
    const preview = new SaveStore({ adapter, ownLiveKeys: false, writer: tabWriter(adapter, { handoffMs: 20 }) });
    await settle(60);
    expect(preview.getStatus().canSave).toBe(true);
    preview.update(master('swordfish'));
    expect(preview.flush()).toBe(true);
    preview.pause();
    preview.dispose(false);
    expect(oldShows(tabs).lessons.swordfish?.mastered).toBe(false);
    return tabs;
  }

  it('the next open of the new app copies it to the old app’s key at once (a rollback right after shows it)', async () => {
    const tabs = await previewPlays();
    const { store } = openNew(tabs);
    await settle(60);
    expect(store.getStatus()).toMatchObject({ canSave: true, saveFailed: false });
    expect(store.get().learn.lessons.swordfish?.mastered).toBe(true);
    expect(oldShows(tabs).lessons.swordfish?.mastered).toBe(true);
  });

  it('then a rollback before the new app opens, Notes mastered there, and redeploy: both mastered', async () => {
    const tabs = await previewPlays();
    await rollbackAndPlay(tabs, (p) => {
      p.lessons.notes = { ...p.lessons.notes, stage: 'done', mastered: true, passed: true };
    });
    const { store } = openNew(tabs);
    await settle(60);
    expect(store.get().learn.lessons.swordfish?.mastered).toBe(true);
    expect(store.get().learn.lessons.notes?.mastered).toBe(true);
    expect(primary(tabs).learn.lessons.notes?.mastered).toBe(true);
    expect(oldShows(tabs).lessons.swordfish?.mastered).toBe(true);
  });
});

describe('Dim finished numbers, which the old app doesn’t know', () => {
  it('stays on after a rollback, a Sound change there, and back', async () => {
    const tabs = memoryTabs({ [LIVE_KEYS.store]: v7 });
    const { store } = openNew(tabs);
    await settle(60);
    store.setSettings({ dimFinished: true });
    expect(store.flush()).toBe(true);
    const sound = !store.get().settings.sound;
    await rollbackAndPlay(tabs, (p) => {
      p.prefs.sound = sound;
    });
    store.dispose(false);
    const { store: again } = openNew(tabs);
    await settle(60);
    expect(again.get().settings).toMatchObject({ sound, dimFinished: true });
    expect(primary(tabs).settings.dimFinished).toBe(true);
  });
  it('comes back from the old app’s key when the save and its spare are gone', async () => {
    const tabs = memoryTabs({ [LIVE_KEYS.store]: v7 });
    const { store } = openNew(tabs);
    await settle(60);
    store.setSettings({ dimFinished: true });
    store.flush();
    store.pause();
    store.dispose(false);
    tabs.data.delete(NEXT_KEYS.save);
    tabs.data.delete(NEXT_KEYS.lastGood);
    const { store: again } = openNew(tabs);
    await settle(60);
    expect(again.get().settings.dimFinished).toBe(true);
  });
});
