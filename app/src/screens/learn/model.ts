// What the Learn path and the lessons read from the save, and the changes they make to it, in the live app's terms
// (js/screens.js resumeInfo/pathLevel/pathNow/stageFor, js/app.js openLesson/enterStage). Pure: (save) => value, or
// recipes for the save store. The engine owns the teaching; this file only connects it to the save.
import {
  CHECKPOINTS,
  checkpointKey,
  checkpointOpen,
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
  pathDone,
  skillOpen,
  spotDone,
  tIndex,
  type Question,
  type Stage,
  type Technique,
} from '../../engine';
import { freshLessonFor } from './fresh';
import { hrefFor } from '../../shell/router';
import type { LessonProgress, Recipe, SaveV1 } from '../../save';
import type { SpotProgress as EngineSpot } from '../../engine';

/** The number an answer puts in a square, whose note it plays; the other kinds of answer have none. */
export const answeredNumber = (q: Question) => (q.kind === 'place' && q.digit > 0 ? q.digit : undefined);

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
/** A skill's name inside a sentence: "hidden singles", but "X-Wing". */
export const nameInText = (t: Technique): string => {
  const name = nameOf(t);
  return /-|^Simple|^Skys|^Sword|^Empty|Kite/.test(name) ? name : name.toLowerCase();
};
/** Finding a mastered skill on board after board, by one name everywhere: "Spot X-Wings", "Spot naked singles". */
export const spotName = (t: Technique): string => {
  const name = nameInText(t);
  return 'Spot ' + name + (/(Wing|Skyscraper|Kite|Rectangle)$/.test(name) ? 's' : '');
};

export function lessonOf(s: SaveV1, t: Technique): LessonProgress {
  return s.learn.lessons[idOf(t)] ?? freshLessonFor();
}
const mastered = (s: SaveV1, t: Technique) => !!s.learn.lessons[idOf(t)]?.mastered;

/** A level check's pass mark (C3, owner 15 Dec): all but one right first time. */
export const checkPassed = (r: { best: number; of: number }): boolean => r.best >= r.of - 1;

/**
 * The level the level checks have opened (C3, "Start where?"): a check taken opens its own level, and a check passed
 * opens the level after it. From Learn a check opens with its level, so taking it opens nothing new and only a pass
 * moves on; from Start where? it lets a player who knows sudoku skip ahead (or start one level down if they miss).
 * 0: none.
 */
export function checkedLevel(s: SaveV1): number {
  let out = 0;
  for (const c of CHECKPOINTS) {
    const r = checkpointRecord(s.learn.sessions, c.id);
    if (!r) continue;
    out = Math.max(out, Math.min(GROUPS.length - 1, checkPassed(r) ? c.level + 1 : c.level));
  }
  return out;
}

/**
 * Opened by a level check (C3): every skill on a level before the opened one stays open to visit (skipped, not
 * mastered: Today and Keep sharp still go by mastered), and the opened level's first skill.
 */
export function openedByCheck(s: SaveV1, t: Technique): boolean {
  const lv = checkedLevel(s);
  if (!lv) return false;
  const g = levelOf(t);
  return g < lv || (g === lv && GROUPS[lv]?.[2][0] === t);
}

/**
 * The first main skill to master: from the level a check opened when there is one, else from the start. The levels
 * before it come after the rest (C3), lessons started there too: a player who opened Scanning and then passed the
 * Basics check goes on with Intermediate (Codex R4 #1). Opening one of them again makes it Up next as usual.
 */
export function firstToMaster(s: SaveV1): Technique | undefined {
  const lv = checkedLevel(s);
  return MAIN.find((k) => !mastered(s, k) && levelOf(k) >= lv) ?? MAIN.find((k) => !mastered(s, k));
}

/**
 * A level's check can be taken from Learn as soon as its level is open (C3: the Basics check from day one), so it is a
 * way to skip ahead from Learn too; also once its level is done, or once it's been taken.
 */
export const checkOpen = (s: SaveV1, c: (typeof CHECKPOINTS)[number]): boolean => {
  const first = GROUPS[c.level]?.[2][0];
  return (
    checkpointOpen(c, lessonsOf(s)) ||
    !!checkpointRecord(s.learn.sessions, c.id) ||
    (first !== undefined && isOpen(s, first))
  );
};

/**
 * The check Start where? offers for a level (C3): the one from the level before. Its levels are those with a check of
 * their own (Basics to Expert), so Expert's check, which leads to Final step, is never one of them.
 */
export const startCheck = (level: number): (typeof CHECKPOINTS)[number] | undefined =>
  level > 0 && CHECKPOINTS.some((c) => c.level === level) ? CHECKPOINTS.find((c) => c.level === level - 1) : undefined;
/**
 * A check that can be taken to skip ahead (#/learn/checkpoint/<id>/start): only one Start where? offers. Any other
 * /start address is an ordinary check (Codex R4 #2: /expert/start opened Expert's check to a new player and started
 * them on Final step).
 */
export const isStartCheck = (c: (typeof CHECKPOINTS)[number]): boolean =>
  CHECKPOINTS.some((x) => startCheck(x.level) === c);

/**
 * The level a check leads to is open already (R4-C7): its first skill is open on the path. Then the check can't open
 * anything, and nothing may say it will.
 */
export const checkLeadsOpen = (s: SaveV1, c: (typeof CHECKPOINTS)[number]): boolean => {
  const t = GROUPS[c.level + 1]?.[2][0];
  return t !== undefined && isOpen(s, t);
};

/** What a check taken to skip ahead opened (C3): the first skill of the level it opens, pass or miss. */
export function checkStart(c: (typeof CHECKPOINTS)[number], got: number, of: number): Technique | undefined {
  const lv = Math.min(GROUPS.length - 1, checkPassed({ best: got, of }) ? c.level + 1 : c.level);
  return GROUPS[lv]?.[2][0];
}

