// "Spot a mix of skills" gives every skill a turn before one comes again: the ones that have had theirs, and the last one
// answered, which a new round doesn't open with. One record among the lesson sessions, 'mix', for the reason
// skillPuzzle.ts gives: every version of the app keeps a session it doesn't know. A backup code doesn't carry it: a new
// round starts.
import { LESSON_IDS } from './ids';
import { isPlain } from './model';
import type { Recipe } from './store';
import type { SaveV1 } from './types';

export const MIX_KEY = 'mix';

export interface MixTurns {
  had: string[];
  last?: string;
}
export function readMix(s: SaveV1): MixTurns {
  const r = s.learn.sessions[MIX_KEY];
  if (!isPlain(r)) return { had: [] };
  const had: unknown[] = Array.isArray(r.had) ? r.had : [];
  const last = LESSON_IDS.find((id) => id === r.last);
  return { had: LESSON_IDS.filter((id) => had.includes(id)), ...(last ? { last } : {}) };
}
export const setMix =
  ({ had, last }: MixTurns): Recipe =>
  (s) => {
    const was = readMix(s);
    if (was.last === last && was.had.length === had.length && had.every((id) => was.had.includes(id))) return s;
    const mix = { had: [...had], ...(last ? { last } : {}) };
    return { ...s, learn: { ...s.learn, sessions: { ...s.learn.sessions, [MIX_KEY]: mix } } };
  };
