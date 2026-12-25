// The store: the first run's import (read-only), writing, corruption, other tabs, and the live keys left alone.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { canon, loadOldApp, viaJSON } from './__tests__/oldApp';
import { SHAPES } from './__tests__/shapes';
import { markPractice, recordSolve, setPlayGame, updateLesson } from './actions';
import { LIVE_KEYS, NEXT_KEYS } from './ids';
import { sanitizeLegacy } from './legacy';
import { fingerprint } from './live';
import {
  DEFAULT_SETTINGS,
  freshSave,
  parseSave,
  readPlayGame,
  sanitizeSettings,
  toLegacy,
  settingsFromLegacy,
  legacyPrefsOf,
} from './model';
import { LiveKeyError, localStorageAdapter, memoryAdapter, type MemoryAdapter } from './storage';
import { SaveStore } from './store';
import type { Writer } from './writer';
import { memoryTabs, settle } from './__tests__/tabs';

const old = loadOldApp();
/** the live app's load of a storage: readProgress() then toStored */
function oldLoad(entries: Record<string, string>): string {
  for (const k of Object.keys(old.mem)) Reflect.deleteProperty(old.mem, k);
  Object.assign(old.mem, entries);
  return canon(viaJSON(old.toStored(old.readProgress())));
}
const liveOnly = (a: MemoryAdapter): string[] => a.writes.filter((k) => !k.startsWith('gsnext.'));
/**
 * Before the switch (OWN_LIVE_KEYS off, the /next/ preview): the import is read-only and the live keys are guarded.
 * The module still supports it, so these tests pin it; with the flag on, the switch tests (switch.test.ts) cover the
 * same saves.
 */
const preAdapter = (init: Record<string, string> = {}): MemoryAdapter => memoryAdapter(init, { allowLiveKeys: false });

describe('first run: the live app save is imported, read-only', () => {
  for (const shape of SHAPES.filter((s) => s.save !== null))
    it(shape.name + ' from stillgrid-training', () => {
      const text = JSON.stringify(shape.save);
      const adapter = preAdapter({ [LIVE_KEYS.store]: text });
      const store = new SaveStore({ ownLiveKeys: false, adapter });
      expect(canon(toLegacy(store.get()))).toBe(oldLoad({ [LIVE_KEYS.store]: text }));
      expect(store.status.loadedFrom).toBe('live');
      expect(store.get().meta).toMatchObject({
        importedFrom: 'stillgrid-training',
        liveFingerprint: fingerprint(text),
      });
      // the live key is exactly as it was, and nothing outside gsnext.* was written
      expect(adapter.data.get(LIVE_KEYS.store)).toBe(text);
      expect(liveOnly(adapter)).toEqual([]);
      // and the import is saved
      expect(parseSave(adapter.data.get(NEXT_KEYS.save) ?? null).kind).toBe('ok');
    });

  it('the older stillgrid-training-v1 key, when the new key is missing', () => {
    const text = JSON.stringify(SHAPES.find((s) => s.name === 'v3-real')?.save);
    const adapter = preAdapter({ [LIVE_KEYS.oldStore]: text });
    const store = new SaveStore({ ownLiveKeys: false, adapter });
    expect(canon(toLegacy(store.get()))).toBe(oldLoad({ [LIVE_KEYS.oldStore]: text }));
    expect(store.get().meta.importedFrom).toBe('stillgrid-training-v1');
    expect(adapter.data.get(LIVE_KEYS.oldStore)).toBe(text);
    expect(liveOnly(adapter)).toEqual([]);
  });

  it('both keys: the new one wins; bad JSON or an empty value in it falls back to the old key, as in the live app', () => {
    const v3 = JSON.stringify(SHAPES.find((s) => s.name === 'v3-real')?.save);
    const v7 = JSON.stringify(SHAPES.find((s) => s.name === 'v7-full')?.save);
    for (const main of [v7, '{not json', 'null', '0', 'false', '""', '5']) {
      const entries = { [LIVE_KEYS.store]: main, [LIVE_KEYS.oldStore]: v3 };
      const store = new SaveStore({ ownLiveKeys: false, adapter: preAdapter(entries) });
      expect(canon(toLegacy(store.get()))).toBe(oldLoad(entries));
    }
  });

  it('nothing saved anywhere: a fresh save, Auto theme, default settings', () => {
    const adapter = preAdapter();
    const store = new SaveStore({ ownLiveKeys: false, adapter });
    expect(store.status.loadedFrom).toBe('fresh');
    expect(store.get().settings).toEqual(DEFAULT_SETTINGS);
    expect(store.get().meta.importedFrom).toBe('none');
    expect(adapter.data.get(NEXT_KEYS.theme)).toBe('auto');
  });

  it('the theme picked in the preview before the save existed (gsnext.theme) wins over the live one', () => {
    const adapter = preAdapter({
      [LIVE_KEYS.store]: JSON.stringify({ v: 7, theme: 'dark', lessons: {} }),
      [NEXT_KEYS.theme]: 'light',
    });
    expect(new SaveStore({ ownLiveKeys: false, adapter }).get().settings.theme).toBe('light');
  });

  it('imports once: later visits read gsnext.save, even after the live app moves on', () => {
    const adapter = preAdapter({
      [LIVE_KEYS.store]: JSON.stringify({ v: 7, lessons: { scan: { mastered: true } } }),
    });
    new SaveStore({ ownLiveKeys: false, adapter }).dispose();
    adapter.data.set(LIVE_KEYS.store, JSON.stringify({ v: 7, lessons: { notes: { mastered: true } } }));
    const again = new SaveStore({ ownLiveKeys: false, adapter });
    expect(again.status.loadedFrom).toBe('save');
    expect(again.get().learn.lessons.scan?.mastered).toBe(true);
    expect(again.get().learn.lessons.notes?.mastered).toBe(false);
    // unless asked to copy it in again
    expect(again.reimportFromLive()).toBe(true);
    expect(again.get().learn.lessons.notes?.mastered).toBe(true);
    expect(liveOnly(adapter)).toEqual([]);
  });
});

