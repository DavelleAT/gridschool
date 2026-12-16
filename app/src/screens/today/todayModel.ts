// What Today shows, worked out from the save with the engine's rules (the live app's js/screens.js: upNextHero,
// resumeInfo, stageFor, todayRows; js/progress.js: dueTechs; js/spot.js: keepSkills, spotDone). Pure functions.
import {
  GROUPS,
  MAIN,
  PLAY_LEVEL_NAMES,
  SIDE_BRANCH,
  isSide,
  IDS,
  ORDER,
  S,
  T,
  hasApply,
  hasSpot,
  isDue,
  keepOpen,
  keepSkills,
  pathDone,
  spotDone,
  todayRows,
  type SpotProgress as EngineSpot,
  type Technique,
  type TodayHero,
} from '../../engine';
import { firstToMaster } from '../learn/model';
import { didToday, hasNoProgress, kindStreak, localDay, readPlayGame, weekStrip } from '../../save';
import type { Level, LessonProgress, LessonStage, PlayGameSave, SaveV1, SpotProgress, StreakKind } from '../../save';

const FRESH: LessonProgress = {
  stage: 'learn',
  step: 0,
  attempts: [],
  mastered: false,
  applied: false,
  passed: false,
  seen: false,
  recent: [],
};

export const lessonOf = (s: SaveV1, t: Technique): LessonProgress => s.learn.lessons[IDS[t] ?? ''] ?? FRESH;
// The save keeps a Spot answer's yes as number | null (the live app's own data); the engine's type says number. The
// engine only reads got/level here, so the save's record is passed as it is.
const engineSpot = (sp: SpotProgress | undefined): EngineSpot | undefined => sp as EngineSpot | undefined;

const techOf = (id: string | undefined): Technique | undefined => {
  if (id === undefined) return undefined;
  const k = IDS.indexOf(id);
  return k < 0 ? undefined : (k as Technique);
};

function byTech(s: SaveV1) {
  const lessons: Partial<Record<Technique, LessonProgress>> = {};
  const spots: Partial<Record<Technique, EngineSpot>> = {};
  ORDER.forEach((t) => {
    const L = lessonOf(s, t);
    lessons[t] = L;
    const sp = engineSpot(L.spot);
    if (sp) spots[t] = sp;
  });
  return { lessons, spots };
}

/** Skills Keep sharp deals from: finished, with Spot practice, Spot practice not ended. */
export function keepSkillsOf(s: SaveV1): Technique[] {
  const { lessons, spots } = byTech(s);
  return keepSkills(lessons, spots);
}

const allMastered = (s: SaveV1) => MAIN.every((t) => lessonOf(s, t).mastered);

/** Up next: the last skill opened that isn't learned, else the first not learned, else the last opened. */
export function resumeSkill(s: SaveV1): Technique {
  const last = s.learn.last;
  const free = (t: Technique | undefined): t is Technique => t !== undefined && !lessonOf(s, t).mastered;
  const up = techOf(last?.up ?? last?.id);
  if (free(up)) return up;
  // the first to master, from the level a check opened (C3)
  return firstToMaster(s) ?? techOf(last?.id) ?? S.SCAN;
}

/** The step a skill opens on (the live app's stageFor). */
export function stageFor(s: SaveV1, t: Technique): LessonStage {
  const L = lessonOf(s, t);
  let st = L.stage;
  if (st === 'done' && !L.mastered) st = 'drill';
  if (st === 'apply' && !hasApply(t)) st = 'drill';
  if (st === 'spot' && (!hasSpot(t) || spotDone(t, engineSpot(L.spot)))) st = 'drill';
  return st;
}

export const lessonStarted = (L: LessonProgress): boolean =>
  !!(L.seen || L.step > 0 || L.attempts.length || L.stage !== 'learn');

export type PathStage = 'learn' | 'drill' | 'apply';
const STEP_NAME: Record<PathStage, string> = { learn: 'Watch', drill: 'Practice', apply: 'Use it' };
/** What's left, said on the button (C10): Watch is finished, Practice passed, Use it finished. */
export const STEP_LEFT: Record<PathStage, string> = {
  learn: 'Finish Watch',
  drill: 'Pass Practice',
  apply: 'Finish Use it',
};

/**
 * The steps a skill's path has, each with its own state (A13: a skill with Watch and Use it done but Practice not yet
 * passed ticks Watch and Use it, not the first two), how many are done, and the first one not done.
 */
export function skillSteps(
  s: SaveV1,
  t: Technique,
): { names: string[]; states: boolean[]; done: number; left: PathStage | null } {
  const L = lessonOf(s, t);
  const steps: PathStage[] = ['learn', 'drill', ...(hasApply(t) ? (['apply'] as const) : [])];
  const states = steps.map((x) => pathDone(t, L, x));
  const k = states.indexOf(false);
  return {
    names: steps.map((x) => STEP_NAME[x]),
    states,
    done: states.filter(Boolean).length,
    left: k < 0 ? null : (steps[k] ?? null),
  };
}

