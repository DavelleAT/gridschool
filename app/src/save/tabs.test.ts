// Two tabs on one device (review blockers 1-3): one tab saves at a time; the other is read-only and follows it.
import { describe, expect, it } from 'vitest';
import { fakeLocks, memoryTabs, settle } from './__tests__/tabs';
import { markPractice, recordSolve, setPlayGame, updateLesson } from './actions';
import { LIVE_KEYS, NEXT_KEYS } from './ids';
import { parseSave, readPlayGame } from './model';
import { SaveStore } from './store';
import { tabWriter } from './writer';
import type { PlayGameSave, SaveV1 } from './types';

const stored = (data: Map<string, string>): SaveV1 => {
  const r = parseSave(data.get(NEXT_KEYS.save) ?? null);
  if (r.kind !== 'ok') throw new Error('no save stored');
  return r.save;
};
const kept = (s: SaveV1): boolean => (Object.values(s.today.streak.did)[0] ?? []).includes('keep');
const mastered = (s: SaveV1): boolean => !!s.learn.lessons.scan?.mastered;

describe('two tabs never lose each other’s progress', () => {
  it('Dim finished numbers, turned on in one tab, is on in the other, and stays on when that one saves', async () => {
    const tabs = memoryTabs();
    const a = new SaveStore({ adapter: tabs.tab() });
    await settle();
    const b = new SaveStore({ adapter: tabs.tab() });
    await settle(300);
    b.setSettings({ dimFinished: true });
    b.flush();
    await settle();
    expect(a.get().settings.dimFinished).toBe(true);
    a.takeOver();
    await settle(300);
    a.update(markPractice('keep'));
    a.flush();
    expect(stored(tabs.data).settings.dimFinished).toBe(true);
  });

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

for (const mode of ['storage claim', 'Web Locks'] as const) {
  describe('verification blocker: a tab still starting takes no edits (' + mode + ')', () => {
    const board = (cells: number[]): PlayGameSave =>
      ({
        data: { b: [...cells, ...Array.from({ length: 81 - cells.length }, () => 0)] },
        elapsed: 1,
      }) as unknown as PlayGameSave;
    const digits = (s: SaveV1): number[] => (readPlayGame(s, 0)?.data.b ?? []).slice(0, 2);

    it('A’s unwritten move survives B opening the same puzzle and moving on the older board during handoff', async () => {
      const tabs = memoryTabs();
      const locks = mode === 'Web Locks' ? fakeLocks() : null;
      const open = (): SaveStore => {
        const adapter = tabs.tab();
        return new SaveStore({ adapter, writeDelay: 1000, writer: tabWriter(adapter, { locks, handoffMs: 30 }) });
      };
      const a = open();
      await settle();
      a.update((x) => ({ ...x, play: { ...x.play, n: [1, 0, 0, 0], cur: [0, -1, -1, -1] } }));
      a.update(setPlayGame(0, 0, board([0, 0])));
      a.flush();
      // A enters a digit; it waits for the debounce
      a.update(setPlayGame(0, 0, board([1, 0])));
      // B opens and gets the older board at startup
      const b = open();
      expect(b.getStatus().writer).toBe('starting');
      expect(digits(b.get())).toEqual([0, 0]);
      // while it waits to save, B's move on that board is refused
      b.update(setPlayGame(0, 0, board([0, 2])));
      await settle(80);
      // A saved its move during the handoff ...
      expect(b.getStatus()).toMatchObject({ writer: 'active', canSave: true });
      // ... and B's flush doesn't put its stale board over it (the review saw [0, 2] here)
      b.flush();
      expect(digits(stored(tabs.data))).toEqual([1, 0]);
      // B shows the board it loaded after taking over
      expect(digits(b.get())).toEqual([1, 0]);
      // now B's edits count, on the board it has loaded
      b.update(setPlayGame(0, 0, board([1, 2])));
      b.flush();
      expect(digits(stored(tabs.data))).toEqual([1, 2]);
    });

    it('no progress change of any kind is taken while starting', async () => {
      const tabs = memoryTabs();
      const locks = mode === 'Web Locks' ? fakeLocks() : null;
      const first = tabs.tab();
      const a = new SaveStore({ adapter: first, writer: tabWriter(first, { locks, handoffMs: 30 }) });
      await settle();
      const adapter = tabs.tab();
      const b = new SaveStore({ adapter, writer: tabWriter(adapter, { locks, handoffMs: 30 }) });
      expect(b.getStatus().writer).toBe('starting');
      const before = b.get();
      b.update(markPractice('lesson'));
      b.update(recordSolve(0, 100));
      b.update(updateLesson('scan', (L) => ({ ...L, mastered: true })));
      b.setSettings({ sound: true });
      expect(b.get()).toBe(before);
      await settle(80);
      expect(b.getStatus().canSave).toBe(true);
      expect(hasNothing(b.get())).toBe(true);
      expect(a.getStatus().canSave).toBe(false);
    });
  });
}

const hasNothing = (s: SaveV1): boolean =>
  s.today.days.length === 0 && s.stats.solved[0] === 0 && !s.learn.lessons.scan?.mastered && !s.settings.sound;

describe('the Play clock at a handoff (switch review: flush the clock before the writer hands over)', () => {
  const board = { b: Array.from({ length: 81 }, () => 0) };
  for (const to of ['another tab', 'the old app (a rollback)'] as const)
    it(
      'a handoff to ' + to + ' saves the time ticked on screen since the last save, as leaving the page does',
      async () => {
        const tabs = memoryTabs();
        const adapter = tabs.tab({ allowLiveKeys: true });
        const a = new SaveStore({
          adapter,
          ownLiveKeys: true,
          writer: tabWriter(adapter, { liveTabKeys: true, handoffMs: 20 }),
        });
        await settle(60);
        a.update((s) => ({ ...s, play: { ...s.play, level: 0, n: [1, 0, 0, 0], cur: [0, -1, -1, -1] } }));
        a.update(setPlayGame(0, 0, { data: board, elapsed: 1000 } as unknown as PlayGameSave));
        a.flush();
        // the clock ran on screen since that save (the Play screen's leave work persists it)
        a.onLeave(() => {
          a.update(setPlayGame(0, 0, { data: board, elapsed: 4200 } as unknown as PlayGameSave));
        });
        if (to === 'another tab') {
          const other = tabs.tab({ allowLiveKeys: true });
          new SaveStore({
            adapter: other,
            ownLiveKeys: true,
            writer: tabWriter(other, { liveTabKeys: true, handoffMs: 20 }),
          });
        } else {
          const oldTab = tabs.tab({ allowLiveKeys: true });
          oldTab.set(LIVE_KEYS.tabRequest, JSON.stringify({ from: tabs.data.get(LIVE_KEYS.tab), to: 'old2' }));
        }
        await settle(80);
        expect(a.getStatus().canSave).toBe(false);
        expect(readPlayGame(stored(tabs.data), 0)?.elapsed).toBe(4200);
        if (to !== 'another tab') {
          const live = JSON.parse(tabs.data.get(LIVE_KEYS.store) ?? '{}') as {
            sessions: Record<string, { elapsed: number }>;
          };
          expect(live.sessions['play:0:0']?.elapsed).toBe(4200);
        }
      },
    );
});

// Codex R1-lite review #5: Restore built what it would leave from this tab's save, then waited for the engine's check;
// the change count it kept to ask again was taken after that wait. A handoff during the check (another tab takes over,
// changes progress, gives it back) left a restore built on the old save that looked current.
describe('R1L-C5: a restore checked across a handoff is never applied over newer progress', () => {
  const solves = (s: SaveV1) => s.stats.solved.reduce((x, y) => x + y, 0);
  /** a code with a skill learned and no stats (as the live app's codes are): the restore keeps this tab's stats */
  async function code(): Promise<string> {
    const { backupPayload } = await import('./backup');
    const { freshSave } = await import('./model');
    const s = freshSave();
    const raw = backupPayload({
      ...s,
      learn: {
        ...s.learn,
        lessons: { ...s.learn.lessons, kite: { ...s.learn.lessons.kite, mastered: true } as never },
      },
    });
    delete raw.stats;
    return 'GS0.' + Buffer.from(JSON.stringify(raw)).toString('base64url');
  }
  /** a verifier that waits until released */
  function deferred() {
    let release: (ok: boolean) => void = () => undefined;
    const verify = () =>
      new Promise<boolean>((r) => {
        release = r;
      });
    return {
      verify,
      release: (ok = true) => {
        release(ok);
      },
    };
  }
  async function twoTabs(setup: (a: SaveStore) => void) {
    const tabs = memoryTabs();
    const a = new SaveStore({ adapter: tabs.tab(), writeDelay: 0 });
    await settle();
    setup(a);
    a.flush();
    const b = new SaveStore({ adapter: tabs.tab(), writeDelay: 0 });
    await settle(300);
    // A saves when the check starts
    a.takeOver();
    await settle(300);
    expect(a.status.canSave).toBe(true);
    return { tabs, a, b };
  }

  it('A has a solve; during the check B takes over and starts over, then A takes back: no restore of the old solve', async () => {
    const { tabs, a, b } = await twoTabs((s) => s.update(recordSolve(0, 100, false)));
    const d = deferred();
    const check = a.checkRestore(await code(), 'home', d.verify);
    await settle();
    b.takeOver();
    await settle(300);
    expect(b.startOver()).toBe(true);
    await settle();
    a.takeOver();
    await settle(300);
    expect(solves(a.get())).toBe(0);
    d.release();
    const r = await check;
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.message).toBe('Your progress just changed. Tap Restore again.');
    expect(solves(stored(tabs.data))).toBe(0);
  });

  it('B adds a solve during the check, then A takes back: the old zero is not restored over it', async () => {
    const { tabs, a, b } = await twoTabs((s) => s.update(updateLesson('scan', (L) => ({ ...L, seen: true }))));
    const d = deferred();
    const check = a.checkRestore(await code(), 'home', d.verify);
    await settle();
    b.takeOver();
    await settle(300);
    b.update(recordSolve(1, 200, false));
    b.flush();
    await settle();
    a.takeOver();
    await settle(300);
    d.release();
    const r = await check;
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.message).toBe('Your progress just changed. Tap Restore again.');
    if (r.ok) a.applyRestore(r);
    expect(solves(stored(tabs.data))).toBe(1);
    expect(solves(a.get())).toBe(1);
  });

  it('a change in this tab during the check asks for another check; none: the restore goes ahead', async () => {
    const { a } = await twoTabs((s) => s.update(updateLesson('scan', (L) => ({ ...L, seen: true }))));
    const d = deferred();
    const check = a.checkRestore(await code(), 'home', d.verify);
    await settle();
    a.update(recordSolve(0, 100, false));
    d.release();
    expect((await check).ok).toBe(false);
    const again = deferred();
    const next = a.checkRestore(await code(), 'home', again.verify);
    await settle();
    again.release();
    const r = await next;
    if (!r.ok) throw new Error(r.message);
    expect(r.here.solved).toBe(1);
    expect(a.applyRestore(r).ok).toBe(true);
    expect(a.get().learn.lessons.kite?.mastered).toBe(true);
  });
});
