// "Spot a mix of skills" gives every skill a turn before one comes again: the ones that have had theirs. One record among
// the lesson sessions, 'mix', for the reason skillPuzzle.ts gives: every version of the app keeps a session it doesn't
// know. A backup code doesn't carry it: a new round starts.
// Its round of six has a record of its own, 'mixround', so a version that writes only the turns leaves the round alone.
import { LESSON_IDS } from './ids';
import { isDayKey, localDay } from './legacy';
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

export const ROUND_KEY = 'mixround';
/** The round of six as it's kept (engine/mix-round.ts says what each part is), its skills by their ids. */
export interface MixRoundSave {
  day: string;
  plan: string[];
  at: number;
  got: boolean[];
  late?: true;
  left?: true;
}
/** More questions than any version has asked in a round; it only stops a broken save. */
const MOST_ASKED = 20;
export function readMixRound(s: SaveV1): MixRoundSave | undefined {
  const r = s.learn.sessions[ROUND_KEY];
  if (!isPlain(r) || !isDayKey(r.day) || !Array.isArray(r.plan) || !Array.isArray(r.got)) return undefined;
  const plan: unknown[] = r.plan,
    got: unknown[] = r.got,
    at = r.at;
  if (!plan.length || plan.length > MOST_ASKED || !Number.isInteger(at)) return undefined;
  const n = at as number;
  if (n < 0 || n > plan.length || got.length < n || got.length > Math.min(n + 1, plan.length)) return undefined;
  const isId = (x: unknown): x is string => (LESSON_IDS as readonly unknown[]).includes(x);
  if (!plan.every(isId) || !got.every((x) => typeof x === 'boolean')) return undefined;
  return {
    day: r.day,
    plan,
    at: n,
    got,
    ...(r.late === true ? { late: true } : {}),
    ...(r.left === true ? { left: true } : {}),
  };
}
/** The round moved on, today: played past midnight, it's the new day's. */
export const setMixRound =
  (round: MixRoundSave, now = new Date()): Recipe =>
  (s) => ({
    ...s,
    learn: { ...s.learn, sessions: { ...s.learn.sessions, [ROUND_KEY]: { ...round, day: localDay(now) } } },
  });
/** The round's ending was closed: next time there's a new round. */
export const leaveMixRound: Recipe = (s) => {
  const r = readMixRound(s);
  if (!r || r.at < r.plan.length || r.left) return s;
  return { ...s, learn: { ...s.learn, sessions: { ...s.learn.sessions, [ROUND_KEY]: { ...r, left: true } } } };
};
