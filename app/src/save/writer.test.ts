// The one-writer protocol, with Web Locks and with the storage claim alone, plus the write path's quota and
// unreadable-data rules (review 4 and 5).
import { describe, expect, it } from 'vitest';
import { fakeLocks, memoryTabs, settle } from './__tests__/tabs';
import { markPractice, updateLesson } from './actions';
import { LIVE_KEYS, NEXT_KEYS } from './ids';
import { fingerprint } from './live';
import { freshSave, parseSave, toLegacy } from './model';
import { memoryAdapter, type MemoryAdapter } from './storage';
import { SaveStore } from './store';
import { WRITER_KEY, tabWriter } from './writer';

for (const mode of ['storage claim', 'Web Locks'] as const) {
  describe('one tab saves at a time (' + mode + ')', () => {
    const setup = () => {
      const tabs = memoryTabs();
      const locks = mode === 'Web Locks' ? fakeLocks() : null;
      const open = (opts: { frozen?: boolean } = {}): { store: SaveStore; adapter: MemoryAdapter } => {
        const adapter = tabs.tab();
        // a frozen tab never hears storage events (it can't answer a handoff)
        const a: MemoryAdapter = opts.frozen ? { ...adapter, watch: () => () => undefined } : adapter;
        const store = new SaveStore({ adapter: a, writer: tabWriter(a, { locks, handoffMs: 30 }) });
        return { store, adapter };
      };
      return { tabs, open };
    };

    it('the first tab saves; a second takes over after the first writes what it has', async () => {
      const { tabs, open } = setup();
      const a = open().store;
      await settle();
      expect(a.getStatus()).toMatchObject({ writer: 'active', canSave: true });
      a.update(markPractice('keep')); // not written yet (debounced)
      const b = open().store;
      await settle(60);
      expect(a.getStatus().writer).toBe('elsewhere');
      expect(b.getStatus()).toMatchObject({ writer: 'active', canSave: true });
      // A wrote its change before handing over, and B started from it
      expect(Object.values(b.get().today.streak.did)[0]).toEqual(['keep']);
      const s = parseSave(tabs.data.get(NEXT_KEYS.save) ?? null);
      expect(s.kind === 'ok' && Object.keys(s.save.today.streak.did)).toHaveLength(1);
    });

    it('a tab that doesn’t answer (frozen) is taken over after a short wait, and can’t write after', async () => {
      const { tabs, open } = setup();
      const a = open({ frozen: true }).store;
      await settle();
      const b = open().store;
      await settle(80);
      expect(b.getStatus().canSave).toBe(true);
      // the frozen tab may still think it saves, but the fencing token (or the stolen lock) stops its write
      a.update(updateLesson('scan', (L) => ({ ...L, mastered: true })));
      a.flush();
      const s = parseSave(tabs.data.get(NEXT_KEYS.save) ?? null);
      expect(s.kind === 'ok' && s.save.learn.lessons.scan?.mastered).toBe(false);
    });

    it('takeOver (Use this tab) passes the claim back, both ways', async () => {
      const { open } = setup();
      const a = open().store;
      await settle();
      const b = open().store;
      await settle(60);
      b.update(updateLesson('kite', (L) => ({ ...L, seen: true })));
      a.takeOver();
      await settle(60);
      expect(a.getStatus().canSave).toBe(true);
      expect(b.getStatus().canSave).toBe(false);
      expect(a.get().learn.lessons.kite?.seen).toBe(true);
      b.takeOver();
      await settle(60);
      expect(b.getStatus().canSave).toBe(true);
      expect(a.getStatus().canSave).toBe(false);
    });

    it('leaving the page gives the claim back', async () => {
      const { tabs, open } = setup();
      const a = open().store;
      await settle();
      a.update(markPractice('lesson'));
      a.pause();
      expect(tabs.data.has(WRITER_KEY)).toBe(false);
      const s = parseSave(tabs.data.get(NEXT_KEYS.save) ?? null);
      expect(s.kind === 'ok' && s.save.today.days.length).toBe(1);
      const b = open().store;
      await settle(10);
      expect(b.getStatus().canSave).toBe(true);
    });

    it('the first run’s import is written once, by the tab that saves', async () => {
      const { tabs, open } = setup();
      tabs.data.set('stillgrid-training', JSON.stringify({ v: 7, lessons: { scan: { mastered: true } } }));
      const a = open();
      await settle();
      const b = open();
      await settle(60);
      const saveWrites = [...a.adapter.writes, ...b.adapter.writes].filter((k) => k === NEXT_KEYS.save);
      expect(saveWrites.length).toBeLessThanOrEqual(2);
      expect(b.store.get().learn.lessons.scan?.mastered).toBe(true);
      expect(b.store.get().meta.importedFrom).toBe('stillgrid-training');
    });
  });
}

