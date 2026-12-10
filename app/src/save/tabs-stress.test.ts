/* eslint-disable @typescript-eslint/no-non-null-assertion -- indices into lists the test just built */
// T4 (fix round, 12/9): "unlocked lessons and both checkpoints went back to Locked" after a restore and an hour of two
// tabs, offline, Play and Spot. Not reproduced by either review. This drives the save the way that hour did, at random
// but repeatably: a restore first, then up to three tabs mastering skills, handing over ("Use this tab"), hiding,
// reloading and coming back from the back-forward cache, with and without Web Locks, before and after the switch.
// Whatever happens, a skill mastered and written never goes back to unmastered, and a tab that saves shows all of it.
import { describe, expect, it } from 'vitest';
import { fakeLocks, memoryTabs, settle } from './__tests__/tabs';
import { updateLesson } from './actions';
import { LESSON_IDS, NEXT_KEYS } from './ids';
import { parseSave } from './model';
import { SaveStore } from './store';
import { tabWriter } from './writer';
import type { SaveV1 } from './types';

const masteredIds = (s: SaveV1): string[] => LESSON_IDS.filter((id) => s.learn.lessons[id]?.mastered);
function rng(seed: number): () => number {
  let x = seed;
  return () => {
    x = (x * 1103515245 + 12345) % 2147483648;
    return x / 2147483648;
  };
}

describe.each([
  ['storage claim only, before the switch', false, false],
  ['Web Locks, before the switch', true, false],
  ['storage claim only, after the switch', false, true],
  ['Web Locks, after the switch', true, true],
])('T4: progress never goes back (%s)', (_name, withLocks, ownLive) => {
  it.each([1, 2, 3, 4, 5])('seed %i: 150 random steps after a restore', { timeout: 60_000 }, async (seed) => {
    const rand = rng(seed);
    const tabs = memoryTabs();
    const locks = withLocks ? fakeLocks() : null;
    const open = (): SaveStore => {
      const adapter = tabs.tab({ allowLiveKeys: ownLive });
      return new SaveStore({
        adapter,
        ownLiveKeys: ownLive,
        writer: tabWriter(adapter, { locks, liveTabKeys: ownLive, handoffMs: 5 }),
      });
    };
    const stored = (): SaveV1 | null => {
      const r = parseSave(tabs.data.get(NEXT_KEYS.save) ?? null);
      return r.kind === 'ok' ? r.save : null;
    };
    // the tester code: two skills mastered
    const maker = open();
    await settle(300);
    maker.update(updateLesson('scan', (L) => ({ ...L, mastered: true })));
    maker.update(updateLesson('notes', (L) => ({ ...L, mastered: true })));
    const code = await maker.makeBackupCode();
    maker.dispose(false);
    tabs.data.clear();
    // a fresh device restores it
    const first = open();
    await settle(300);
    const check = await first.checkRestore(code);
    if (!check.ok) throw new Error(check.message);
    expect(first.applyRestore(check).ok).toBe(true);
    let floor = masteredIds(stored()!);
    expect(floor).toEqual(['scan', 'notes']);

    const live: SaveStore[] = [first];
    for (let step = 0; step < 150; step++) {
      const r = rand();
      const k = Math.floor(rand() * live.length);
      const tab = live[k]!;
      if (r < 0.4) {
        const id = LESSON_IDS[Math.floor(rand() * LESSON_IDS.length)]!;
        tab.update(updateLesson(id, (L) => ({ ...L, mastered: true })));
        if (rand() < 0.5) tab.flush();
      } else if (r < 0.55) tab.takeOver();
      else if (r < 0.65)
        tab.pause(); // pagehide: write and let go
      else if (r < 0.75) {
        tab.leaving(); // hidden, still open
      } else if (r < 0.85 && live.length < 3)
        live.push(open()); // a new tab
      else if (r < 0.93) {
        // a reload: this tab's page goes (writing on the way out), a new one opens
        tab.pause();
        tab.dispose(false);
        live[k] = open();
      } else tab.takeOver(); // back from the back-forward cache (pageshow persisted)
      await settle(rand() < 0.3 ? 10 : 0);
      const now = stored();
      if (!now) continue;
      const ids = masteredIds(now);
      expect(
        floor.filter((id) => !ids.includes(id)),
        `step ${String(step)}: mastered skills went back`,
      ).toEqual([]);
      floor = ids;
      for (const t of live)
        if (t.status.canSave)
          expect(
            floor.filter((id) => !masteredIds(t.get()).includes(id)),
            `step ${String(step)}: the saving tab shows less than is saved`,
          ).toEqual([]);
    }
    for (const t of live) t.dispose();
    await settle(300);
    const end = masteredIds(stored()!);
    expect(floor.filter((id) => !end.includes(id))).toEqual([]);
    expect(end.length).toBeGreaterThan(2);
  });
});
