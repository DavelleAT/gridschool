// What Today shows, worked out from the save with the engine's rules (todayRows, keepSkills, spotDone). Pure functions.
import {
  MAIN,
  ORDER,
  keepOpen,
  keepSkills,
  spotBest,
  todayRows,
  type SpotProgress as EngineSpot,
  type Technique,
  type TodayHero,
} from '../../engine';
import { didToday, hasNoProgress, kindStreak, localDay, readPlayGame } from '../../save';
import type { Level, LessonProgress, LessonStage, SaveV1, SpotProgress } from '../../save';
import {
  lessonNext,
  lessonOf,
  lessonParts,
  nameInText,
  stageFor,
  techOf,
  upNext,
  type LessonPart,
} from '../learn/model';
import { secsSay } from '../learn/spotTime';
import { levelName } from '../play/model';

// The save keeps a Spot answer's yes as number | null (the live app's own data); the engine's type says number. The
// engine only reads got/level here, so the save's record is passed as it is.
const engineSpot = (sp: SpotProgress | undefined): EngineSpot | undefined => sp as EngineSpot | undefined;

/** Skills "Spot a mix of skills" deals from: mastered, with Spot practice, Spot practice not ended. */
export function keepSkillsOf(s: SaveV1): Technique[] {
  const lessons: Partial<Record<Technique, LessonProgress>> = {};
  const spots: Partial<Record<Technique, EngineSpot>> = {};
  ORDER.forEach((t) => {
    const L = lessonOf(s, t);
    lessons[t] = L;
    const sp = engineSpot(L.spot);
    if (sp) spots[t] = sp;
  });
  return keepSkills(lessons, spots);
}

// ---------------------------------------------------------------- the days

export interface DaySquare {
  /** Which day of the run: 1 is its first. */
  day: number;
  /** Its number, 1 to 9: day 10 starts again at 1. */
  n: number;
  /** Today, or the day of the week it was or will be. */
  name: string;
  state: 'done' | 'open' | 'later';
}
export interface DayRun {
  /** Today's place in the run: 3 on the third day, done or not. */
  day: number;
  /** Today counts already: something was done today (a lesson step too). */
  done: boolean;
  title: string;
  squares: DaySquare[];
}

const dayOf = (key: string): Date => {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y ?? 0, (m ?? 1) - 1, d ?? 1);
};
// by hand: asking the browser for the name loads its whole language kit, 40 ms on an old phone
const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'] as const;
const weekday = (d: Date) => WEEKDAYS[d.getDay()] ?? '';

/** Today counts toward the run: something was done today (a lesson step too, not only a whole round or puzzle). */
export const dayCounts = (s: SaveV1, now = new Date()): boolean => s.today.streak.days.includes(localDay(now));

/**
 * The run of days, and the three to show: the last two and today, or on the first two days the ones to come. Up to two
 * rest days in a row keep a run going without adding to it, so a practice day says which day of the week it was, and
 * "in a row" is only said when no day was missed.
 */
export function dayRun(s: SaveV1, now = new Date()): DayRun {
  const today = localDay(now);
  const done = dayCounts(s, now);
  const before = kindStreak(s, now) - (done ? 1 : 0);
  const day = before + 1;
  const past = before
    ? s.today.streak.days
        .filter((k) => k < today)
        .sort()
        .slice(-before)
    : [];
  const first = past[0];
  const whole =
    first === undefined || Math.round((dayOf(today).getTime() - dayOf(first).getTime()) / 86400000) === before;
  const start = Math.max(1, day - 2);
  return {
    day,
    done,
    title: done && day > 1 && whole ? `${String(day)} days in a row` : `Day ${String(day)}`,
    squares: [0, 1, 2].map((i) => {
      const x = start + i;
      const state = x > day ? 'later' : x === day && !done ? 'open' : 'done';
      const at =
        x < day ? dayOf(past[x - 1] ?? today) : new Date(now.getFullYear(), now.getMonth(), now.getDate() + x - day);
      return { day: x, n: ((x - 1) % 9) + 1, name: x === day ? 'Today' : weekday(at), state };
    }),
  };
}

/** The run as a board, a square a day: how many are filled on the one going, and how many full boards came before it. */
export const DAYS_ON_BOARD = 81;
export function dayBoards(day: number): { filled: number; full: number } {
  const full = Math.floor((day - 1) / DAYS_ON_BOARD);
  return { filled: day - full * DAYS_ON_BOARD, full };
}

// ---------------------------------------------------------------- what's next

