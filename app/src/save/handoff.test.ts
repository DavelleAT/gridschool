// A tab whose changes couldn't be written stops saving (another tab takes over, or the page is left): those changes are
// kept, not thrown away, and go in when this tab saves again, without writing old boards over newer ones (review 4, A11).
import { describe, expect, it } from 'vitest';
import { memoryTabs, settle } from './__tests__/tabs';
import { markPractice, updateLesson } from './actions';
import { makeBackupCode } from './backup';
import { NEXT_KEYS } from './ids';
import { freshSave, parseSave } from './model';
import { memoryAdapter } from './storage';
import { SaveStore } from './store';

const stored = (data: Map<string, string>) => {
  const p = parseSave(data.get(NEXT_KEYS.save) ?? null);
  if (p.kind !== 'ok') throw new Error('no save');
  return p.save;
};
const setSession = (key: string, value: unknown) => (s: Parameters<ReturnType<typeof updateLesson>>[0]) => ({
  ...s,
  learn: { ...s.learn, sessions: { ...s.learn.sessions, [key]: value } },
});

describe('unsaved changes survive losing the claim (A11)', () => {
  it('code-codex #5: a failed write, then leaving the page: the change is kept and saved on coming back', () => {
    const a = memoryAdapter();
    const store = new SaveStore({ adapter: a });
    a.fail = true;
    store.setSettings({ sound: true });
    expect(store.flush()).toBe(false);
    store.pause();
    expect(store.status.writer).toBe('elsewhere');
    expect(store.status.unsaved).toBe(true);
    // storage works again; back from the page cache, this tab saves again
    a.fail = false;
    store.takeOver();
    expect(store.status.writer).toBe('active');
    expect(store.get().settings.sound).toBe(true);
    expect(stored(a.data).settings.sound).toBe(true);
    expect(store.status.unsaved).toBe(false);
  });

  it('another tab takes over after a failed write: both tabs’ progress is kept, and the newer board wins', async () => {
    const tabs = memoryTabs();
    const ta = tabs.tab();
    const A = new SaveStore({ adapter: ta });
    await settle(60);
    A.update(setSession('apply:xwing:svlgk3', { b: '0'.repeat(81), told: true }));
    A.flush();
    // A can't write any more; it masters Scanning and moves its board on (both only in memory)
    ta.fail = true;
    A.update(updateLesson('scan', (L) => ({ ...L, mastered: true })));
    A.update(setSession('apply:xwing:svlgk3', { b: '8' + '0'.repeat(80) }));
    expect(A.flush()).toBe(false);
    // B opens and takes over: A tries to write first (fails) and goes read-only
    const B = new SaveStore({ adapter: tabs.tab() });
    await settle(300);
    expect(B.status.writer).toBe('active');
    expect(A.status).toMatchObject({ writer: 'elsewhere', unsaved: true });
    // B plays on: masters Notes and moves the same board further
    B.update(updateLesson('notes', (L) => ({ ...L, mastered: true })));
    B.update(setSession('apply:xwing:svlgk3', { b: '89' + '0'.repeat(79), told: true }));
    B.flush();
    // A's storage works again, and A takes back over
    ta.fail = false;
    A.takeOver();
    await settle(300);
    expect(A.status).toMatchObject({ writer: 'active', unsaved: false });
    const s = stored(tabs.data);
    expect(s.learn.lessons.scan?.mastered).toBe(true);
    expect(s.learn.lessons.notes?.mastered).toBe(true);
    // B's board is newer: A's older one isn't written over it, and the coach flag stays
    expect(s.learn.sessions['apply:xwing:svlgk3']).toEqual({ b: '89' + '0'.repeat(79), told: true });
    // A's board lost to B's newer one: kept aside whole, not thrown away (Codex R1 #3)
    const kept = JSON.parse(tabs.data.get(NEXT_KEYS.kept) ?? '[]') as { save: { learn: { sessions: object } } }[];
    expect(kept.at(-1)?.save.learn.sessions).toMatchObject({ 'apply:xwing:svlgk3': { b: '8' + '0'.repeat(80) } });
    A.dispose(false);
    B.dispose(false);
  });

  it('R1-C3: a newer unrelated write in another tab doesn’t throw away the unsaved board, the coach flag or a setting, and the backup code holds them', async () => {
    const K = 'apply:xwing:svlgk3';
    const tabs = memoryTabs();
    const ta = tabs.tab();
    const A = new SaveStore({ adapter: ta });
    await settle(60);
    A.update(setSession(K, { b: '0'.repeat(81) }));
    expect(A.flush()).toBe(true);
    // storage refuses; A moves the board on, the coach shows an answer, sound goes on; then the page is left
    ta.fail = true;
    const newer = { b: '8' + '0'.repeat(80), told: true };
    A.update(setSession(K, newer));
    A.setSettings({ sound: true });
    A.pause();
    expect(A.status.unsaved).toBe(true);
    const { readBackupCode } = await import('./backup');
    const before = await readBackupCode(await A.makeBackupCode());
    expect(before.sessions[K]).toEqual(newer);
    expect(before.progress.prefs.sound).toBe(true);
    // storage works again; another tab opens and changes only the theme
    ta.fail = false;
    const B = new SaveStore({ adapter: tabs.tab() });
    await settle(300);
    expect(B.status.writer).toBe('active');
    B.setSettings({ theme: 'dark' });
    expect(B.flush()).toBe(true);
    B.dispose();
    await settle(60);
    // the code A makes now still holds A's changes and B's
    const mid = await readBackupCode(await A.makeBackupCode());
    expect(mid.sessions[K]).toEqual(newer);
    expect(mid.progress.prefs.sound).toBe(true);
    expect(mid.progress.theme).toBe('dark');
    A.takeOver();
    await settle(300);
    expect(A.status).toMatchObject({ writer: 'active', unsaved: false });
    const s = stored(tabs.data);
    expect(s.learn.sessions[K]).toEqual(newer);
    expect(s.settings.sound).toBe(true);
    expect(s.settings.theme).toBe('dark');
    A.dispose(false);
  });

  it('a read-only tab with unsaved changes can still make a backup code that holds them', async () => {
    const a = memoryAdapter();
    const store = new SaveStore({ adapter: a });
    a.fail = true;
    store.update(updateLesson('kite', (L) => ({ ...L, mastered: true })));
    store.pause();
    const r = await store.checkRestore(await store.makeBackupCode());
    // can't restore here (not saving), but the code itself must hold the kite
    expect(r.ok).toBe(false);
    const { readBackupCode } = await import('./backup');
    const d = await readBackupCode(await store.makeBackupCode());
    expect(d.progress.lessons.kite?.mastered).toBe(true);
  });
});

