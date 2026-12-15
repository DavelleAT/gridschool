// Storage that refuses (review 4, B5): the tab says so and stays that way until it can save, nothing is taken that
// couldn't be saved, Try again works, and a player with nothing to lose can still play, clearly without saving.
import { describe, expect, it } from 'vitest';
import { markPractice, updateLesson } from './actions';
import { LIVE_KEYS, NEXT_KEYS } from './ids';
import { parseSave } from './model';
import { memoryAdapter } from './storage';
import { SaveStore } from './store';
import { tabWriter } from './writer';

describe('first launch with storage refusing every write (bugs-codex #10)', () => {
  it('blocked, not “can save”; nothing taken; with nothing to lose, play without saving is offered', () => {
    const a = memoryAdapter();
    a.fail = true;
    const store = new SaveStore({ adapter: a });
    expect(store.status.writer).toBe('active');
    expect(store.status.canSave).toBe(false);
    expect(store.status.blocked).not.toBeNull();
    expect(store.update(markPractice('play'))).toBe(false);
    expect(store.playWithoutSaving()).toBe(true);
    expect(store.status).toMatchObject({ canSave: true, temporary: true });
    expect(store.update(updateLesson('scan', (L) => ({ ...L, mastered: true })))).toBe(true);
    // storage comes back: Try again saves what was played
    a.fail = false;
    store.retry();
    expect(store.status).toMatchObject({ canSave: true, temporary: false, blocked: null });
    const p = parseSave(a.data.get(NEXT_KEYS.save) ?? null);
    expect(p.kind === 'ok' && p.save.learn.lessons.scan?.mastered).toBe(true);
  });

  it('with progress on the device (the old app’s save), play without saving is not offered: it stays protected', () => {
    const a = memoryAdapter({ [LIVE_KEYS.store]: JSON.stringify({ v: 7, lessons: { kite: { mastered: true } } }) });
    a.fail = true;
    const store = new SaveStore({ adapter: a });
    expect(store.status.canSave).toBe(false);
    expect(store.get().learn.lessons.kite?.mastered).toBe(true);
    expect(store.playWithoutSaving()).toBe(false);
    expect(store.update(markPractice('play'))).toBe(false);
    // Try again once storage works: the switch finishes, progress intact
    a.fail = false;
    store.retry();
    expect(store.status).toMatchObject({ canSave: true, blocked: null });
    expect(store.get().learn.lessons.kite?.mastered).toBe(true);
  });
});

describe('the claim to save (code-codex #6)', () => {
  it('a claim storage didn’t take is not “can save”', () => {
    const a = memoryAdapter({ [NEXT_KEYS.switched]: '1' });
    const set = a.set.bind(a);
    a.set = (k, v) => (k === 'gsnext.writer' ? false : set(k, v));
    const store = new SaveStore({ adapter: a });
    expect(store.status).toMatchObject({ writer: 'active', blocked: 'storage', canSave: false });
    a.set = set;
    store.retry();
    expect(store.status).toMatchObject({ writer: 'active', blocked: null, canSave: true });
  });

  it('a Web Lock the browser refuses outright falls back to the storage claim instead of starting for ever', async () => {
    const a = memoryAdapter({ [NEXT_KEYS.switched]: '1' });
    const locks = { request: () => Promise.reject(new DOMException('no', 'SecurityError')) };
    const store = new SaveStore({ adapter: a, writer: tabWriter(a, { locks, liveTabKeys: true }) });
    expect(store.status.writer).toBe('starting');
    await new Promise((r) => setTimeout(r, 0));
    expect(store.status).toMatchObject({ writer: 'active', canSave: true });
  });
});