describe('the live app keys are never written, moved or deleted (before the switch)', () => {
  it('the adapter refuses them', () => {
    const a = preAdapter();
    for (const k of Object.values(LIVE_KEYS)) {
      expect(() => a.set(k, 'x')).toThrow(LiveKeyError);
      expect(() => {
        a.remove(k);
      }).toThrow(LiveKeyError);
    }
    const ls = localStorageAdapter({ allowLiveKeys: false });
    expect(() => ls.set(LIVE_KEYS.store, '{}')).toThrow(LiveKeyError);
    expect(() => {
      ls.remove(LIVE_KEYS.tab);
    }).toThrow(LiveKeyError);
    expect(() => ls.set('other', '1')).toThrow(LiveKeyError);
  });

  it('a whole session on real localStorage leaves every live key byte for byte', async () => {
    localStorage.clear();
    const live = {
      [LIVE_KEYS.store]: JSON.stringify(SHAPES.find((s) => s.name === 'v7-full')?.save),
      [LIVE_KEYS.oldStore]: JSON.stringify(SHAPES.find((s) => s.name === 'v3-real')?.save),
      [LIVE_KEYS.tab]: '123:abc',
      [LIVE_KEYS.tabRequest]: '{"from":"1","to":"2"}',
    };
    for (const [k, v] of Object.entries(live)) localStorage.setItem(k, v);
    const store = new SaveStore({
      ownLiveKeys: false,
      adapter: localStorageAdapter({ allowLiveKeys: false }),
      writeDelay: 0,
    });
    store.setSettings({ theme: 'dark', showTimer: false });
    store.update(markPractice('play'));
    store.update(recordSolve(1, 300));
    store.flush();
    const check = await store.checkRestore(await store.makeBackupCode());
    if (check.ok) store.applyRestore(check);
    store.reimportFromLive();
    store.dispose();
    for (const [k, v] of Object.entries(live)) expect(localStorage.getItem(k)).toBe(v);
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i) ?? '';
      expect(k in live || k.startsWith('gsnext.')).toBe(true);
    }
    localStorage.clear();
  });
});

