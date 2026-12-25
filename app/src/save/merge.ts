// Two saves of the same player, merged so nothing either side made disappears (switch review B2, B3):
//  - at the switch, a player who used both the /next/ preview and the old app after the preview imported it;
//  - after a rollback and back, the new app's save and what the old app saved meanwhile.
// Progress: per skill the furthest stage and every step reached (learned, practiced, warm-up, applied, passed,
// mastered), every answer once, the Use it boards solved by either; Spot practice at the best level reached, its
// stream where it got furthest; Keep sharp where it got furthest; every practice day and what was done that day;
// per difficulty the most puzzles solved and the best time. Settings, the place in the app and the open Play puzzles
// come from the side used last (`recent`); only the new app keeps the intro, Dim finished numbers and the save's
// history, so those always come from `app`. The other side's own copy stays parked on disk by the caller.
// A "Start over" on one side doesn't erase the other side's progress: keeping progress wins.
import { localDay } from './legacy';
import { mergedExtras } from './extraPuzzles';
import { parseSave, readPlayGame } from './model';
import { mergedSkill } from './skillPuzzle';
import type { Attempt, KeepProgress, LessonProgress, LessonStage, SaveV1, SpotProgress, StreakKind } from './types';

export type Recent = 'app' | 'live';

const STAGE_RANK: Record<LessonStage, number> = { learn: 0, drill: 1, apply: 2, spot: 3, done: 4 };
/** how far a skill got: mastered first, then its stage, then how much was answered */
const reach = (L: LessonProgress): number =>
  (L.mastered ? 1e6 : 0) + STAGE_RANK[L.stage] * 1e4 + Math.min(L.attempts.length, 9999);

const union = (a: readonly string[], b: readonly string[]): string[] => [...new Set([...a, ...b])];

/** The further side's answers as they are, plus any only the other side has; then in time order. */
function mergeAttempts(further: readonly Attempt[], other: readonly Attempt[]): Attempt[] {
  const key = (x: Attempt): string => String(x.time) + (x.ok ? '+' : '-');
  const have = new Set(further.map(key));
  const extra = other.filter((x) => !have.has(key(x)) && have.add(key(x)));
  if (!extra.length) return [...further];
  return [...further, ...extra].sort((x, y) => x.time - y.time);
}

function mergeSpot(a: SpotProgress | undefined, b: SpotProgress | undefined): SpotProgress | undefined {
  if (!a || !b) return a ?? b;
  // the stream (its place, its streak, the board on screen) where it got furthest; the best level from either
  const base = b.n > a.n ? b : a;
  const out: SpotProgress = { ...base, best: Math.max(a.best, b.best, base.level) as 1 | 2 | 3 };
  const got = Math.max(a.got ?? 0, b.got ?? 0);
  if (got) out.got = got;
  // each speed's best, the faster of the two
  for (const k of ['fast', 'fast2', 'fast3'] as const) {
    const secs = [a[k], b[k]].filter((x): x is number => typeof x === 'number' && x > 0);
    if (secs.length) out[k] = Math.min(...secs);
  }
  return out;
}

/** One skill, from both sides: the further one is the base (its place in a walkthrough or a stream). */
function mergeLesson(r: LessonProgress | undefined, o: LessonProgress | undefined): LessonProgress | undefined {
  if (!r || !o) return r ?? o;
  const [f, other] = reach(o) > reach(r) ? [o, r] : [r, o];
  const out: LessonProgress = {
    ...f,
    stage: STAGE_RANK[other.stage] > STAGE_RANK[f.stage] ? other.stage : f.stage,
    step: Math.max(f.step, other.step),
    attempts: mergeAttempts(f.attempts, other.attempts),
    mastered: f.mastered || other.mastered,
    applied: f.applied || other.applied,
    passed: f.passed || other.passed,
    seen: f.seen || other.seen,
    // recent boards (so practice doesn't repeat them): the further side's last
    recent: union(other.recent, f.recent),
  };
  for (const k of ['learned', 'drilled', 'warm'] as const) if (f[k] || other[k]) out[k] = true;
  if (out.mastered && (f.cheer || other.cheer)) out.cheer = true;
  const applyDone = union(other.applyDone ?? [], f.applyDone ?? []);
  if (applyDone.length) out.applyDone = applyDone;
  const applyIdx = Math.max(f.applyIdx ?? -1, other.applyIdx ?? -1);
  if (applyIdx >= 0) out.applyIdx = applyIdx;
  const spot = mergeSpot(f.spot, other.spot);
  if (spot) out.spot = spot;
  else delete out.spot;
  return out;
}

const furtherKeep = (a: KeepProgress, b: KeepProgress): KeepProgress => (b.n > a.n ? b : a);

/**
 * The merged save. `app` is the new app's save (the preview's, or this app's own), `live` the old app's as fromLegacy
 * reads it; `recent` the side used last. Returns a save as parseSave leaves it (the old app's limits applied), with
 * `app`'s meta and its rev + 1.
 */
