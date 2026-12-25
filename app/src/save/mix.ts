// "Spot a mix of skills" gives every skill a turn before one comes again: the ones that have had theirs. One record among
// the lesson sessions, 'mix', for the reason skillPuzzle.ts gives: every version of the app keeps a session it doesn't
// know. A backup code doesn't carry it: a new round starts.
import { LESSON_IDS } from './ids';
import { isPlain } from './model';
import type { Recipe } from './store';
import type { SaveV1 } from './types';

export const MIX_KEY = 'mix';

export function readMixHad(s: SaveV1): string[] {
  const r = s.learn.sessions[MIX_KEY];
  const had: unknown[] = isPlain(r) && Array.isArray(r.had) ? r.had : [];
  return (LESSON_IDS as readonly string[]).filter((id) => had.includes(id));
}
export const setMixHad =
  (ids: readonly string[]): Recipe =>
  (s) => {
    const was = readMixHad(s);
    if (was.length === ids.length && ids.every((id) => was.includes(id))) return s;
    return { ...s, learn: { ...s.learn, sessions: { ...s.learn.sessions, [MIX_KEY]: { had: [...ids] } } } };
  };