describe('writing', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('changes show at once and are written together after a short wait', () => {
    const adapter = memoryAdapter();
    const store = new SaveStore({ adapter, writeDelay: 400 });
    const seen = vi.fn();
    store.subscribe(seen);
    adapter.writes.length = 0;
    store.setSettings({ sound: true });
    store.setSettings({ haptics: false });
    store.update(markPractice('lesson'));
    expect(store.get().settings).toMatchObject({ sound: true, haptics: false });
    expect(seen).toHaveBeenCalledTimes(3);
    expect(adapter.writes).toEqual([]);
    vi.advanceTimersByTime(399);
    expect(adapter.writes).toEqual([]);
    vi.advanceTimersByTime(1);
    expect(adapter.writes.filter((k) => k === NEXT_KEYS.save)).toHaveLength(1);
    const saved = parseSave(adapter.data.get(NEXT_KEYS.save) ?? null);
    expect(saved.kind === 'ok' && saved.save.settings.sound).toBe(true);
    expect(saved.kind === 'ok' && saved.save.rev).toBe(1);
  });

  it('a change that changes nothing writes nothing', () => {
    const adapter = memoryAdapter();
    const store = new SaveStore({ adapter });
    adapter.writes.length = 0;
    store.setSettings({ sound: false });
    vi.runAllTimers();
    expect(adapter.writes).toEqual([]);
  });

  it('the theme mirror (read before first paint) is written at once', () => {
    const adapter = memoryAdapter();
    const store = new SaveStore({ adapter });
    store.setSettings({ theme: 'dark' });
    expect(adapter.data.get(NEXT_KEYS.theme)).toBe('dark');
  });

  it('when storage fails, progress stays in memory and the next write tries again', () => {
    const adapter = memoryAdapter();
    const store = new SaveStore({ adapter, writeDelay: 10 });
    adapter.fail = true;
    store.update(updateLesson('xwing', (L) => ({ ...L, mastered: true })));
    vi.runAllTimers();
    expect(store.status.lastWriteOk).toBe(false);
    expect(store.get().learn.lessons.xwing?.mastered).toBe(true);
    adapter.fail = false;
    store.update(markPractice('lesson'));
    vi.runAllTimers();
    expect(store.status.lastWriteOk).toBe(true);
    const saved = parseSave(adapter.data.get(NEXT_KEYS.save) ?? null);
    expect(saved.kind === 'ok' && saved.save.learn.lessons.xwing?.mastered).toBe(true);
  });

  it('keeps the previous good save as last-good', () => {
    const adapter = memoryAdapter();
    const store = new SaveStore({ adapter });
    const first = adapter.data.get(NEXT_KEYS.save);
    store.setSettings({ sound: true });
    store.flush();
    expect(adapter.data.get(NEXT_KEYS.lastGood)).toBe(first);
    const second = adapter.data.get(NEXT_KEYS.save);
    store.setSettings({ sound: false });
    store.flush();
    expect(adapter.data.get(NEXT_KEYS.lastGood)).toBe(second);
  });

  it('a solve with any hint counts as solved but never sets a best time (P3)', () => {
    const store = new SaveStore({ adapter: memoryAdapter() });
    store.update(recordSolve(0, 120, true));
    expect(store.get().stats).toEqual({ solved: [1, 0, 0, 0], best: [null, null, null, null] });
    store.update(recordSolve(0, 300));
    store.update(recordSolve(0, 90, true));
    expect(store.get().stats).toEqual({ solved: [3, 0, 0, 0], best: [300, null, null, null] });
  });

  it('a puzzle in progress, the stats and Today ticks are saved and read back', () => {
    const adapter = memoryAdapter();
    const store = new SaveStore({ adapter });
    const board = { b: Array.from({ length: 81 }, () => 0), notes: [], mistakes: 2 };
    store.update((s) => ({ ...s, play: { ...s.play, level: 1, n: [0, 1, 0, 0], cur: [-1, 0, -1, -1] } }));
    store.update(setPlayGame(1, 0, { data: board, elapsed: 75, noteMode: true } as never));
    store.update(recordSolve(1, 200.4));
    store.update(recordSolve(1, 300));
    store.update(markPractice('play', true, new Date(2026, 11, 8, 10)));
    store.flush();
    const again = new SaveStore({ adapter });
    const g = readPlayGame(again.get(), 1);
    expect(g?.elapsed).toBe(75);
    expect(g?.noteMode).toBe(true);
    expect(g?.data.mistakes).toBe(2);
    expect(g?.data.notes).toHaveLength(81);
    expect(again.get().stats).toEqual({ solved: [0, 2, 0, 0], best: [null, 200, null, null] });
    expect(again.get().today.streak.did['2026-12-08']).toEqual(['play']);
  });
});