export type HeroView =
  | { k: 'intro' }
  | { k: 'keep'; due: Technique[]; started: boolean }
  | { k: 'play' }
  | {
      k: 'lesson';
      t: Technique;
      stage: LessonStage;
      group: string;
      steps: string[];
      /** each step's own state, in the steps' order (A13) */
      states: boolean[];
      done: number;
      /** the button: Start, what's left (Finish Watch, Pass Practice, Finish Use it), Spot practice or Open */
      action: string;
      /** where the button goes: the lesson, or (a mastered skill) its Spot practice */
      spot: boolean;
      /** a started skill's first step not done: the button opens that step (A13, C10) */
      go: PathStage | null;
    };

/** Up next on Today (the live app's upNextHero), or the intro on a first run. */
export function heroOf(s: SaveV1, now = Date.now()): HeroView {
  if (firstRun(s) && !s.app.intro) return { k: 'intro' };
  const skills = keepSkillsOf(s);
  if (allMastered(s)) {
    if (keepOpen(skills))
      return {
        k: 'keep',
        due: dueOf(s, skills, now),
        started: s.learn.keep.n > 0 || !!s.learn.keep.id,
      };
    return { k: 'play' };
  }
  const t = resumeSkill(s);
  const L = lessonOf(s, t);
  const st = stageFor(s, t);
  const spot = L.mastered && hasSpot(t) && !spotDone(t, engineSpot(L.spot));
  const { names, states, done, left } = skillSteps(s, t);
  const group = GROUPS[isSide(t) ? SIDE_BRANCH.level : GROUPS.findIndex((g) => g[2].includes(t))]?.[0] ?? '';
  const started = !L.mastered && lessonStarted(L);
  return {
    k: 'lesson',
    t,
    stage: spot ? 'spot' : st,
    group,
    steps: names,
    states,
    done,
    action: L.mastered ? (spot ? 'Spot practice' : 'Open') : !started ? 'Start' : left ? STEP_LEFT[left] : 'Keep going',
    spot,
    go: started ? left : null,
  };
}

const dueOf = (s: SaveV1, skills: readonly Technique[], now: number): Technique[] =>
  skills.filter((t) => {
    const L = lessonOf(s, t);
    return isDue(L.attempts, L.mastered, now);
  });

/** Nothing done yet on this device: Today shows its first-run look (no streak, an empty Today's three). */
// a player who skipped the intro knows the rules: Today's three are open from the start (owner, L2)
export const firstRun = (s: SaveV1): boolean => hasNoProgress(s) && s.app.intro !== 'skipped';

export interface TodayRowView {
  /** one of Today's three, or 'resume': an unfinished puzzle once today's puzzle is done (not one of the three) */
  k: StreakKind | 'resume';
  href: string;
  name: string;
  sub: string;
  icon: Technique | 'keep';
  soon: boolean;
  done: boolean;
  /** a puzzle item not done yet: the difficulty it opens straight into (C21), with no setup form on the way */
  puzzle?: { level: Level; open: boolean };
}

/** Today's three, from the engine's todayRows. */
export function rowsOf(
  s: SaveV1,
  hero: HeroView,
  links: { learn: string; keep: string; play: string; spot: (id: string) => string },
  now = new Date(),
): TodayRowView[] {
  const skills = keepSkillsOf(s);
  const engineHero: TodayHero =
    hero.k === 'lesson'
      ? { k: 'lesson', t: hero.t, stage: hero.stage }
      : hero.k === 'keep'
        ? { k: 'keep' }
        : { k: 'play' };
  const spotLevels: Partial<Record<Technique, number>> = {};
  skills.forEach((t) => {
    const lv = lessonOf(s, t).spot?.level;
    if (lv) spotLevels[t] = lv;
  });
  const finished = new Set((['keep', 'spot', 'play'] as const).filter((k) => didToday(s, k, now)));
  const lastSkill = techOf(s.learn.last?.id);
  // the puzzle item (fix T8): once today's puzzle is solved it stays the one solved (its level, done); a puzzle
  // left open is its own item after the three
  const played = finished.has('play');
  // A12: once a new puzzle replaces the one solved, its level can't be told from the open games: the item then says
  // "A puzzle", never the level of a puzzle that's only been started
  const solvedAt = played ? solvedToday(s, now) : null;
  const level = solvedAt ?? s.play.level;
  const rows = todayRows(engineHero, {
    skills,
    due: dueOf(s, skills, now.getTime()),
    ...(lastSkill !== undefined ? { lastSkill } : {}),
    spotLevels,
    play: { level, open: !played && openAt(s, level), mode: s.play.mode },
    finished,
  });
  const resume = played && engineHero.k !== 'play' ? openLevels(s) : [];
  const extra: TodayRowView[] = resume.slice(0, 1).map((L) => ({
    k: 'resume',
    href: links.play,
    name: `Your ${PLAY_LEVEL_NAMES[L].toLowerCase()} puzzle`,
    sub: 'Pick up where you left off',
    icon: S.NOTES,
    soon: false,
    done: false,
    puzzle: { level: L, open: true },
  }));
  return [
    ...rows.map((r) => ({
      k: r.k,
      href:
        r.a === 'keep'
          ? links.keep
          : r.a === 'learn'
            ? links.learn
            : r.a === 'play'
              ? links.play
              : links.spot(IDS[Number(r.a.slice(5))] ?? ''),
      name: r.name,
      sub: r.sub,
      icon: r.icon,
      soon: !!r.soon,
      done: r.done,
      ...(r.k === 'play' && !r.done ? { puzzle: { level, open: openAt(s, level) } } : {}),
      ...(r.k === 'play' && r.done ? { sub: 'Solved today', ...(solvedAt === null ? { name: 'A puzzle' } : {}) } : {}),
    })),
    ...extra,
  ];
}

