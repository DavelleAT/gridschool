import { S } from './curriculum';
import type { Technique } from './curriculum';
import { T } from './lessons';
import type { PlayMode } from './play';
import type { Stage } from './types';

export interface ReviewAttempt {
  ok: boolean;
  time: number;
}
export type TodayKind = 'keep' | 'spot' | 'play';
export type TodayHero = { k: 'keep' | 'play' } | { k: 'lesson'; t: Technique; stage: Stage };

export interface TodayState {
  skills: readonly Technique[];
  /** The mix has a round to go on with: that takes no two skills. */
  mixing?: boolean;
  due: readonly Technique[];
  lastSkill?: Technique;
  spotLevels: Partial<Record<Technique, number>>;
  play: { level: 0 | 1 | 2 | 3; open: boolean; mode: PlayMode };
  finished: ReadonlySet<TodayKind>;
}
interface TodayRow {
  k: TodayKind;
  a: 'keep' | 'learn' | 'play' | `spot:${Technique}`;
  name: string;
  sub: string;
  icon: 'keep' | Technique;
  c: number;
  soon?: boolean;
  done: boolean;
}

export function accuracy(attempts: readonly ReviewAttempt[], n = Infinity) {
  const a = attempts.slice(-n);
  return a.length ? Math.round((100 * a.filter((x) => x.ok).length) / a.length) : null;
}
/**
 * Review comes back after 1, 3, 7, 14, then 30 days (audit E7; the live app stopped at 7). The first three rungs are
 * the live app's rule, so a save keeps its place: under 70% right, 1 day; 70% or more, 3; mastered at 80% or more, 7.
 * From there each review visit (a day's answers, all right) that came at least a week after the one before climbs a
 * rung, to 14 and then 30 days. A wrong answer starts the climb again from 7. Read from the saved answers, so the save
 * needs nothing new.
 */
export const REVIEW_DAYS = [1, 3, 7, 14, 30] as const;
const DAY = 86400000;
export function reviewInterval(attempts: readonly ReviewAttempt[], mastered: boolean): number {
  const r = accuracy(attempts, 10) ?? 0;
  if (!(mastered && r >= 80)) return r >= 70 ? REVIEW_DAYS[1] : REVIEW_DAYS[0];
  const visits: { day: number; ok: boolean }[] = [];
  for (const a of attempts) {
    const day = Math.floor(a.time / DAY),
      v = visits.at(-1);
    if (v?.day === day) v.ok &&= a.ok;
    else visits.push({ day, ok: a.ok });
  }
  let climb = 0;
  for (let k = visits.length - 1; k > 0 && climb < REVIEW_DAYS.length - 3; k--) {
    const v = visits[k],
      before = visits[k - 1];
    if (!v || !before || !v.ok || v.day - before.day < 7) break;
    climb++;
  }
  return REVIEW_DAYS[2 + climb] ?? 30;
}
export function isDue(attempts: readonly ReviewAttempt[], mastered: boolean, now: number) {
  const last = attempts.at(-1);
  if (!last) return false;
  return (
    now - last.time >= reviewInterval(attempts, mastered) * 86400000 ||
    !last.ok ||
    attempts.slice(-4).filter((x) => !x.ok).length >= 2
  );
}
/** A due skill that hasn't been spotted right in the last day: a right answer settles it, whatever came before. */
export function isSlipping(attempts: readonly ReviewAttempt[], mastered: boolean, now: number) {
  const last = attempts.at(-1);
  return isDue(attempts, mastered, now) && !(last?.ok && now - last.time < DAY);
}
export const dueWords = (ts: readonly Technique[]) =>
  'Due: ' + (ts.length > 2 ? `${ts.length} skills` : ts.map((t) => T[t]?.name).join(', '));
export const PLAY_ARTICLE = ['An easy', 'A medium', 'A hard', 'An expert'] as const;

export function todayRows(hero: TodayHero, state: TodayState): TodayRow[] {
  const rows: Omit<TodayRow, 'done'>[] = [];
  if (hero.k !== 'keep') {
    if (state.skills.length >= 2 || state.mixing)
      rows.push({
        k: 'keep',
        a: 'keep',
        name: 'Keep sharp',
        sub: state.due.length ? dueWords(state.due) : 'Mixed boards from mastered skills',
        icon: 'keep',
        c: 2,
      });
    else
      rows.push({
        k: 'keep',
        a: 'learn',
        name: 'Keep sharp',
        sub: 'Opens after two mastered skills',
        icon: 'keep',
        c: 2,
        soon: true,
      });
  }
  const spots = state.skills.filter((t) => !(hero.k === 'lesson' && hero.stage === 'spot' && t === hero.t));
  const sp = state.lastSkill !== undefined && spots.includes(state.lastSkill) ? state.lastSkill : spots.at(-1);
  if (sp !== undefined)
    rows.push({
      k: 'spot',
      a: `spot:${sp}`,
      name: 'Spot practice',
      sub: `${T[sp]?.name ?? ''} · Speed ${state.spotLevels[sp] || 1}`,
      icon: sp,
      c: 1,
    });
  else if (!state.skills.length)
    rows.push({
      k: 'spot',
      a: 'learn',
      name: 'Spot practice',
      sub: 'Finish a skill first',
      icon: S.SCAN,
      c: 1,
      soon: true,
    });
  if (hero.k !== 'play') {
    const { level, open, mode } = state.play;
    rows.push({
      k: 'play',
      a: 'play',
      name: PLAY_ARTICLE[level] + ' puzzle',
      sub: open
        ? 'Pick up where you left off'
        : mode === 'coach'
          ? 'Hints when you’re stuck'
          : 'A full board, on your own',
      icon: S.NOTES,
      c: 4,
    });
  }
  return rows.map((r) => ({ ...r, done: !r.soon && state.finished.has(r.k) }));
}