/**
 * A check's result, as the round end saves it: its best score; and when the result opens a level that wasn't open, Up
 * next moves to that level's first skill, the one the round end names (C3, Codex R4 #1: a lesson opened before stayed
 * Up next, so "See your path" went back to the level just skipped). No lesson's own work changes.
 */
export const recordCheck =
  (c: (typeof CHECKPOINTS)[number], got: number, of: number): Recipe =>
  (s) => {
    const was = checkpointRecord(s.learn.sessions, c.id);
    if (was && was.best >= got) return s;
    const s1 = setSession(checkpointKey(c), { best: got, of })(s);
    const to = checkStart(c, got, of);
    const last = s1.learn.last;
    // with nothing opened yet, Up next already starts on the opened level (firstToMaster)
    if (!last || to === undefined || checkedLevel(s1) <= checkedLevel(s) || isOpen(s, to)) return s1;
    return { ...s1, learn: { ...s1.learn, last: { ...last, up: idOf(to) } } };
  };

/**
 * The skill Up next points at (the live app's resumeInfo), for Learn and Today alike: the last skill opened, while it's
 * open on the path and not mastered; else the first to master. A pointer to a skill that isn't open (a save from
 * before C12, or restored from one, that followed a link to X-Wing) doesn't count (R4-C5); one a check opened does.
 */
export function upNext(s: SaveV1): Technique {
  const last = s.learn.last;
  const up = last ? techOf(last.up ?? last.id) : -1;
  if (up !== -1 && s.learn.lessons[idOf(up)] && !mastered(s, up) && isOpen(s, up)) return up;
  const first = firstToMaster(s);
  if (first !== undefined) return first;
  const t = last ? techOf(last.id) : -1;
  return t !== -1 ? t : S.SCAN;
}
export const levelOf = (t: Technique) => (isSide(t) ? SIDE_BRANCH.level : GROUPS.findIndex((g) => g[2].includes(t)));
/** Each level's tile color: Basics green, Intermediate blue, Advanced pink, Expert coral, the final step pink. */
export const levelDone = (s: SaveV1, g: number) => (GROUPS[g]?.[2] ?? []).every((k) => mastered(s, k));
/** Skills mastered toward "all": the main path only, the optional side branch doesn't count (audit E4 follow-up). */
export const masteredCount = (s: SaveV1) => MAIN.filter((k) => mastered(s, k)).length;
/** Every main-path skill mastered (the side branch is optional, audit E4). */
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
export const isOpen = (s: SaveV1, t: Technique): boolean => skillOpen(t, lessonsOf(s)) || openedByCheck(s, t);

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

const PART_NAME = { learn: 'Watch', drill: 'Practice', apply: 'Use it' } as const;
export interface LessonPart {
  stage: keyof typeof PART_NAME;
  name: string;
  state: 'done' | 'now' | 'later';
}
/**
 * A skill's parts in order (Watch, Practice and, where there are puzzles, Use it), each with its own state: done by
 * itself (A13: Watch and Use it can be done with Practice still to pass), and the first one left is next. Someone who
 * went past Watch (Practice, on the skill's sheet) goes on from where they are, not back to Watch.
 */
export function lessonParts(s: SaveV1, t: Technique): LessonPart[] {
  const L = lessonOf(s, t);
  const parts = (['learn', 'drill', ...(hasApply(t) ? (['apply'] as const) : [])] as const).map((stage) => ({
    stage,
    name: PART_NAME[stage],
    done: pathDone(t, L, stage),
  }));
  const left = parts.filter((p) => !p.done);
  const now = (L.stage !== 'learn' ? left.find((p) => p.stage !== 'learn') : undefined) ?? left[0];
  return parts.map(({ stage, name, done }) => ({
    stage,
    name,
    state: done ? 'done' : stage === now?.stage ? 'now' : 'later',
  }));
}
/** The next thing to do in a skill's lesson, as its button says it, and where it goes. Today and Learn say the same. */
export function lessonNext(s: SaveV1, t: Technique): { label: string; href: string; stage: LessonPart['stage'] } {
  // everything done but not mastered yet: another round
  const stage = lessonParts(s, t).find((p) => p.state === 'now')?.stage ?? 'drill';
  const label = stage !== 'learn' ? PART_NAME[stage] : lessonStarted(lessonOf(s, t)) ? 'Keep watching' : 'Start lesson';
  return { label, href: lessonHref(t, stage), stage };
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
    // a skill not open on the path (an old link, a deep link to an advanced skill) can be looked at, but it isn't
    // where you are: Next up and the last skill opened stay as they were (C12)
    if (!isOpen(s, t) && !L.mastered) return enterStage(t, stage)(s);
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

/** A checkpoint's best score (audit E8), kept as session 'checkpoint:<id>'. */
export interface CheckpointRecord {
  best: number;
  of: number;
}
/**
 * Only a score that check could give counts (R4-C6): out of its own number of questions (always 4 or 5), from 0 to
 * that. Anything else (0 of 0, 9 of 5) opened levels; it's left out of what opens, what shows and the best so far, so
 * a real result replaces it.
 */
export const checkpointRecord = (sessions: Record<string, unknown>, id: string): CheckpointRecord | undefined => {
  const n = CHECKPOINTS.find((c) => c.id === id)?.plan.length;
  const r = sessions['checkpoint:' + id] as Partial<CheckpointRecord> | null | undefined;
  if (!n || !r || typeof r !== 'object' || r.of !== n) return undefined;
  const best = r.best;
  return typeof best === 'number' && Number.isInteger(best) && best >= 0 && best <= n ? { best, of: n } : undefined;
};