describe('Web Locks: a tab still starting takes changes only once it saves', () => {
  it('ignored until the lock comes and the save is read again', async () => {
    const tabs = memoryTabs();
    const locks = fakeLocks();
    const adapter = tabs.tab();
    const a = new SaveStore({ adapter, writer: tabWriter(adapter, { locks, handoffMs: 30 }) });
    expect(a.getStatus().writer).toBe('starting');
    a.setSettings({ sound: true });
    expect(a.get().settings.sound).toBe(false);
    await settle();
    expect(a.getStatus().writer).toBe('active');
    a.setSettings({ sound: true });
    a.flush();
    const s = parseSave(tabs.data.get(NEXT_KEYS.save) ?? null);
    expect(s.kind === 'ok' && s.save.settings.sound).toBe(true);
  });
});

describe('review 4: the save comes before the spare copy', () => {
  /** storage with room for `limit` characters in all */
  function quota(limit: number, init: Record<string, string> = {}): MemoryAdapter {
    const a = memoryAdapter(init);
    const set = a.set.bind(a);
    a.set = (key, value) => {
      let used = value.length;
      for (const [k, v] of a.data) if (k !== key) used += v.length;
      return used <= limit && set(key, value);
    };
    return a;
  }

  it('near the quota, the latest change and the old app’s copy of it are saved first; the spare copy only if there is room', () => {
    // a small old last-good copy, a bigger save, and a change that makes it bigger still
    const small = JSON.stringify(freshSave(1));
    const prev = JSON.stringify(updateLesson('scan', (L) => ({ ...L, recent: ['x'.repeat(3500)] }))(freshSave(1)));
    const change = updateLesson('kite', (L) => ({ ...L, recent: ['y'.repeat(2500)] }));
    const parsed = parseSave(prev);
    if (parsed.kind !== 'ok') throw new Error('no save');
    const mirror = (s: string): string => {
      const p = parseSave(s);
      if (p.kind !== 'ok') throw new Error('no save');
      return JSON.stringify(toLegacy(p.save));
    };
    const next = JSON.stringify(change(parsed.save));
    const init = {
      [NEXT_KEYS.switched]: '1',
      [NEXT_KEYS.save]: prev,
      [NEXT_KEYS.lastGood]: small,
      [LIVE_KEYS.store]: mirror(prev),
      [NEXT_KEYS.liveSync]: fingerprint(mirror(prev)),
    };
    // room for the new save and its copy in the old app's format, not for the spare copy as well
    const limit = next.length + mirror(next).length + 40 + Math.floor(small.length / 2);
    const a = quota(limit, init);
    const store = new SaveStore({ adapter: a });
    expect(store.getStatus().saveFailed).toBe(false);
    store.update(change);
    expect(store.flush()).toBe(true);
    const s = parseSave(a.data.get(NEXT_KEYS.save) ?? null);
    expect(s.kind === 'ok' && s.save.learn.lessons.kite?.recent[0]?.length).toBe(2500);
    expect(s.kind === 'ok' && a.data.get(LIVE_KEYS.store)).toBe(s.kind === 'ok' && JSON.stringify(toLegacy(s.save)));
    expect(store.getStatus().saveFailed).toBe(false);
    expect(a.data.has(NEXT_KEYS.lastGood)).toBe(false);
  });

  it('when even the save can’t fit, the status says so; with nothing to lose, play goes on in memory if chosen (B5)', () => {
    const a = quota(10, {});
    const store = new SaveStore({ adapter: a });
    expect(store.getStatus()).toMatchObject({ saveFailed: true, canSave: false });
    expect(store.getStatus().blocked).not.toBeNull();
    // nothing is taken that can't be saved, until the player chooses to play without saving
    expect(store.update(markPractice('lesson'))).toBe(false);
    expect(store.playWithoutSaving()).toBe(true);
    expect(store.getStatus()).toMatchObject({ canSave: true, temporary: true });
    store.update(markPractice('lesson'));
    expect(store.flush()).toBe(false);
    expect(store.getStatus().saveFailed).toBe(true);
    expect(store.get().today.days).toHaveLength(1);
  });
});

