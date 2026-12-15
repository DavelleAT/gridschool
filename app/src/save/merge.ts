// Two saves of the same player, merged so nothing either side made disappears (switch review B2, B3):
//  - at the switch, a player who used both the /next/ preview and the old app after the preview imported it;
//  - after a rollback and back, the new app's save and what the old app saved meanwhile.
// Progress: per skill the furthest stage and every step reached (learned, practiced, warm-up, applied, passed,
// mastered), every answer once, the Use it boards solved by either; Spot practice at the best level reached, its
// stream where it got furthest; Keep sharp where it got furthest; every practice day and what was done that day;
// per difficulty the most puzzles solved and the best time. Settings, the place in the app and the open Play puzzles
// come from the side used last (`recent`); only the new app keeps Numbers left, the intro and the save's history, so
// those always come from `app`. The other side's own copy stays parked on disk by the caller.
// A "Start over" on one side doesn't erase the other side's progress: keeping progress wins.
import { localDay } from './legacy';
import { parseSave } from './model';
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
  const fast = [a.fast, b.fast].filter((x): x is number => typeof x === 'number' && x > 0);
  if (fast.length) out.fast = Math.min(...fast);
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
    settings: { ...R.settings, numbersLeft: app.settings.numbersLeft },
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
      // unfinished Practice rounds, warm-ups and Use it puzzles: both sides' (the recent one's on the same key)
      sessions: { ...O.learn.sessions, ...R.learn.sessions },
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

// ---------------------------------------------------------------- three ways: changes made on an older save

/** The same JSON value (a save's parts are plain JSON; an undefined field counts as absent). */
export function sameValue(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return false;
  if (Array.isArray(a) || Array.isArray(b)) {
    if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false;
    return a.every((x, i) => sameValue(x, b[i]));
  }
  const A = a as Record<string, unknown>,
    B = b as Record<string, unknown>;
  const ka = Object.keys(A).filter((k) => A[k] !== undefined),
    kb = Object.keys(B).filter((k) => B[k] !== undefined);
  return ka.length === kb.length && ka.every((k) => sameValue(A[k], B[k]));
}

export interface Rebased {
  save: SaveV1;
  /** both sides changed the same board, puzzle or place differently: the stored one was kept, `mine` lost it */
  conflict: boolean;
}

/**
 * Changes made on `base` (`mine`: a tab's changes it couldn't write) put on top of `theirs` (what is stored now), each
 * part compared with `base` (review 4 A11, Codex R1 #3): what only one side changed comes from that side, so a newer
 * write elsewhere never throws away a change it didn't touch (a board, the coach flag, a setting, an open puzzle).
 * Progress both sides changed is merged as merge.ts merges (every step reached, every answer); a board, an open puzzle
 * or a setting both changed comes from `theirs`, the newer write (`conflict`: the caller keeps `mine` aside). Puzzles
 * solved add up. Returns a save as parseSave leaves it, with `theirs`' meta and rev.
 */
export function rebaseSave(base: SaveV1, mine: SaveV1, theirs: SaveV1, now: number): Rebased {
  let conflict = false;
  /** one value three ways: mine where only mine changed it, else theirs */
  const pick = <T>(b: T, m: T, t: T, counts = true): T => {
    if (sameValue(m, b) || sameValue(m, t)) return t;
    if (sameValue(t, b)) return m;
    if (counts) conflict = true;
    return t;
  };
  const pickMap = (b: Record<string, unknown>, m: Record<string, unknown>, t: Record<string, unknown>) => {
    const out: Record<string, unknown> = { ...t };
    for (const k of union(Object.keys(b), Object.keys(m))) {
      const v = pick(b[k], m[k], t[k]);
      if (v === undefined) Reflect.deleteProperty(out, k);
      else out[k] = v;
    }
    return out;
  };
  const lessons: Record<string, LessonProgress> = { ...theirs.learn.lessons };
  for (const id of union(Object.keys(base.learn.lessons), Object.keys(mine.learn.lessons))) {
    const b = base.learn.lessons[id],
      m = mine.learn.lessons[id],
      t = theirs.learn.lessons[id];
    const L = sameValue(m, b) ? t : sameValue(t, b) ? m : mergeLesson(t, m);
    if (L) lessons[id] = L;
  }
  const settings = { ...theirs.settings };
  for (const k of Object.keys(settings) as (keyof typeof settings)[])
    (settings as Record<string, unknown>)[k] = pick(base.settings[k], mine.settings[k], theirs.settings[k], false);
  const did: Record<string, StreakKind[]> = {};
  for (const s of [mine, theirs])
    for (const [day, kinds] of Object.entries(s.today.streak.did))
      did[day] = union(did[day] ?? [], kinds) as StreakKind[];
  const keepBoth = !sameValue(mine.learn.keep, base.learn.keep) && !sameValue(theirs.learn.keep, base.learn.keep);
  const merged: SaveV1 = {
    schema: 1,
    rev: theirs.rev,
    updatedAt: now,
    settings,
    learn: {
      lessons,
      last: pick(base.learn.last, mine.learn.last, theirs.learn.last, false),
      folded: pick(base.learn.folded, mine.learn.folded, theirs.learn.folded, false),
      keep: keepBoth
        ? furtherKeep(theirs.learn.keep, mine.learn.keep)
        : pick(base.learn.keep, mine.learn.keep, theirs.learn.keep),
      how: {
        spot: Math.max(mine.learn.how.spot, theirs.learn.how.spot),
        keep: Math.max(mine.learn.how.keep, theirs.learn.how.keep),
        drill: Math.max(mine.learn.how.drill, theirs.learn.how.drill),
      },
      sessions: pickMap(base.learn.sessions, mine.learn.sessions, theirs.learn.sessions),
    },
    today: {
      days: union(theirs.today.days, mine.today.days).sort(),
      streak: { days: union(theirs.today.streak.days, mine.today.streak.days).sort(), did },
    },
    play: {
      level: pick(base.play.level, mine.play.level, theirs.play.level, false),
      mode: pick(base.play.mode, mine.play.mode, theirs.play.mode, false),
      // never start a puzzle number either side already started
      n: theirs.play.n.map((n, l) => Math.max(n, mine.play.n[l] ?? 0)),
      cur: theirs.play.cur.map((c, l) => pick(base.play.cur[l] ?? -1, mine.play.cur[l] ?? -1, c)),
      tip: theirs.play.tip || mine.play.tip,
      games: pickMap(base.play.games, mine.play.games, theirs.play.games),
    },
    stats: {
      // puzzles solved on both sides add up; the best time from either
      solved: theirs.stats.solved.map(
        (n, l) => n + Math.max(0, (mine.stats.solved[l] ?? 0) - (base.stats.solved[l] ?? 0)),
      ),
      best: theirs.stats.best.map((b, l) => {
        const c = [b, mine.stats.best[l] ?? null].filter((x): x is number => x !== null);
        return c.length ? Math.min(...c) : null;
      }),
    },
    app: {
      welcomed: theirs.app.welcomed || mine.app.welcomed,
      where: pick(base.app.where, mine.app.where, theirs.app.where, false),
      ...((theirs.app.intro ?? mine.app.intro)
        ? {
            intro:
              theirs.app.intro === 'done' || mine.app.intro === 'done' ? 'done' : (theirs.app.intro ?? mine.app.intro),
          }
        : {}),
    },
    meta: theirs.meta,
  };
  const p = parseSave(JSON.stringify(merged), now);
  if (p.kind !== 'ok') throw new Error('gsnext: a rebased save did not read back');
  return { save: p.save, conflict };
}
