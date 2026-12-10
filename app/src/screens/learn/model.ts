// What the Learn path and the lessons read from the save, and the changes they make to it, in the live app's terms
// (js/screens.js resumeInfo/pathLevel/pathNow/stageFor, js/app.js openLesson/enterStage). Pure: (save) => value, or
// recipes for the save store. The engine owns the teaching; this file only connects it to the save.
import {
  GROUPS,
  IDS,
  MAIN,
  ORDER,
  SIDE_BRANCH,
  isSide,
  S,
  T,
  drillKey,
  hasApply,
  warmDone,
  hasSpot,
  skillOpen,
  spotDone,
  tIndex,
  type Stage,
  type Technique,
} from '../../engine';
import { freshLessonFor } from './fresh';
import { hrefFor } from '../../shell/router';
import type { LessonProgress, Recipe, SaveV1 } from '../../save';
import type { SpotProgress as EngineSpot } from '../../engine';

export type StageRoute = 'watch' | 'practice' | 'useit' | 'spot' | 'mastered';
export const ROUTE_OF: Record<Stage, StageRoute> = {
  learn: 'watch',
  drill: 'practice',
  apply: 'useit',
  spot: 'spot',
  done: 'mastered',
};
export const STAGE_OF: Record<StageRoute, Stage> = {
  watch: 'learn',
  practice: 'drill',
  useit: 'apply',
  spot: 'spot',
  mastered: 'done',
};
export const lessonHref = (t: Technique, stage?: Stage) =>
  stage ? hrefFor('learn', idOf(t), ROUTE_OF[stage]) : hrefFor('learn', idOf(t));
export const isStageRoute = (s: string | undefined): s is StageRoute => !!s && s in STAGE_OF;

export const techOf = (id: string): Technique | -1 => {
  const t = tIndex(id);
  return t >= 0 ? (t as Technique) : -1;
};
export const idOf = (t: Technique): string => IDS[t] ?? 'scan';
export const nameOf = (t: Technique): string => T[t]?.name ?? '';

export function lessonOf(s: SaveV1, t: Technique): LessonProgress {
  return s.learn.lessons[idOf(t)] ?? freshLessonFor();
}
const mastered = (s: SaveV1, t: Technique) => !!s.learn.lessons[idOf(t)]?.mastered;

/** The skill Up next points at (the live app's resumeInfo). */
export function upNext(s: SaveV1): Technique {
  const last = s.learn.last;
  const up = last ? techOf(last.up ?? last.id) : -1;
  if (up !== -1 && s.learn.lessons[idOf(up)] && !mastered(s, up)) return up;
  const first = MAIN.find((k) => !mastered(s, k));
  if (first !== undefined) return first;
  const t = last ? techOf(last.id) : -1;
  return t !== -1 ? t : S.SCAN;
}
export const levelOf = (t: Technique) => (isSide(t) ? SIDE_BRANCH.level : GROUPS.findIndex((g) => g[2].includes(t)));
export const levelDone = (s: SaveV1, g: number) => (GROUPS[g]?.[2] ?? []).every((k) => mastered(s, k));
/** Skills learned toward "all": the main path only, the optional side branch doesn't count (audit E4 follow-up). */
export const masteredCount = (s: SaveV1) => MAIN.filter((k) => mastered(s, k)).length;
/** Every main-path skill learned (the side branch is optional, audit E4). */
export const allMastered = (s: SaveV1) => MAIN.every((k) => mastered(s, k));

/** The level the path shows: Up next's, unless it's finished (then the first that isn't); -1 once all are. */
export function pathLevel(s: SaveV1): number {
  if (allMastered(s)) return -1;
  const g = levelOf(upNext(s));
  return g >= 0 && !levelDone(s, g) ? g : GROUPS.findIndex((_, k) => !levelDone(s, k));
}
/** The skill the path points at on level g: Up next when it's there, else the level's first one not learned. */
export function pathNow(s: SaveV1, g: number): Technique | undefined {
  const t = upNext(s),
    ks = GROUPS[g]?.[2] ?? [];
  return ks.includes(t) && !mastered(s, t) ? t : ks.find((k) => !mastered(s, k));
}
export function lessonStarted(L: LessonProgress): boolean {
  return !!(L.seen || L.step > 0 || L.attempts.length || L.stage !== 'learn');
}

