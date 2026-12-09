// The switch migration (plan step 8): behind OWN_LIVE_KEYS, which stays off until then.
import { describe, expect, it } from 'vitest';
import { canon, loadOldApp, viaJSON } from './__tests__/oldApp';
import { SHAPES } from './__tests__/shapes';
import { OWN_LIVE_KEYS } from './config';
import { LIVE_KEYS, NEXT_KEYS } from './ids';
import { fingerprint } from './live';
import { parseSave, toLegacy } from './model';
import { memoryAdapter, type MemoryAdapter } from './storage';
import { SaveStore } from './store';
import { PREVIEW_ASIDE_KEY, runSwitchMigration } from './switch';

const old = loadOldApp();
const v7 = JSON.stringify(SHAPES.find((s) => s.name === 'v7-full')?.save);
const v3 = JSON.stringify(SHAPES.find((s) => s.name === 'v3-real')?.save);
const owning = (init: Record<string, string> = {}): MemoryAdapter => memoryAdapter(init, { allowLiveKeys: true });
/** a preview tester's save: imported from the live text, then played on in the preview */
function previewOver(liveText: string): Record<string, string> {
  const a = memoryAdapter({ [LIVE_KEYS.store]: liveText });
  const s = new SaveStore({ adapter: a });
  s.update((x) => ({ ...x, stats: { solved: [4, 0, 0, 0], best: [120, null, null, null] } }));
  s.setSettings({ numbersLeft: false });
  s.dispose();
  return Object.fromEntries(a.data);
}

describe('the flag', () => {
  it('is off', () => {
    expect(OWN_LIVE_KEYS).toBe(false);
  });
  it('off, the store never runs the migration nor writes the live key', () => {
    const adapter = memoryAdapter({ [LIVE_KEYS.store]: v7, [LIVE_KEYS.oldStore]: v3 });
    const store = new SaveStore({ adapter, writeDelay: 0 });
    store.setSettings({ sound: true });
    store.flush();
    expect(store.status.loadedFrom).toBe('live');
    expect(adapter.data.get(NEXT_KEYS.switched)).toBeUndefined();
    expect(adapter.data.get(LIVE_KEYS.store)).toBe(v7);
    expect(adapter.data.get(LIVE_KEYS.oldStore)).toBe(v3);
  });
});

describe('with the flag on (the switch)', () => {
  it('a live player (no preview save): the live save comes over and the live key is rewritten in its format', () => {
    const adapter = owning({
      [LIVE_KEYS.store]: v7,
      [LIVE_KEYS.oldStore]: v3,
      [LIVE_KEYS.tab]: '1:x',
      [LIVE_KEYS.tabRequest]: '{}',
    });
    const store = new SaveStore({ adapter, ownLiveKeys: true });
    expect(store.status.loadedFrom).toBe('switch');
    expect(canon(toLegacy(store.get()))).toBe(canon(viaJSON(old.toStored(old.sanitize(JSON.parse(v7))))));
    expect(adapter.data.get(NEXT_KEYS.switched)).toBe('1');
    // the live app (a rollback) reads the rewritten key as the same progress
    const rewritten = adapter.data.get(LIVE_KEYS.store) ?? '';
    expect(canon(viaJSON(old.toStored(old.sanitize(JSON.parse(rewritten)))))).toBe(canon(toLegacy(store.get())));
    // the old key and the old tab claims are gone
    expect(adapter.data.has(LIVE_KEYS.oldStore)).toBe(false);
    expect(adapter.data.has(LIVE_KEYS.tab)).toBe(false);
    expect(adapter.data.has(LIVE_KEYS.tabRequest)).toBe(false);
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

  it('a preview tester who went back to the live app: the live save wins, the preview save is kept aside', () => {
    const init = previewOver(v7);
    const played = JSON.stringify({ ...(JSON.parse(v7) as object), days: ['2026-12-07'], v: 7 });
    init[LIVE_KEYS.store] = played;
    const adapter = owning(init);
    const r = runSwitchMigration(adapter, 1);
    expect(r.source).toBe('live');
    expect(r.save.today.days).toEqual(['2026-12-07']);
    expect(r.save.meta.liveFingerprint).toBe(fingerprint(played));
    // the new app's own extras come along
    expect(r.save.stats.solved[0]).toBe(4);
    expect(r.save.settings.numbersLeft).toBe(false);
    expect(parseSave(adapter.data.get(PREVIEW_ASIDE_KEY) ?? null).kind).toBe('ok');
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
