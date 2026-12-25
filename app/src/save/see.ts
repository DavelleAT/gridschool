// "What do you see?" and the mix take turns on Today: whose day it is, and the boards already had, so the next ones are
// new. One record among the lesson sessions, 'see', for the reason skillPuzzle.ts gives: every version of the app keeps
// a session it doesn't know, so an older one opens this save and loses nothing.
import { isDayKey, localDay } from './legacy';
import { isPlain } from './model';
import type { Recipe } from './store';
import type { SaveV1 } from './types';

export const SEE_KEY = 'see';
export type Turn = 'mix' | 'see';
export interface SeeRecord {
  /** the last day Today offered one of the two, and which */
  day: string;
  turn: Turn;
  /** boards had, by their number, the latest last: the rounds', and the long puzzles */
  had: number[];
  long: number[];
}
/** More than there are, so nothing had is forgotten; it only stops a broken save from growing. */
const MOST_HAD = 400;

const numbers = (x: unknown): number[] =>
  Array.isArray(x)
    ? [...new Set(x.filter((n): n is number => Number.isInteger(n) && n >= 0 && n < 10_000))].slice(-MOST_HAD)
    : [];
const recordOf = (raw: unknown): SeeRecord | null =>
  isPlain(raw)
    ? {
        day: isDayKey(raw.day) ? raw.day : '',
        turn: raw.turn === 'see' ? 'see' : 'mix',
        had: numbers(raw.had),
        long: numbers(raw.long),
      }
    : null;
export const readSee = (s: SaveV1): SeeRecord =>
  recordOf(s.learn.sessions[SEE_KEY]) ?? { day: '', turn: 'mix', had: [], long: [] };

const put = (s: SaveV1, change: Partial<SeeRecord>): SaveV1 => ({
  ...s,
  learn: { ...s.learn, sessions: { ...s.learn.sessions, [SEE_KEY]: { ...readSee(s), ...change } } },
});

/** Today offered this one: it stays today's, and the other has the next day. */
export const setTurn =
  (turn: Turn, now = new Date()): Recipe =>
  (s) => {
    const day = localDay(now);
    return readSee(s).day === day ? s : put(s, { day, turn });
  };
/** A board has come up: it's the last one to come round again. */
export const hadBoard =
  (kind: 'had' | 'long', n: number): Recipe =>
  (s) => {
    const list = readSee(s)[kind];
    return list.at(-1) === n ? s : put(s, { [kind]: [...list.filter((x) => x !== n), n] });
  };

/** The record from a backup code, checked field by field, for a session list to take in. */
export function importedSee(raw: unknown): Record<string, unknown> {
  const r = isPlain(raw) ? recordOf(raw[SEE_KEY]) : null;
  return r ? { [SEE_KEY]: r } : {};
}
/** Two saves of one player: the later day's turn, and every board either has had, the recent side's last. */
export function mergedSee(recent: SaveV1, other: SaveV1): Record<string, unknown> {
  const [a, b] = [recent, other].map((s) => recordOf(s.learn.sessions[SEE_KEY]));
  if (!a || !b) return a || b ? { [SEE_KEY]: a ?? b } : {};
  const both = (k: 'had' | 'long') => [...b[k].filter((n) => !a[k].includes(n)), ...a[k]];
  const { day, turn } = b.day > a.day ? b : a;
  return { [SEE_KEY]: { day, turn, had: both('had'), long: both('long') } };
}