/** Every skill's progress, as the engine reads it. */
export const lessonsOf = (s: SaveV1) =>
  Object.fromEntries(ORDER.map((k) => [k, lessonOf(s, k)])) as Partial<Record<Technique, LessonProgress>>;

/** Open on the path: the one before it is done or mastered (owner rule, 12/9; engine skillOpen). */
export const isOpen = (s: SaveV1, t: Technique): boolean => skillOpen(t, lessonsOf(s));

export type NodeState = 'done' | 'now' | 'started' | 'open' | 'lock';
/**
 * A path tile: mastered (green), the current one, one started (in progress, which includes a skill done but not
 * mastered), one open but not started yet (the one before it is done), or not open yet.
 */
export function nodeState(s: SaveV1, t: Technique, now: Technique | undefined): NodeState {
  if (t === now) return 'now';
  const L = lessonOf(s, t);
  if (L.mastered) return 'done';
  if (lessonStarted(L)) return 'started';
  return isOpen(s, t) ? 'open' : 'lock';
}

/** The lesson's steps, as the chips under its title show them. */
export function lessonSteps(t: Technique): Stage[] {
  return ['learn', 'drill', ...(hasApply(t) ? (['apply'] as const) : [])];
}

// the save's Spot record is the live app's; the engine reads only its fields (got here)
export const spotOf = (s: SaveV1, t: Technique) => lessonOf(s, t).spot as EngineSpot | undefined;
export const spotEnded = (s: SaveV1, t: Technique) => spotDone(t, spotOf(s, t));

/**
 * The step a skill opens on (stageFor): a saved Use it or Spot step the skill doesn't have (or Spot that has ended)
 * opens Practice; Mastered only for a mastered skill.
 */
export function stageFor(s: SaveV1, t: Technique): Stage {
  const L = lessonOf(s, t);
  let st: Stage = L.stage;
  if (st === 'done' && !L.mastered) st = 'drill';
  if (st === 'apply' && !hasApply(t)) st = 'drill';
  if (st === 'spot' && (!hasSpot(t) || spotDone(t, spotOf(s, t)))) st = 'drill';
  return st;
}
/** Where a lesson opens with no step named: a mastered skill on its Mastered screen, the others where they were. */
export const openingStage = (s: SaveV1, t: Technique): Stage => (lessonOf(s, t).mastered ? 'done' : stageFor(s, t));

/** The next skill after t (t itself at the end): the engine's nextLesson, which skips the side branch. */
export { nextLesson } from '../../engine';

// ---------------------------------------------------------------- recipes

const withLesson =
  (t: Technique, f: (L: LessonProgress) => LessonProgress): Recipe =>
  (s) => {
    const id = idOf(t);
    const L = s.learn.lessons[id] ?? freshLessonFor();
    const next = f(L);
    return next === L ? s : { ...s, learn: { ...s.learn, lessons: { ...s.learn.lessons, [id]: next } } };
  };
export const changeLesson = withLesson;

/**
 * Opening a lesson (openLesson): it becomes the last one opened (and Up next, unless it's mastered), it's seen,
 * and its stage is set (enterStage). The step's own start (warm-up step, Use it puzzle) is the screen's.
 */
export const openLesson =
  (t: Technique, stage: Stage): Recipe =>
  (s) => {
    const L = lessonOf(s, t);
    const id = idOf(t);
    // Spot practice is optional review: it doesn't take Up next from the skill you're learning (audit A3)
    const up = L.mastered || stage === 'spot' ? s.learn.last?.up : id;
    const last = up == null ? { id } : { id, up };
    const sameLast = s.learn.last?.id === last.id && s.learn.last.up === last.up;
    const s1: SaveV1 = sameLast ? s : { ...s, learn: { ...s.learn, last } };
    const s2 = s1.app.where === 'lesson' ? s1 : { ...s1, app: { ...s1.app, where: 'lesson' as const } };
    return enterStage(t, stage)(withLesson(t, (x) => (x.seen ? x : { ...x, seen: true }))(s2));
  };