describe('review 5: unreadable or newer data is never written over before it is kept', () => {
  const good = (): string => JSON.stringify(updateLesson('scan', (L) => ({ ...L, mastered: true }))(freshSave(1)));
  /** an adapter that refuses to write the kept-aside copy (too big to duplicate) */
  const noQuarantine = (init: Record<string, string>): MemoryAdapter => {
    const a = memoryAdapter(init);
    const set = a.set.bind(a);
    a.set = (k, v) => (k === NEXT_KEYS.corrupt ? false : set(k, v));
    return a;
  };

  it('a newer app’s save stays, even when it can’t be copied aside', () => {
    const newer = JSON.stringify({ schema: 2, huge: 'z'.repeat(100) });
    const a = noQuarantine({ [NEXT_KEYS.switched]: '1', [NEXT_KEYS.save]: newer, [NEXT_KEYS.lastGood]: good() });
    const store = new SaveStore({ adapter: a });
    expect(a.data.get(NEXT_KEYS.save)).toBe(newer);
    expect(store.getStatus()).toMatchObject({ blocked: 'newer', canSave: false, recovered: true });
    store.update(markPractice('lesson'));
    store.flush();
    expect(a.data.get(NEXT_KEYS.save)).toBe(newer);
  });

  it('a broken save that can’t be copied aside isn’t replaced either', () => {
    const a = noQuarantine({ [NEXT_KEYS.save]: '{"schema":1,"learn":', [NEXT_KEYS.lastGood]: good() });
    const store = new SaveStore({ adapter: a });
    expect(a.data.get(NEXT_KEYS.save)).toBe('{"schema":1,"learn":');
    expect(store.getStatus().blocked).toBe('unreadable');
    // the player can choose to replace it
    expect(store.replaceUnreadable()).toBe(true);
    expect(parseSave(a.data.get(NEXT_KEYS.save) ?? null).kind).toBe('ok');
    expect(store.getStatus()).toMatchObject({ blocked: null, canSave: true });
  });

  it('a save that turns unreadable while the tab is open is kept aside before the next write', () => {
    const a = memoryAdapter();
    const store = new SaveStore({ adapter: a });
    a.data.set(NEXT_KEYS.save, 'garbage');
    store.update(markPractice('lesson'));
    expect(store.flush()).toBe(true);
    expect(a.data.get(NEXT_KEYS.corrupt)).toBe('garbage');
  });

  it('… and if it can’t be kept aside, the write is refused', () => {
    const a = noQuarantine({});
    const store = new SaveStore({ adapter: a });
    a.data.set(NEXT_KEYS.save, 'garbage');
    store.update(markPractice('lesson'));
    expect(store.flush()).toBe(false);
    expect(a.data.get(NEXT_KEYS.save)).toBe('garbage');
    expect(store.getStatus().blocked).toBe('unreadable');
  });

  it('a newer app’s save written while the tab is open is never written over', () => {
    const a = memoryAdapter();
    const store = new SaveStore({ adapter: a });
    a.data.set(NEXT_KEYS.save, '{"schema":3}');
    store.update(markPractice('lesson'));
    expect(store.flush()).toBe(false);
    expect(a.data.get(NEXT_KEYS.save)).toBe('{"schema":3}');
    expect(store.getStatus().blocked).toBe('newer');
  });
});
