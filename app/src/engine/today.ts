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
export function reviewInterval(attempts: readonly ReviewAttempt[], mastered: boolean) {
  const r = accuracy(attempts, 10) ?? 0;
  return mastered && r >= 80 ? 7 : r >= 70 ? 3 : 1;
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
export const dueWords = (ts: readonly Technique[]) =>
  'Due: ' + (ts.length > 2 ? `${ts.length} skills` : ts.map((t) => T[t]?.name).join(', '));
export const PLAY_ARTICLE = ['An easy', 'A medium', 'A hard', 'An expert'] as const;

export function todayRows(hero: TodayHero, state: TodayState): TodayRow[] {
  const rows: Omit<TodayRow, 'done'>[] = [];
  if (hero.k !== 'keep') {
    if (state.skills.length >= 2)
      rows.push({
        k: 'keep',
        a: 'keep',
        name: 'Keep sharp',
        sub: state.due.length ? dueWords(state.due) : 'Mixed boards from finished skills',
        icon: 'keep',
        c: 2,
      });
    else
      rows.push({
        k: 'keep',
        a: 'learn',
        name: 'Keep sharp',
        sub: 'Opens after two finished skills',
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
      sub: `${T[sp]?.name ?? ''} · level ${state.spotLevels[sp] || 1}`,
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
      sub: open ? 'Pick up where you left off' : mode === 'coach' ? 'The coach is in' : 'A full board, on your own',
      icon: S.NOTES,
      c: 4,
    });
  }
  return rows.map((r) => ({ ...r, done: !r.soon && state.finished.has(r.k) }));
}