/** enterStage: Mastered only for a mastered lesson; leaving Mastered clears the cheer; Practice starts the warm-up. */
export const enterStage =
  (t: Technique, stage: Stage): Recipe =>
  (s) => {
    const L0 = lessonOf(s, t);
    let st = stage;
    if (st === 'done' && !L0.mastered) st = 'drill';
    if (st === 'spot' && !hasSpot(t)) st = 'learn';
    if (st === 'apply' && !hasApply(t)) st = 'drill';
    const savedRound = !!s.learn.sessions[drillKey(t)];
    // Review steps don't move where the skill picks up: Spot practice never does, and watching a learned skill
    // again keeps the step after Watch (audit A3, A4)
    const review = st === 'spot' || (st === 'learn' && !!L0.learned && L0.stage !== 'learn');
    return withLesson(t, (L) => {
      let next: LessonProgress = review || L.stage === st ? L : { ...L, stage: st };
      // Practice opens with the warm-up (steps 1 and on) until it's been done once
      if (st === 'drill' && !warmDone(L, savedRound) && next.step < 1) next = { ...next, step: 1 };
      if (st === 'done' && next.cheer) {
        next = { ...next };
        delete next.cheer;
      }
      return next;
    })(s);
  };

/** A session saved under learn.sessions (a round, a warm-up, a Use it board), or dropped with undefined. */
export const setSession =
  (key: string, value: unknown): Recipe =>
  (s) => {
    if (value === undefined && !(key in s.learn.sessions)) return s;
    const sessions =
      value === undefined
        ? Object.fromEntries(Object.entries(s.learn.sessions).filter(([k]) => k !== key))
        : { ...s.learn.sessions, [key]: value };
    return { ...s, learn: { ...s.learn, sessions } };
  };

const ATTEMPT_LIMIT = 60;
/** A Practice question's first answer (logAttempt): it feeds accuracy. */
export const logAttempt = (t: Technique, ok: boolean, time = Date.now()): Recipe =>
  withLesson(t, (L) => ({ ...L, attempts: [...L.attempts, { ok, time }].slice(-ATTEMPT_LIMIT) }));

/** How many boards showed the "Tap its squares, then Check." line, per place. */
export const setHow =
  (kind: 'drill' | 'spot' | 'keep', n: number): Recipe =>
  (s) =>
    s.learn.how[kind] === n ? s : { ...s, learn: { ...s.learn, how: { ...s.learn.how, [kind]: n } } };

/** The Practice round that first passed a skill (fix T17), kept as session 'pass:<id>': Mastered shows it. */
export interface PassRecord {
  best: number;
  of: number;
}
export const passRecord = (sessions: Record<string, unknown>, id: string): PassRecord | undefined => {
  const r = sessions['pass:' + id] as Partial<PassRecord> | undefined;
  return r && Number.isInteger(r.best) && Number.isInteger(r.of) ? (r as PassRecord) : undefined;
};

/** A checkpoint's best score (audit E8), kept as session 'checkpoint:<id>'. */
export interface CheckpointRecord {
  best: number;
  of: number;
}
export const checkpointRecord = (sessions: Record<string, unknown>, id: string): CheckpointRecord | undefined =>
  sessions['checkpoint:' + id] as CheckpointRecord | undefined;

/**
 * A wrong reason's "why", said with no marker words (R3): after Answer the board shows the right answer, not the
 * squares a wrong reason points at, so "the outlined squares" becomes "some squares" and "(outlined)" goes.
 */
export function plainWhy(why: string): string {
  return why
    .replace(/ \((outlined|marked|shaded|highlighted|red|circled)\)/g, '')
    .replace(
      /\b([Tt])he (outlined|marked|shaded) squares\b/g,
      (_, t: string) => (t === 'T' ? 'Some' : 'some') + ' squares',
    )
    .replace(/\b([Tt])he (outlined|marked|shaded) square\b/g, (_, t: string) => (t === 'T' ? 'One' : 'one') + ' square')
    .replace(/\bthe (outlined|marked|shaded) /g, 'the ');
}