describe('leaving the page (hunt B11)', () => {
  it('work kept for leaving goes in before the write and before the claim is given back', () => {
    const adapter = memoryAdapter();
    const store = new SaveStore({ adapter });
    const board = { b: Array.from({ length: 81 }, () => 0), notes: [], mistakes: 0 };
    store.update((s) => ({ ...s, play: { ...s.play, level: 0, n: [1, 0, 0, 0], cur: [0, -1, -1, -1] } }));
    let elapsed = 3200; // the clock, ticking on screen since the last save
    const off = store.onLeave(() => {
      store.update(setPlayGame(0, 0, { data: board, elapsed } as never));
    });
    store.pause();
    expect(readPlayGame(new SaveStore({ adapter }).get(), 0)?.elapsed).toBe(3200);
    // and once let go, it no longer runs
    off();
    elapsed = 9000;
    store.takeOver();
    store.leaving();
    expect(readPlayGame(new SaveStore({ adapter }).get(), 0)?.elapsed).toBe(3200);
  });
});

describe('bad data never wipes progress', () => {
  const good = (): string => {
    const s = updateLesson('scan', (L) => ({ ...L, mastered: true }))(freshSave(1));
    return JSON.stringify(s);
  };

  it('bad JSON in gsnext.save: the last-good copy loads, the bad text is kept aside', () => {
    const adapter = memoryAdapter({
      [NEXT_KEYS.switched]: '1',
      [NEXT_KEYS.save]: '{"schema":1,"learn":',
      [NEXT_KEYS.lastGood]: good(),
    });
    const store = new SaveStore({ adapter });
    expect(store.status).toMatchObject({ loadedFrom: 'last-good', recovered: true });
    expect(store.get().learn.lessons.scan?.mastered).toBe(true);
    expect(adapter.data.get(NEXT_KEYS.corrupt)).toBe('{"schema":1,"learn":');
    expect(parseSave(adapter.data.get(NEXT_KEYS.save) ?? null).kind).toBe('ok');
  });

  it('not a save: kept aside, then the last-good copy is written', () => {
    for (const bad of ['[1,2]', '{"rev":3}', '"text"']) {
      const adapter = memoryAdapter({ [NEXT_KEYS.switched]: '1', [NEXT_KEYS.save]: bad, [NEXT_KEYS.lastGood]: good() });
      const store = new SaveStore({ adapter });
      expect(store.status.recovered).toBe(true);
      expect(adapter.data.get(NEXT_KEYS.corrupt)).toBe(bad);
      expect(store.get().learn.lessons.scan?.mastered).toBe(true);
      expect(parseSave(adapter.data.get(NEXT_KEYS.save) ?? null).kind).toBe('ok');
    }
  });

  it('a save from a newer app is left exactly as it is, and this tab says it can’t save', () => {
    const newer = '{"schema":2,"learn":{}}';
    const adapter = memoryAdapter({ [NEXT_KEYS.switched]: '1', [NEXT_KEYS.save]: newer, [NEXT_KEYS.lastGood]: good() });
    const store = new SaveStore({ adapter });
    expect(store.status).toMatchObject({ recovered: true, blocked: 'newer', canSave: false });
    expect(store.get().learn.lessons.scan?.mastered).toBe(true);
    // a change isn't even taken: it could never be saved (review 4, B5)
    expect(store.setSettings({ sound: true })).toBe(false);
    expect(store.get().settings.sound).toBe(false);
    store.flush();
    expect(adapter.data.get(NEXT_KEYS.save)).toBe(newer);
  });

  it('both copies bad: the live save is imported again, the bad text kept aside', () => {
    const adapter = memoryAdapter({
      [NEXT_KEYS.switched]: '1',
      [NEXT_KEYS.save]: 'garbage',
      [NEXT_KEYS.lastGood]: 'also garbage',
      [LIVE_KEYS.store]: JSON.stringify({ v: 7, lessons: { kite: { mastered: true } } }),
    });
    const store = new SaveStore({ adapter });
    expect(store.status).toMatchObject({ loadedFrom: 'live', recovered: true });
    expect(store.get().learn.lessons.kite?.mastered).toBe(true);
    expect(adapter.data.get(NEXT_KEYS.corrupt)).toBe('garbage');
  });

  it('a hand-edited field falls back on its own; the rest of the save stays', () => {
    const s = JSON.parse(good()) as Record<string, Record<string, unknown>>;
    s.settings = { ...s.settings, sound: 'loud', showTimer: false, numbersLeft: false };
    (s.play as Record<string, unknown>).level = 9;
    s.stats = { solved: 'x', best: [5, -1, null, 'y'] };
    const store = new SaveStore({
      adapter: memoryAdapter({ [NEXT_KEYS.switched]: '1', [NEXT_KEYS.save]: JSON.stringify(s) }),
    });
    expect(store.status).toMatchObject({ loadedFrom: 'save', recovered: false });
    expect(store.get().settings).toEqual({ ...DEFAULT_SETTINGS, theme: store.get().settings.theme, showTimer: false });
    expect(store.get().play.level).toBe(0);
    expect(store.get().stats).toEqual({ solved: [0, 0, 0, 0], best: [5, null, null, null] });
    expect(store.get().learn.lessons.scan?.mastered).toBe(true);
  });

  it('a stored save reads back the same (parse is stable on its own output)', () => {
    const store = new SaveStore({
      adapter: memoryAdapter({ [LIVE_KEYS.store]: JSON.stringify(SHAPES.find((x) => x.name === 'v7-full')?.save) }),
    });
    const s = store.get();
    const r = parseSave(JSON.stringify(s));
    expect(r.kind === 'ok' && canon(r.save)).toBe(canon(s));
  });
});

