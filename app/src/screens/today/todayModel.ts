// What Today shows, worked out from the save with the engine's rules (the live app's js/screens.js: upNextHero,
// resumeInfo, stageFor, todayRows; js/progress.js: dueTechs; js/spot.js: keepSkills, spotDone). Pure functions.
import {
  GROUPS,
  MAIN,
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
import { didToday, hasNoProgress, kindStreak, readPlayGame, weekStrip } from '../../save';
import type { LessonProgress, LessonStage, SaveV1, SpotProgress, StreakKind } from '../../save';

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
  return MAIN.find((t) => !lessonOf(s, t).mastered) ?? techOf(last?.id) ?? S.SCAN;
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

/** The steps a skill's path has, and how many are done. */
export function skillSteps(s: SaveV1, t: Technique): { names: string[]; done: number } {
  const L = lessonOf(s, t);
  const steps = (['learn', 'drill', ...(hasApply(t) ? ['apply'] : [])] as const).filter(Boolean);
  const names = steps.map((x) => (x === 'learn' ? 'Watch' : x === 'drill' ? 'Practice' : 'Use it'));
  return { names, done: steps.filter((x) => pathDone(t, L, x as 'learn' | 'drill' | 'apply')).length };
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
      done: number;
      /** the button: Start, Keep going, Spot practice or Open */
      action: string;
      /** where the button goes: the lesson, or (a learned skill) its Spot practice */
      spot: boolean;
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
  const { names, done } = skillSteps(s, t);
  const group = GROUPS[isSide(t) ? SIDE_BRANCH.level : GROUPS.findIndex((g) => g[2].includes(t))]?.[0] ?? '';
  return {
    k: 'lesson',
    t,
    stage: spot ? 'spot' : st,
    group,
    steps: names,
    done,
    action: L.mastered ? (spot ? 'Spot practice' : 'Open') : lessonStarted(L) ? 'Keep going' : 'Start',
    spot,
  };
}

const dueOf = (s: SaveV1, skills: readonly Technique[], now: number): Technique[] =>
  skills.filter((t) => {
    const L = lessonOf(s, t);
    return isDue(L.attempts, L.mastered, now);
  });

/** Nothing done yet on this device: Today shows its first-run look (no streak, an empty Today's three). */
export const firstRun = (s: SaveV1): boolean => hasNoProgress(s);

export interface TodayRowView {
  k: StreakKind;
  href: string;
  name: string;
  sub: string;
  icon: Technique | 'keep';
  soon: boolean;
  done: boolean;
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
  const level = s.play.level;
  const rows = todayRows(engineHero, {
    skills,
    due: dueOf(s, skills, now.getTime()),
    ...(lastSkill !== undefined ? { lastSkill } : {}),
    spotLevels,
    play: { level, open: !!readPlayGame(s, level) && !readPlayGame(s, level)?.data.finished, mode: s.play.mode },
    finished,
  });
  return rows.map((r) => ({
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
  }));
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
