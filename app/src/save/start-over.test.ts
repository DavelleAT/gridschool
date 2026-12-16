// About → Start over (review 4, A17): written first, and said only once storage has it. What it leaves in storage
// (the save, the spare copy, the old app's copy) is exactly what main's way left (update(startOver), then a write):
// how a save is recovered later is unchanged by this round.
import { describe, expect, it } from 'vitest';
import { recordSolve, startOver, updateLesson } from './actions';
import { LIVE_KEYS, NEXT_KEYS } from './ids';
import { memoryAdapter, type MemoryAdapter } from './storage';
import { SaveStore } from './store';
import { WRITER_KEY } from './writer';

const NOW = Date.UTC(2026, 11, 10, 15, 0, 0);
const mastered = (id: string) => updateLesson(id, (L) => ({ ...L, mastered: true, stage: 'done' }));

/** A player after the switch: one puzzle solved (saved), then Scanning mastered (saved). */
function played(): MemoryAdapter {
  const a = memoryAdapter();
  const s = new SaveStore({ adapter: a, now: () => NOW });
  s.update(recordSolve(0, 100));
  expect(s.flush()).toBe(true);
  s.update(mastered('scan'));
  expect(s.flush()).toBe(true);
  s.dispose(false);
  return a;
}

/** what storage holds, without the tabs' claims to save (a random token per tab) */
const stored = (a: MemoryAdapter): Record<string, string> =>
  Object.fromEntries([...a.data].filter(([k]) => k !== WRITER_KEY && k !== LIVE_KEYS.tab));

/** storage refuses only `key` */
const refuse = (a: MemoryAdapter, key: string) => {
  const set = a.set.bind(a);
  a.set = (k, v) => (k === key ? false : set(k, v));
};

describe('Start over is written before it says so (A17)', () => {
  it('a Start over whose write is refused changes nothing and says so', () => {
    const a = played();
    const s = new SaveStore({ adapter: a, now: () => NOW });
    a.fail = true;
    expect(s.startOver()).toBe(false);
    expect(s.get().learn.lessons.scan?.mastered).toBe(true);
    expect(s.getStatus().saveFailed).toBe(true);
    a.fail = false;
    s.dispose();
    expect(new SaveStore({ adapter: a }).get().learn.lessons.scan?.mastered).toBe(true);
  });

  it('a Start over keeps the settings, as before', () => {
    const a = played();
    const s = new SaveStore({ adapter: a, now: () => NOW });
    s.setSettings({ sound: true });
    expect(s.startOver()).toBe(true);
    expect(s.get().settings.sound).toBe(true);
    expect(s.get().app.welcomed).toBe(false);
    expect(s.get().learn.lessons.scan?.mastered).toBe(false);
    expect(s.getStatus().saveFailed).toBe(false);
  });

  it('the old app’s copy refused: erased here, and it counts as a failed save (saveFailed), as on main', () => {
    const a = played();
    const s = new SaveStore({ adapter: a, now: () => NOW });
    refuse(a, LIVE_KEYS.store);
    expect(s.startOver()).toBe(true);
    expect(s.get().learn.lessons.scan?.mastered).toBe(false);
    expect(s.getStatus().saveFailed).toBe(true);
  });

  for (const [name, key] of [
    ['every write goes in', null],
    ['the old app’s copy refused', LIVE_KEYS.store],
    ['the spare copy refused', NEXT_KEYS.lastGood],
  ] as const)
    it(
      name + ': storage after Start over is exactly what main’s way leaves (the spare, the old app’s copy, all of it)',
      () => {
        const mine = played();
        const theirs = memoryAdapter(Object.fromEntries(mine.data));
        const A = new SaveStore({ adapter: mine, now: () => NOW });
        const B = new SaveStore({ adapter: theirs, now: () => NOW });
        if (key) {
          refuse(mine, key);
          refuse(theirs, key);
        }
        expect(A.startOver()).toBe(true);
        // main: About changed the save in memory, and it was written
        expect(B.update(startOver)).toBe(true);
        B.flush();
        expect(stored(mine)).toEqual(stored(theirs));
        expect(A.getStatus().saveFailed).toBe(B.getStatus().saveFailed);
        // and so is what a later visit recovers when gsnext.save is lost
        A.dispose(false);
        B.dispose(false);
        mine.data.delete(NEXT_KEYS.save);
        theirs.data.delete(NEXT_KEYS.save);
        const a2 = new SaveStore({ adapter: memoryAdapter(Object.fromEntries(mine.data)), now: () => NOW });
        const b2 = new SaveStore({ adapter: memoryAdapter(Object.fromEntries(theirs.data)), now: () => NOW });
        expect(a2.get()).toEqual(b2.get());
      },
    );
});