describe('other tabs', () => {
  it('a read-only tab follows the saves of the tab that saves', async () => {
    const tabs = memoryTabs();
    const reader = new SaveStore({ adapter: tabs.tab() });
    await settle();
    const writer = new SaveStore({ adapter: tabs.tab() });
    await settle(300);
    expect(reader.status.writer).toBe('elsewhere');
    const seen = vi.fn();
    reader.subscribe(seen);
    writer.setSettings({ theme: 'dark' });
    writer.flush();
    await settle();
    expect(reader.get().settings.theme).toBe('dark');
    expect(seen).toHaveBeenCalledTimes(1);
    // and changes there are ignored (nothing that would be lost)
    reader.setSettings({ sound: true });
    expect(reader.get().settings.sound).toBe(false);
  });

  it('a write builds on a newer save something else wrote without telling (no event yet)', () => {
    const adapter = memoryAdapter();
    const store = new SaveStore({ adapter, writeDelay: 1000 });
    const r = parseSave(adapter.data.get(NEXT_KEYS.save) ?? null);
    if (r.kind !== 'ok') throw new Error('no save');
    adapter.data.set(
      NEXT_KEYS.save,
      JSON.stringify({ ...r.save, rev: 5, stats: { solved: [1, 0, 0, 0], best: [99, null, null, null] } }),
    );
    store.setSettings({ sound: true });
    store.flush();
    const saved = parseSave(adapter.data.get(NEXT_KEYS.save) ?? null);
    expect(saved.kind === 'ok' && saved.save.rev).toBe(6);
    expect(saved.kind === 'ok' && saved.save.stats.solved[0]).toBe(1);
    expect(saved.kind === 'ok' && saved.save.settings.sound).toBe(true);
  });

  it('real storage events reach a read-only tab (another tab writing localStorage)', () => {
    localStorage.clear();
    const elsewhere: Writer = {
      state: 'elsewhere',
      start: (h) => {
        h.onChange('elsewhere');
      },
      takeOver: () => undefined,
      holds: () => false,
      release: () => undefined,
      stop: () => undefined,
    };
    const store = new SaveStore({ adapter: localStorageAdapter(), writer: elsewhere });
    const next = JSON.stringify({ ...freshSave(), rev: 9, settings: { ...DEFAULT_SETTINGS, textSize: 'bigger' } });
    localStorage.setItem(NEXT_KEYS.save, next);
    window.dispatchEvent(
      new StorageEvent('storage', { key: NEXT_KEYS.save, newValue: next, storageArea: localStorage }),
    );
    expect(store.get().settings.textSize).toBe('bigger');
    store.dispose(false);
    localStorage.clear();
  });
});