describe('a Start over or a restore in another tab is not undone by kept changes (Codex R1 #5)', () => {
  const K = 'apply:xwing:svlgk3';
  /** A has Scanning mastered (saved), then can't save a board move, the coach flag and sound before leaving */
  async function aWithUnsaved() {
    const tabs = memoryTabs();
    const ta = tabs.tab();
    const A = new SaveStore({ adapter: ta });
    await settle(60);
    A.update(updateLesson('scan', (L) => ({ ...L, mastered: true, stage: 'done' })));
    A.update(markPractice('lesson'));
    A.update(setSession(K, { b: '0'.repeat(81) }));
    expect(A.flush()).toBe(true);
    ta.fail = true;
    A.update(setSession(K, { b: '8' + '0'.repeat(80), told: true }));
    A.setSettings({ sound: true });
    A.pause();
    expect(A.status.unsaved).toBe(true);
    ta.fail = false;
    const B = new SaveStore({ adapter: tabs.tab() });
    await settle(300);
    expect(B.status.writer).toBe('active');
    return { tabs, A, B };
  }
  const kept = (data: Map<string, string>) =>
    JSON.parse(data.get(NEXT_KEYS.kept) ?? '[]') as {
      save: { learn: { lessons: Record<string, { mastered: boolean }> } };
    }[];

  it('B starts over, then A takes over: the reset stays, and A’s changes are kept aside, not merged back', async () => {
    const { tabs, A, B } = await aWithUnsaved();
    expect(B.startOver()).toBe(true);
    B.dispose();
    await settle(60);
    // A's backup code doesn't bring the erased progress back either
    const { readBackupCode } = await import('./backup');
    expect((await readBackupCode(await A.makeBackupCode())).progress.lessons.scan?.mastered).toBe(false);
    A.takeOver();
    await settle(300);
    expect(A.status).toMatchObject({ writer: 'active', unsaved: false });
    const s = stored(tabs.data);
    expect(s.learn.lessons.scan?.mastered).toBe(false);
    expect(s.learn.sessions[K]).toBeUndefined();
    expect(s.today.days).toEqual([]);
    expect(s.settings.sound).toBe(false);
    expect(A.get().learn.lessons.scan?.mastered).toBe(false);
    // what A couldn't save is still on the device, whole
    expect(kept(tabs.data).at(-1)?.save.learn.lessons.scan?.mastered).toBe(true);
    A.dispose(false);
  });

  it('B restores a code, then A takes over: the restored progress stays as restored', async () => {
    const { tabs, A, B } = await aWithUnsaved();
    const code = await makeBackupCode(updateLesson('kite', (L) => ({ ...L, mastered: true }))(freshSave()));
    const check = await B.checkRestore(code);
    if (!check.ok) throw new Error(check.message);
    expect(B.applyRestore(check).ok).toBe(true);
    B.dispose();
    await settle(60);
    A.takeOver();
    await settle(300);
    const s = stored(tabs.data);
    expect(s.learn.lessons.kite?.mastered).toBe(true);
    expect(s.learn.lessons.scan?.mastered).toBe(false);
    expect(s.learn.sessions[K]).toBeUndefined();
    expect(s.today.days).toEqual([]);
    expect(kept(tabs.data).at(-1)?.save.learn.lessons.scan?.mastered).toBe(true);
    A.dispose(false);
  });
});