export function mergeSaves(app: SaveV1, live: SaveV1, recent: Recent, now: number): SaveV1 {
  const [R, O] = recent === 'app' ? [app, live] : [live, app];
  const lessons: Record<string, LessonProgress> = {};
  for (const id of union(Object.keys(R.learn.lessons), Object.keys(O.learn.lessons))) {
    const L = mergeLesson(R.learn.lessons[id], O.learn.lessons[id]);
    if (L) lessons[id] = L;
  }
  const did: Record<string, StreakKind[]> = {};
  for (const s of [O, R])
    for (const [day, kinds] of Object.entries(s.today.streak.did))
      did[day] = union(did[day] ?? [], kinds) as StreakKind[];
  const merged: SaveV1 = {
    schema: 1,
    rev: app.rev + 1,
    updatedAt: now,
    settings: { ...R.settings, dimFinished: !!app.settings.dimFinished },
    learn: {
      lessons,
      last: R.learn.last ?? O.learn.last,
      folded: R.learn.folded,
      keep: furtherKeep(R.learn.keep, O.learn.keep),
      how: {
        spot: Math.max(R.learn.how.spot, O.learn.how.spot),
        keep: Math.max(R.learn.how.keep, O.learn.how.keep),
        drill: Math.max(R.learn.how.drill, O.learn.how.drill),
      },
      // unfinished Practice rounds, warm-ups and Use it puzzles: both sides' (the recent one's on the same key); and the
      // puzzle for a skill, whose counts take the higher; and every puzzle typed in, sent or a day's
      sessions: { ...O.learn.sessions, ...R.learn.sessions, ...mergedSkill(R, O), ...mergedExtras(R, O) },
    },
    today: {
      days: union(R.today.days, O.today.days).sort(),
      streak: { days: union(R.today.streak.days, O.today.streak.days).sort(), did },
    },
    // the open puzzles from the side used last; never start a puzzle number either side already started
    play: {
      ...R.play,
      n: R.play.n.map((n, l) => Math.max(n, O.play.n[l] ?? 0)),
      tip: R.play.tip || O.play.tip,
    },
    stats: {
      solved: app.stats.solved.map((n, l) => Math.max(n, live.stats.solved[l] ?? 0)),
      best: app.stats.best.map((b, l) => {
        const c = [b, live.stats.best[l] ?? null].filter((x): x is number => x !== null);
        return c.length ? Math.min(...c) : null;
      }),
    },
    app: {
      welcomed: app.app.welcomed || live.app.welcomed,
      where: R.app.where,
      ...(app.app.intro ? { intro: app.app.intro } : {}),
      ...(app.app.shapesTip ? { shapesTip: true as const } : {}),
      ...(app.app.soundMet ? { soundMet: true as const } : {}),
    },
    meta: app.meta,
  };
  // the old app's limits (answers kept, days kept, ...) and shapes, exactly as any stored save is read
  const p = parseSave(JSON.stringify(merged), now);
  if (p.kind !== 'ok') throw new Error('gsnext: a merged save did not read back');
  return p.save;
}

/** The newest answer, or the start of the newest practice day, in a save (ms; 0 when there's none). */
function lastSign(s: SaveV1): { answer: number; day: string } {
  let answer = 0;
  for (const L of Object.values(s.learn.lessons)) for (const a of L.attempts) if (a.time > answer) answer = a.time;
  const days = [...s.today.days, ...s.today.streak.days].sort();
  return { answer, day: days[days.length - 1] ?? '' };
}

/**
 * Which side was used last, when both changed and nothing else says (the switch, for a player who used both). The old
 * app keeps no time of its last save, only its answers' times and its practice days. So the app's side counts as
 * the newer one only when it changed since it was made and saved after the old app's newest answer and on a later
 * day than its newest practice day. Otherwise the old app's side (it was the app players used).
 */
export function liveIsMoreRecent(app: SaveV1, live: SaveV1): boolean {
  if (app.rev === 0) return true;
  const sign = lastSign(live);
  return sign.answer >= app.updatedAt || (sign.day !== '' && sign.day >= localDay(new Date(app.updatedAt)));
}

const MINUTE = 60_000;
/**
 * gsnext.save is lost: does the old app's copy, which this app wrote, hold something newer than the spare? Only on
 * proof: an answer or a practice day after the spare was saved, a puzzle started since, or the same one played for a
 * minute longer (every move saves, so a spare that's only one save behind is closer than that, and is used as it is).
 */
export function liveIsAhead(spare: SaveV1, live: SaveV1): boolean {
  const sign = lastSign(live);
  return (
    sign.answer > spare.updatedAt ||
    sign.day > localDay(new Date(spare.updatedAt)) ||
    live.play.n.some((n, l) => {
      const was = spare.play.n[l] ?? 0;
      if (n !== was || live.play.cur[l] !== spare.play.cur[l]) return n > was;
      return (readPlayGame(live, l)?.elapsed ?? 0) > (readPlayGame(spare, l)?.elapsed ?? 0) + MINUTE;
    })
  );
}
