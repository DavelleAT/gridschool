// A game's undo steps, kept small: each as what changed from the step after it, back from the board as it is now. Up to 11
// puzzles can be open with 40 steps each, and a whole board for every step would fill the phone's storage.
// What comes back is exactly what went in. Steps that can't be read are dropped, all of them, and the board stays.
import { isPlain, keeps, repairBoard } from './model';
import type { PlayBoardSave, PlayGameSave } from './types';

/** How one field was: a value, gone, a list's first `n`, an 81-list's changed squares, or a record's changed entries. */
type Was = { v: unknown } | { x: 1 } | { n: number } | { a: number[] } | { o: Record<string, unknown>; x: string[] };
type Step = Record<string, Was>;
export interface PackedGame extends Omit<PlayGameSave, 'undo' | 'redo'> {
  undo: [];
  redo: [];
  /** the steps back and the steps forward, nearest first */
  steps?: { undo: Step[]; redo: Step[] };
}

const same = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b);
const isBoardList = (x: unknown): x is number[] =>
  Array.isArray(x) && x.length === 81 && x.every((n) => typeof n === 'number');

function wasOf(was: unknown, is: unknown): Was {
  if (isBoardList(was) && isBoardList(is)) return { a: was.flatMap((n, i) => (n === is[i] ? [] : [i, n])) };
  if (Array.isArray(was) && Array.isArray(is) && same(was, is.slice(0, was.length))) return { n: was.length };
  if (isPlain(was) && isPlain(is))
    return {
      o: Object.fromEntries(Object.entries(was).filter(([k, v]) => !same(v, is[k]))),
      x: Object.keys(is).filter((k) => !Object.hasOwn(was, k)),
    };
  return { v: was };
}
function stepBack(from: PlayBoardSave, to: PlayBoardSave): Step {
  const a = from as unknown as Record<string, unknown>,
    b = to as unknown as Record<string, unknown>;
  const step: Step = {};
  for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) {
    if (b[k] === undefined) {
      if (a[k] !== undefined) step[k] = { x: 1 };
    } else if (!same(a[k], b[k])) step[k] = wasOf(b[k], a[k]);
  }
  return step;
}
const pack = (now: PlayBoardSave, steps: readonly PlayBoardSave[]): Step[] => {
  let from = now;
  return [...steps].reverse().map((to) => {
    const step = stepBack(from, to);
    from = to;
    return step;
  });
};

function fieldBack(is: unknown, was: unknown): unknown {
  if (!isPlain(was)) throw new TypeError('a step that isn’t one');
  if ('v' in was) return was.v;
  if (Array.isArray(was.a) && isBoardList(is)) {
    const out = [...is];
    for (let k = 0; k < was.a.length; k += 2) {
      const i: unknown = was.a[k],
        n: unknown = was.a[k + 1];
      if (!Number.isInteger(i) || (i as number) < 0 || (i as number) > 80 || typeof n !== 'number')
        throw new TypeError('not a square');
      out[i as number] = n;
    }
    return out;
  }
  if (Number.isInteger(was.n) && Array.isArray(is)) return is.slice(0, was.n as number);
  if (isPlain(was.o) && Array.isArray(was.x) && isPlain(is)) {
    const gone = new Set<unknown>(was.x);
    return { ...Object.fromEntries(Object.entries(is).filter(([k]) => !gone.has(k))), ...was.o };
  }
  if (was.x === 1) return undefined;
  throw new TypeError('a change that isn’t one');
}
function unpack(now: PlayBoardSave, steps: unknown, given: string): PlayBoardSave[] {
  if (!Array.isArray(steps) || steps.length > 100) return [];
  try {
    let from = now;
    return steps
      .map((step: unknown) => {
        if (!isPlain(step)) throw new TypeError('a step that isn’t one');
        const next: Record<string, unknown> = { ...from };
        for (const [k, was] of Object.entries(step)) {
          const v = fieldBack(next[k], was);
          if (v === undefined) Reflect.deleteProperty(next, k);
          else next[k] = v;
        }
        const board = repairBoard(next);
        if (!board || !keeps(given, board.b)) throw new TypeError('not a board');
        from = board;
        return board;
      })
      .reverse();
  } catch {
    return [];
  }
}

export function packGame(game: PlayGameSave): PackedGame {
  const { undo, redo, ...rest } = game;
  const steps = { undo: pack(game.data, undo), redo: pack(game.data, redo) };
  return { ...rest, undo: [], redo: [], ...(undo.length || redo.length ? { steps } : {}) };
}
/** The game with its steps back, from one that has been read (readGame). `steps` is untrusted. */
export function withSteps(game: PlayGameSave, steps: unknown, given: string): PlayGameSave {
  if (!isPlain(steps)) return game;
  return {
    ...game,
    undo: unpack(game.data, steps.undo, given),
    redo: unpack(game.data, steps.redo, given),
  };
}
