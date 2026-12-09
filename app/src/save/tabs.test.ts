// Two tabs on one device (review blockers 1-3): one tab saves at a time; the other is read-only and follows it.
import { describe, expect, it } from 'vitest';
import { memoryTabs, settle } from './__tests__/tabs';
import { markPractice, recordSolve, setPlayGame, updateLesson } from './actions';
import { NEXT_KEYS } from './ids';
import { parseSave, readPlayGame } from './model';
import { SaveStore } from './store';
import type { PlayGameSave, SaveV1 } from './types';

const stored = (data: Map<string, string>): SaveV1 => {
  const r = parseSave(data.get(NEXT_KEYS.save) ?? null);
  if (r.kind !== 'ok') throw new Error('no save stored');
  return r.save;
};
const kept = (s: SaveV1): boolean => (Object.values(s.today.streak.did)[0] ?? []).includes('keep');
const mastered = (s: SaveV1): boolean => !!s.learn.lessons.scan?.mastered;

describe('two tabs never lose each other’s progress', () => {
  it('blocker 1: a write in one tab during another tab’s commit', async () => {
    const tabs = memoryTabs();
    const a = new SaveStore({ adapter: tabs.tab() });
    await settle();
    const b = new SaveStore({ adapter: tabs.tab() });
    await settle(300);
    a.update(markPractice('keep'));
    b.update(updateLesson('scan', (L) => ({ ...L, mastered: true })));
    // tab B commits while tab A is in the middle of its own commit
    let once = true;
    tabs.onSet = (key) => {
      if (key !== NEXT_KEYS.save && once) {
        once = false;
        b.flush();
      }
    };
    a.flush();
    tabs.onSet = null;
    b.flush();
    await settle();
    const s = stored(tabs.data);
    expect(mastered(s)).toBe(true);
    // A's change is either saved, or A says it can't save (it's read-only while B is open)
    expect(kept(s) || !a.status.canSave).toBe(true);
    expect(a.status.canSave).toBe(false);
    expect(b.status.canSave).toBe(true);
    // the read-only tab shows what is saved
    expect(mastered(a.get())).toBe(true);
    // A takes over: B saves what it has first, A starts from the stored save
    a.takeOver();
    await settle(300);
    expect(a.status.canSave).toBe(true);
    expect(b.status.canSave).toBe(false);
    a.update(markPractice('keep'));
    a.flush();
    await settle();
    expect(kept(stored(tabs.data)) && mastered(stored(tabs.data))).toBe(true);
    expect(kept(b.get())).toBe(true);
  });

  it('blocker 2: the same puzzle open in two tabs', async () => {
    const tabs = memoryTabs();
    const a = new SaveStore({ adapter: tabs.tab() });
    await settle();
    const b = new SaveStore({ adapter: tabs.tab() });
    await settle(300);
    const game = (digit: number): PlayGameSave =>
      ({ data: { b: [digit, ...Array.from({ length: 80 }, () => 0)] }, elapsed: digit }) as unknown as PlayGameSave;
    const open = (s: SaveStore): void => {
      s.update((x) => ({ ...x, play: { ...x.play, n: [1, 0, 0, 0], cur: [0, -1, -1, -1] } }));
    };
    open(a);
    open(b);
    a.update(setPlayGame(0, 0, game(5)));
    const aMoved = readPlayGame(a.get(), 0)?.data.b[0] === 5;
    b.update(setPlayGame(0, 0, game(7)));
    a.flush();
    b.flush();
    await settle();
    const first = readPlayGame(stored(tabs.data), 0)?.data.b[0];
    // B's move is saved; a move A showed was never silently lost: A couldn't make it (read-only)
    expect(first).toBe(7);
    expect(aMoved).toBe(false);
    expect(a.status.canSave).toBe(false);
    expect(readPlayGame(a.get(), 0)?.data.b[0]).toBe(7);
  });

  it('blocker 3: a restore in a stale tab can’t erase progress made in another tab', async () => {
    const tabs = memoryTabs();
    const a = new SaveStore({ adapter: tabs.tab() });
    await settle();
    const b = new SaveStore({ adapter: tabs.tab() });
    await settle(300);
    b.update(updateLesson('scan', (L) => ({ ...L, mastered: true })));
    b.flush();
    // A restores before B's save reaches it
    const code = await new SaveStore({ adapter: tabs.tab() }).makeBackupCode().catch(() => '');
    const check = await a.checkRestore(code || 'GS0.e30');
    if (check.ok) a.applyRestore(check);
    await settle();
    expect(mastered(stored(tabs.data))).toBe(true);
  });
});

describe('restore checks again what it previewed', () => {
  it('a change after the preview makes it ask again; nothing is written', async () => {
    const tabs = memoryTabs();
    const s = new SaveStore({ adapter: tabs.tab() });
    const code = await s.makeBackupCode();
    s.update(updateLesson('kite', (L) => ({ ...L, seen: true })));
    const check = await s.checkRestore(code);
    if (!check.ok) throw new Error(check.message);
    s.update(markPractice('lesson'));
    const before = tabs.data.get(NEXT_KEYS.save);
    const r = s.applyRestore(check);
    expect(r.ok).toBe(false);
    expect(r.stale).toBe(true);
    expect(tabs.data.get(NEXT_KEYS.save)).toBe(before);
    expect(s.get().learn.lessons.kite?.seen).toBe(true);
    // a fresh preview goes through
    const again = await s.checkRestore(code);
    if (!again.ok) throw new Error(again.message);
    expect(s.applyRestore(again).ok).toBe(true);
  });

  it('progress only the new app keeps (puzzles solved) counts as something to lose', async () => {
    const s = new SaveStore({ adapter: memoryTabs().tab() });
    const code = await s.makeBackupCode();
    s.update(recordSolve(0, 300));
    const check = await s.checkRestore(code);
    expect(check.ok && check.askFirst).toBe(true);
  });
});