describe('settings', () => {
  it('defaults: everything the live app defaults to, plus Numbers left on', () => {
    expect(DEFAULT_SETTINGS).toEqual({
      theme: 'auto',
      sound: false,
      haptics: true,
      motion: true,
      showMistakes: true,
      colorBlindShapes: false,
      autoNotes: false,
      showTimer: true,
      highlightMatching: true,
      highlightPeers: true,
      noteStyle: 'full',
      textSize: 'default',
    });
    // the same as a fresh live-app save's settings
    const fresh = old.sanitize(null) as { theme: string; prefs: Record<string, boolean> };
    expect(legacyPrefsOf(DEFAULT_SETTINGS)).toEqual(viaJSON(fresh.prefs));
    expect(DEFAULT_SETTINGS.theme).toBe(fresh.theme);
  });

  it('map to and from the live app prefs, every switch', () => {
    const prefs = {
      timer: false,
      mistakes: false,
      haptics: false,
      auto: true,
      match: false,
      peers: false,
      marks: true,
      motion: false,
      sound: true,
      bigText: true,
      shapes: true,
    };
    const s = settingsFromLegacy('dark', prefs);
    expect(s).toEqual({
      theme: 'dark',
      sound: true,
      haptics: false,
      motion: false,
      showMistakes: false,
      colorBlindShapes: true,
      autoNotes: true,
      showTimer: false,
      highlightMatching: false,
      highlightPeers: false,
      noteStyle: 'marks',
      textSize: 'bigger',
    });
    expect(legacyPrefsOf(s)).toEqual(prefs);
  });

  it('Dim finished numbers: off in an old save, kept in a new one, and written nowhere while off', () => {
    const read = (s: unknown) => {
      const p = parseSave(JSON.stringify(s));
      if (p.kind !== 'ok') throw new Error('not read');
      return p.save;
    };
    // off, it's in neither the save nor the old app's key, so both stay as the version before writes them
    const s = freshSave();
    expect(JSON.stringify(s)).not.toContain('dimFinished');
    const off = read({ ...s, settings: { ...s.settings, dimFinished: false } });
    expect(JSON.stringify([off, toLegacy(off)])).not.toContain('dimFinished');
    const on = read({ ...s, settings: { ...s.settings, dimFinished: true } });
    expect(on.settings.dimFinished).toBe(true);
    // the old app's key carries it, and the old app opens that save as it opens any
    const live = viaJSON(toLegacy(on));
    expect(settingsFromLegacy('auto', sanitizeLegacy(live).prefs).dimFinished).toBe(true);
    expect(viaJSON(old.toStored(old.sanitize(live)))).toEqual(
      viaJSON(old.toStored(old.sanitize(viaJSON(toLegacy(s))))),
    );
  });

  it('junk settings fall back one by one', () => {
    expect(sanitizeSettings('x')).toEqual(DEFAULT_SETTINGS);
    expect(
      sanitizeSettings({ theme: 'pink', showTimer: 'no', noteStyle: 'marks', textSize: 'huge', sound: true }),
    ).toEqual({
      ...DEFAULT_SETTINGS,
      noteStyle: 'marks',
      sound: true,
    });
  });
});