const openAt = (s: SaveV1, L: number): boolean => {
  const g = readPlayGame(s, L);
  return !!g && !g.data.finished;
};
/** Difficulties with a puzzle open (not finished): the one chosen last first. */
const openLevels = (s: SaveV1): Level[] =>
  ([s.play.level, 0, 1, 2, 3] as Level[]).filter((L, i, all) => all.indexOf(L) === i && openAt(s, L));

/** The difficulty of the last puzzle solved today, or null (fix T8). */
function solvedToday(s: SaveV1, now: Date): Level | null {
  const day = localDay(now);
  let out: Level | null = null;
  let at = -1;
  for (const [k, g] of Object.entries(s.play.games)) {
    const f = (g as PlayGameSave | undefined)?.data.finished;
    const L = Number(/^play:([0-3]):/.exec(k)?.[1] ?? -1);
    if (L < 0 || typeof f !== 'number' || f <= at || localDay(new Date(f)) !== day) continue;
    at = f;
    out = L as Level;
  }
  return out;
}

export const streakOf = (s: SaveV1, now = new Date()) => kindStreak(s, now);
export const weekOfSave = (s: SaveV1, now = new Date()) => weekStrip(s, now);
export const skillName = (t: Technique): string => T[t]?.name ?? '';

/** Greeting by the clock (D-screens: "Good evening"). */
export const greeting = (h: number): string =>
  h >= 4 && h < 12 ? 'Good morning' : h >= 12 && h < 18 ? 'Good afternoon' : 'Good evening';
export const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'] as const;

/** The laptop side card: the level Up next is on, and its skills. */
export function levelCardOf(s: SaveV1): {
  name: string;
  done: number;
  skills: { t: Technique; state: 'done' | 'now' | 'later' | 'started' }[];
} | null {
  if (allMastered(s)) return null;
  const now = resumeSkill(s);
  const levelDone = (g: (typeof GROUPS)[number]) => g[2].every((t) => lessonOf(s, t).mastered);
  const g = GROUPS.find((x) => x[2].includes(now) && !levelDone(x)) ?? GROUPS.find((x) => !levelDone(x));
  if (!g) return null;
  const cur = g[2].includes(now) && !lessonOf(s, now).mastered ? now : g[2].find((t) => !lessonOf(s, t).mastered);
  return {
    name: g[0],
    done: g[2].filter((t) => lessonOf(s, t).mastered).length,
    skills: g[2].map((t) => {
      const L = lessonOf(s, t);
      return { t, state: L.mastered ? 'done' : t === cur ? 'now' : lessonStarted(L) ? 'started' : 'later' };
    }),
  };
}

/** Today already counts toward the streak: something was done today (a lesson step too, not only the three). */
export const dayCounts = (s: SaveV1, now = new Date()): boolean => s.today.streak.days.includes(localDay(now));

/** Pip's line under Today's three (fix T9): says when the day already counts; "any one" only over a list of more. */
export function threeLine(x: { open: number; done: number; streak: number; counts: boolean }): string {
  const { open, done, streak, counts } = x;
  if (open > 0 && done === open)
    return (open === 3 ? 'All three.' : 'All done.') + ' That’s a ' + String(streak) + '-day streak.';
  // C28: "Today counts. 1 to go." beside "0 of 1 done" read as two counts that disagree: the streak is kept, the list
  // still has items
  if (counts) {
    const left = open - done;
    return 'Streak kept for today. ' + (left === 1 ? 'One more' : String(left) + ' more') + ' on your list.';
  }
  return (open === 1 ? 'Do this one' : 'Do any one') + ' and the day counts toward your streak.';
}
