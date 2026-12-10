// @vitest-environment node
// readPlayGame against the live app's Play reader (js/play.js startGame + playRepair).
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { describe, expect, it } from 'vitest';
import { LEGACY_ROOT, canon, viaJSON } from './__tests__/oldApp';
import { sanitizeLegacy } from './legacy';
import { freshSave, fromLegacy, playGameKey, readPlayGame } from './model';
import type { SaveV1 } from './types';

/** the live app's playRepair (the board shape checks), with no givens */
function oldRepair(): (d: unknown) => unknown {
  const play = fs.readFileSync(path.join(LEGACY_ROOT, 'js/play.js'), 'utf8');
  const a = play.indexOf('const playMasks=');
  const b = play.indexOf('const playSaved=');
  const ctx: Record<string, unknown> = {};
  vm.createContext(ctx);
  vm.runInContext(
    'const emptyNotes=()=>Array(81).fill(0);\n' +
      play.slice(a, b) +
      '\nthis.repair=d=>playRepair(d,Array(81).fill(0));',
    ctx,
  );
  return ctx.repair as (d: unknown) => unknown;
}

const board = (extra: Record<string, unknown> = {}) => ({
  b: Array.from({ length: 81 }, (_, i) => i % 10),
  ...extra,
});
function withGame(game: unknown, mode: 'coach' | 'free' = 'free'): SaveV1 {
  const s = freshSave(1);
  return {
    ...s,
    play: { ...s.play, mode, level: 2, n: [0, 0, 4, 0], cur: [-1, -1, 3, -1], games: { [playGameKey(2, 3)]: game } },
  };
}

describe('readPlayGame reads a puzzle in progress as the live app does', () => {
  it('a puzzle from before modes were kept per game, with hints, reopens coached (even if Play is on free)', () => {
    const g = readPlayGame(withGame({ data: board({ hints: [{ tier: 1 }] }) }, 'free'), 2);
    expect(g?.mode).toBe('coach');
  });
  it('one with no hints takes the mode Play is on', () => {
    expect(readPlayGame(withGame({ data: board() }, 'free'), 2)?.mode).toBe('free');
    expect(readPlayGame(withGame({ data: board() }, 'coach'), 2)?.mode).toBe('coach');
    // hints that are junk don't count (the live app filters them first)
    expect(readPlayGame(withGame({ data: board({ hints: ['x', { tier: 'a' }] }) }, 'free'), 2)?.mode).toBe('free');
  });
  it('a saved mode wins', () => {
    expect(readPlayGame(withGame({ data: board({ hints: [{ tier: 1 }] }), mode: 'free' }), 2)?.mode).toBe('free');
  });
  it('a finished puzzle is never paused and keeps no coach hint', () => {
    const g = readPlayGame(withGame({ data: board({ finished: 5 }), paused: true, hint: 2 }), 2);
    expect(g?.paused).toBe(false);
    expect(g?.hint).toBe(0);
    const open = readPlayGame(withGame({ data: board(), paused: true, hint: 2 }), 2);
    expect(open?.paused).toBe(true);
    expect(open?.hint).toBe(2);
  });
  it('the board repairs match the live playRepair', () => {
    const repair = oldRepair();
    const cases = [
      board(),
      board({ notes: [1, 2], corner: Array.from({ length: 81 }, () => 1024), mistakes: -2, log: [1, 'x', [2], ['a']] }),
      board({ hints: [{ tier: 1 }, null, { tier: 'x' }], seen: 'x', last: { cell: 3, text: 'why' } }),
      board({
        last: { cell: 'x', text: 'y' },
        reasons: { 4: { cell: 4, text: 'a' }, 5: { cell: 'no' }, 6: 7 },
        seen: [1],
      }),
      board({ reasons: [1], finished: 1764000000000 }),
    ];
    for (const c of cases) {
      const mine = readPlayGame(withGame({ data: viaJSON(c) }), 2)?.data;
      expect(canon(mine)).toBe(canon(viaJSON(repair(viaJSON(c)))));
    }
  });
  it('a finished mark that is not a time becomes one', () => {
    const g = readPlayGame(withGame({ data: board({ finished: true }) }), 2);
    expect(typeof g?.data.finished).toBe('number');
  });
  it('undo and redo steps that cannot be repaired are dropped', () => {
    const g = readPlayGame(
      withGame({ data: board(), undo: [board(), { b: [1] }, 'x'], redo: [board({ notes: 5 })] }),
      2,
    );
    expect(g?.undo).toHaveLength(1);
    expect(g?.redo[0]?.notes).toHaveLength(81);
  });

  it('fixture: an old coached puzzle imported from the live save (no mode, global mode free) reopens coached', () => {
    const live = {
      v: 7,
      lessons: {},
      play: { level: 1, mode: 'free', n: [0, 2, 0, 0], cur: [-1, 1, -1, -1] },
      sessions: { 'play:1:1': { data: board({ hints: [{ tier: 2 }] }), elapsed: 95 } },
    };
    const g = readPlayGame(fromLegacy(sanitizeLegacy(viaJSON(live))), 1);
    expect(g?.mode).toBe('coach');
    expect(g?.elapsed).toBe(95);
  });
});