export type HeroView =
  | { k: 'intro' }
  /** every skill mastered: a mix of them to spot, or (with fewer than two that have Spot practice) a puzzle */
  | { k: 'keep' }
  | { k: 'play' }
  | { k: 'lesson'; t: Technique; stage: LessonStage; parts: LessonPart[]; action: string; href: string };

/** What's next on Today (the live app's upNextHero), or the intro on a first run. */
export function heroOf(s: SaveV1): HeroView {
  if (firstRun(s) && !s.app.intro) return { k: 'intro' };
  if (MAIN.every((t) => lessonOf(s, t).mastered)) return { k: keepOpen(keepSkillsOf(s)) ? 'keep' : 'play' };
  // Learn's own next skill (one rule for both screens, R4-C5)
  const t = upNext(s);
  const { label, href } = lessonNext(s, t);
  return { k: 'lesson', t, stage: stageFor(s, t), parts: lessonParts(s, t), action: label, href };
}

/** Nothing done yet on this device. A player who skipped the intro knows the rules (owner, L2). */
export const firstRun = (s: SaveV1): boolean => hasNoProgress(s) && s.app.intro !== 'skipped';

// ---------------------------------------------------------------- the list

export interface TodayItem {
  k: 'keep' | 'spot' | 'play';
  name: string;
  /** Beside the name: a best time, or that it's done. A puzzle's percent comes later, with its first numbers. */
  note?: string;
  /** The skill to spot. */
  t?: Technique;
  /** A puzzle row: the difficulty it opens straight into (C21), and whether that carries on with one. */
  puzzle?: { level: Level; open: boolean };
}
export interface TodayList {
  items: TodayItem[];
  /** Everything on the list is done, so nothing on Today is left open. */
  allDone: boolean;
}

/** "Spot X-Wings", "Spot naked singles". */
export const spotName = (t: Technique): string => {
  const name = nameInText(t);
  return 'Spot ' + name + (/(Wing|Skyscraper|Kite|Rectangle)$/.test(name) ? 's' : '');
};

/** What can be done today, from the engine's todayRows: only what's open (audit C14). */
export function listOf(s: SaveV1, hero: HeroView, now = new Date()): TodayList {
  const skills = keepSkillsOf(s);
  const engineHero: TodayHero = hero.k === 'lesson' ? hero : hero.k === 'keep' ? { k: 'keep' } : { k: 'play' };
  const finished = new Set((['keep', 'spot', 'play'] as const).filter((k) => didToday(s, k, now)));
  const lastSkill = techOf(s.learn.last?.id ?? '');
  const rows = todayRows(engineHero, {
    skills,
    due: [],
    ...(lastSkill !== -1 ? { lastSkill } : {}),
    spotLevels: {},
    play: { level: s.play.level, open: openAt(s, s.play.level), mode: s.play.mode },
    finished,
  }).filter((r) => !r.soon);
  // with only a puzzle on the list (nothing mastered yet), today isn't done until there's been some learning too
  const allDone =
    rows.length > 0 &&
    rows.every((r) => r.done) &&
    (rows.length > 1 || hero.k !== 'lesson' || didToday(s, 'lesson', now));
  const said = (done: boolean) => (done && !allDone ? 'done today' : undefined);
  const items = rows.map((r): TodayItem => {
    if (r.k === 'keep') return item({ k: 'keep', name: 'Spot a mix of skills' }, said(r.done));
    if (r.k === 'spot') {
      const t = Number(r.a.slice(5)) as Technique;
      const sp = engineSpot(lessonOf(s, t).spot);
      const best = spotBest(sp, sp?.level ?? 1);
      return item({ k: 'spot', name: spotName(t), t }, said(r.done) ?? (best ? `best ${secsSay(best)}` : undefined));
    }
    // today's puzzle; once it's solved, one left open somewhere, or another (fix T8)
    const left = r.done ? openLevels(s)[0] : undefined;
    const level = left ?? s.play.level;
    const open = left !== undefined || (!r.done && openAt(s, level));
    return {
      k: 'play',
      name: r.done && !open ? 'Another puzzle' : `${levelName(level)} puzzle`,
      puzzle: { level, open },
    };
  });
  return { items, allDone };
}
const item = (x: TodayItem, note: string | undefined): TodayItem => (note ? { ...x, note } : x);

const openAt = (s: SaveV1, L: number): boolean => {
  const g = readPlayGame(s, L);
  return !!g && !g.data.finished;
};
/** Difficulties with a puzzle open (not finished): the one chosen last first. */
export const openLevels = (s: SaveV1): Level[] =>
  ([s.play.level, 0, 1, 2, 3] as Level[]).filter((L, i, all) => all.indexOf(L) === i && openAt(s, L));