describe('kept changes are not lost if storage still refuses on coming back (A11, B5)', () => {
  it('they stay kept (and in a backup code) until storage works, then go in', async () => {
    const a = memoryAdapter();
    const store = new SaveStore({ adapter: a });
    a.fail = true;
    store.update(updateLesson('scan', (L) => ({ ...L, mastered: true })));
    store.pause();
    store.takeOver(); // storage still refuses, even the claim
    expect(store.status).toMatchObject({ writer: 'active', blocked: 'storage', canSave: false, unsaved: true });
    // nothing new is taken, and the kept change is in a backup code
    expect(store.update(updateLesson('notes', (L) => ({ ...L, mastered: true })))).toBe(false);
    const { readBackupCode } = await import('./backup');
    expect((await readBackupCode(await store.makeBackupCode())).progress.lessons.scan?.mastered).toBe(true);
    // Try again with storage still refusing: the same
    store.retry();
    expect(store.status).toMatchObject({ blocked: 'storage', unsaved: true });
    a.fail = false;
    store.retry();
    expect(store.status).toMatchObject({ writer: 'active', blocked: null, canSave: true, unsaved: false });
    expect(store.get().learn.lessons.scan?.mastered).toBe(true);
    expect(stored(a.data).learn.lessons.scan?.mastered).toBe(true);
  });
});

describe('the losing board is only let go once it is parked (Codex re-review #3)', () => {
  const K = 'apply:xwing:svlgk3';
  /** A's board and coach flag lose to B's board on the same key; when A takes over, storage refuses only the parking */
  async function conflict() {
    const tabs = memoryTabs();
    const ta = tabs.tab();
    const A = new SaveStore({ adapter: ta });
    await settle(60);
    A.update(setSession(K, { b: '0'.repeat(81) }));
    expect(A.flush()).toBe(true);
    ta.fail = true;
    A.update(setSession(K, { b: '8' + '0'.repeat(80), told: true }));
    expect(A.flush()).toBe(false);
    const B = new SaveStore({ adapter: tabs.tab() });
    await settle(300);
    expect(B.status.writer).toBe('active');
    B.update(setSession(K, { b: '09' + '0'.repeat(79) }));
    expect(B.flush()).toBe(true);
    B.dispose(false);
    ta.fail = false;
    const set = ta.set.bind(ta);
    ta.set = (k, v) => (k === NEXT_KEYS.kept ? false : set(k, v));
    A.takeOver();
    await settle(300);
    const allow = () => {
      ta.set = set;
    };
    return { tabs, A, allow };
  }
  const keptBoards = (data: Map<string, string>) =>
    (JSON.parse(data.get(NEXT_KEYS.kept) ?? '[]') as { save: { learn: { sessions: Record<string, unknown> } } }[]).map(
      (k) => k.save.learn.sessions[K],
    );

  it('parking refused: B’s board stays active, the save failed is said, and A’s board is still held', async () => {
    const { tabs, A } = await conflict();
    expect(A.status.writer).toBe('active');
    expect(stored(tabs.data).learn.sessions[K]).toEqual({ b: '09' + '0'.repeat(79) });
    expect(tabs.data.has(NEXT_KEYS.kept)).toBe(false);
    // never reported as saved
    expect(A.status.saveFailed).toBe(true);
    expect(A.flush()).toBe(false);
    A.dispose(false);
  });

  it('once storage takes it, the next flush parks A’s board and the failure clears', async () => {
    const { tabs, A, allow } = await conflict();
    allow();
    expect(A.flush()).toBe(true);
    expect(A.status.saveFailed).toBe(false);
    expect(keptBoards(tabs.data)).toEqual([{ b: '8' + '0'.repeat(80), told: true }]);
    expect(stored(tabs.data).learn.sessions[K]).toEqual({ b: '09' + '0'.repeat(79) });
    A.dispose(false);
  });
});
