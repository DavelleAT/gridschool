// What Today shows, worked out from the save with the engine's rules (todayRows, keepSkills, spotDone). Pure functions.
import {
  MAIN,
  ORDER,
  SEE_LEAST,
  SEE_SKILLS,
  isDue,
  keepOpen,
  keepSkills,
  spotBest,
  todayRows,
  type SpotProgress as EngineSpot,
  type Technique,
  type TodayHero,
} from '../../engine';
import {
  didToday,
  extraPlaying,
  hasNoProgress,
  kindStreak,
  localDay,
  readExtra,
  readPlayGame,
  readSee,
  type Turn,
} from '../../save';
import type { Level, LessonProgress, LessonStage, SaveV1, SpotProgress } from '../../save';
import {
  lessonNext,
  lessonOf,
  lessonParts,
  nameInText,
  nameOf,
  stageFor,
  techOf,
  upNext,
  type LessonPart,
} from '../learn/model';
import { secsSay } from '../learn/spotTime';
import { levelName } from '../play/model';
import { extraTitle, openExtraGames } from '../play/extraPuzzle';
import { isExtra, type Place } from '../play/openPuzzle';
import { openSkill, skillPuzzleName } from '../play/skillPuzzle';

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

/** The skills "What do you see?" is about: mastered, and they cross out notes. */
export const seeSkillsOf = (s: SaveV1): Set<Technique> => new Set(SEE_SKILLS.filter((t) => lessonOf(s, t).mastered));

/**
 * Whose day it is on Today: the mix's, or "What do you see?"'s. They take turns, a day Today is opened each, so a skill
 * that's due for the mix never waits more than one. The first turn is the mix's, unless it has had a day already.
 */
export function turnOf(s: SaveV1, now = new Date()): Turn {
  if (seeSkillsOf(s).size < SEE_LEAST) return 'mix';
  const { day, turn } = readSee(s);
  const today = localDay(now);
  if (day === today) return turn;
  // the mix is done already, from its own address
  if (didToday(s, 'keep', now)) return 'mix';
  if (day) return turn === 'see' ? 'mix' : 'see';
  return Object.values(s.today.streak.did).some((kinds) => kinds.includes('keep')) ? 'see' : 'mix';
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
  /** the same, on the days that are "What do you see?"'s */
  | { k: 'see' }
  | { k: 'play' }
  | { k: 'lesson'; t: Technique; stage: LessonStage; parts: LessonPart[]; action: string; href: string };

/** What's next on Today (the live app's upNextHero), or the intro on a first run. */
export function heroOf(s: SaveV1, now = new Date()): HeroView {
  if (firstRun(s) && !s.app.intro) return { k: 'intro' };
  if (MAIN.every((t) => lessonOf(s, t).mastered)) {
    if (turnOf(s, now) === 'see') return { k: 'see' };
    return { k: keepOpen(keepSkillsOf(s)) ? 'keep' : 'play' };
  }
  // Learn's own next skill (one rule for both screens, R4-C5)
  const t = upNext(s);
  const { label, href } = lessonNext(s, t);
  return { k: 'lesson', t, stage: stageFor(s, t), parts: lessonParts(s, t), action: label, href };
}

/** Nothing done yet on this device. A player who skipped the intro knows the rules (owner, L2). */
export const firstRun = (s: SaveV1): boolean => hasNoProgress(s) && s.app.intro !== 'skipped';

// ---------------------------------------------------------------- the list

export interface TodayItem {
  k: 'back' | 'keep' | 'see' | 'spot' | 'play';
  name: string;
  /** Beside the name: a best time, or that it's done. A puzzle's percent comes later, with its first numbers. */
  note?: string;
  /** The skill to spot, or (back) the one to come back to: its note is when it was last practiced. */
  t?: Technique;
  /** A puzzle row: the difficulty it opens straight into (C21), or the one for a skill, and whether that carries on with
   *  one. */
  puzzle?: { at: Place; open: boolean };
}
export interface TodayList {
  items: TodayItem[];
  /** Everything on the list is done, so nothing on Today is left open. */
  allDone: boolean;
}

export const SEE_NAME = 'What do you see?';

/** "Spot X-Wings", "Spot naked singles". */
export const spotName = (t: Technique): string => {
  const name = nameInText(t);
  return 'Spot ' + name + (/(Wing|Skyscraper|Kite|Rectangle)$/.test(name) ? 's' : '');
};

/** How long ago a day was, in whole days, weeks, months or years: never more than it's been. */
export function agoSay(time: number, now: Date): string {
  const then = new Date(time);
  const day = (d: Date) => Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000;
  const days = day(now) - day(then);
  if (days < 1) return 'today';
  if (days === 1) return 'yesterday';
  const [n, one] =
    days < 14
      ? [days, 'day']
      : days < 61
        ? [Math.floor(days / 7), 'week']
        : days < 366
          ? [Math.floor(days / 30.5), 'month']
          : [Math.floor(days / 365.25), 'year'];
  return `${String(n)} ${one}${n === 1 ? '' : 's'} ago`;
}

/**
 * The skill that's slipping: due by the mix's own rule (isDue), and the longest without practice. One a day at most:
 * once one that was due this morning has been practiced, there's no other until tomorrow. A skill with no answers in
 * the save has no date, and is never due.
 */
export function slipping(s: SaveV1, skills: readonly Technique[], now: Date): { t: Technique; last: number } | null {
  const morning = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const due = skills.flatMap((t) => {
    const { attempts, mastered } = lessonOf(s, t);
    const before = attempts.filter((a) => a.time < morning);
    const last = before.at(-1);
    if (!last || !isDue(before, mastered, now.getTime())) return [];
    return [{ t, last: last.time, practiced: before.length < attempts.length }];
  });
  if (due.some((x) => x.practiced)) return null;
  return due.sort((a, b) => a.last - b.last)[0] ?? null;
}

/** What can be done today, from the engine's todayRows: only what's open (audit C14). */
export function listOf(s: SaveV1, hero: HeroView, now = new Date()): TodayList {
  const all = keepSkillsOf(s);
  const up = hero.k === 'lesson' ? hero.t : -1;
  // with everything mastered, the mix or "What do you see?" is what's next
  const mixed = hero.k === 'keep' || hero.k === 'see';
  const see = turnOf(s, now) === 'see';
  // on the other's day the mix's row is taken, and this waits for tomorrow with the mix
  const back =
    see && !mixed
      ? null
      : slipping(
          s,
          all.filter((t) => t !== up),
          now,
        );
  // it has the mix's row to itself (or Spot's, when the mix is what's next), and no other row names it too
  const skills = back ? all.filter((t) => t !== back.t) : all;
  const gone = !back ? null : mixed ? 'spot' : 'keep';
  const engineHero: TodayHero = hero.k === 'lesson' ? hero : { k: mixed ? 'keep' : 'play' };
  const finished = new Set((['keep', 'spot', 'play'] as const).filter((k) => didToday(s, k, now)));
  const lastSkill = techOf(s.learn.last?.id ?? '');
  const rows = todayRows(engineHero, {
    skills,
    // only for the old app's line under the mix ("Due: X-Wing"), which isn't shown: `back` is how Today says it
    due: [],
    ...(lastSkill !== -1 ? { lastSkill } : {}),
    spotLevels: {},
    play: { level: s.play.level, open: openAt(s, s.play.level), mode: s.play.mode },
    finished,
  }).filter((r) => !r.soon && r.k !== gone);
  // with only a puzzle on the list (nothing mastered yet), today isn't done until there's been some learning too
  const allDone =
    !back &&
    rows.length > 0 &&
    rows.every((r) => r.done) &&
    (rows.length > 1 || hero.k !== 'lesson' || didToday(s, 'lesson', now));
  const said = (done: boolean) => (done && !allDone ? 'done today' : undefined);
  const items = rows.map((r): TodayItem => {
    if (r.k === 'keep')
      return item(see ? { k: 'see', name: SEE_NAME } : { k: 'keep', name: 'Spot a mix of skills' }, said(r.done));
    if (r.k === 'spot') {
      const t = Number(r.a.slice(5)) as Technique;
      const sp = engineSpot(lessonOf(s, t).spot);
      const best = spotBest(sp, sp?.level ?? 1);
      return item({ k: 'spot', name: spotName(t), t }, said(r.done) ?? (best ? `best ${secsSay(best)}` : undefined));
    }
    // today's puzzle; once it's solved, one left open somewhere, or another (fix T8). One that isn't a level's is today's
    // when it was played last, or when the level has none open. The puzzle of the day has its own row
    const all = openPuzzles(s).filter((at) => !isExtra(at) || readExtra(s, at.x)?.day !== localDay(now));
    const other =
      typeof all[0] !== 'number'
        ? all[0]
        : openAt(s, s.play.level)
          ? undefined
          : all.find((at) => typeof at !== 'number');
    const left = r.done ? all[0] : other;
    const at = left ?? s.play.level;
    const open = left !== undefined || (!r.done && openAt(s, s.play.level));
    return {
      k: 'play',
      name: r.done && !open ? 'Another puzzle' : puzzleName(s, at, now),
      puzzle: { at, open },
    };
  });
  if (back) items.unshift({ k: 'back', name: nameOf(back.t), t: back.t, note: agoSay(back.last, now) });
  return { items, allDone };
}
const item = (x: TodayItem, note: string | undefined): TodayItem => (note ? { ...x, note } : x);

/** "Easy puzzle", "X-Wing puzzle", "Puzzle sent to you". */
function puzzleName(s: SaveV1, at: Place, now: Date): string {
  if (isExtra(at)) {
    const p = readExtra(s, at.x);
    return p ? extraTitle(p, now) : '';
  }
  if (at !== 'skill') return `${levelName(at)} puzzle`;
  const p = openSkill(s);
  return p ? skillPuzzleName(p.t) : '';
}

const openAt = (s: SaveV1, L: number): boolean => {
  const g = readPlayGame(s, L);
  return !!g && !g.data.finished;
};
/** Where puzzles are left open (not finished), the one played last first. */
export function openPuzzles(s: SaveV1): Place[] {
  const levels = ([s.play.level, 0, 1, 2, 3] as Level[]).filter((L, i, all) => all.indexOf(L) === i && openAt(s, L));
  const p = openSkill(s);
  const taught: Place[] = !p ? levels : p.playing ? ['skill', ...levels] : [...levels, 'skill'];
  const last = extraPlaying(s);
  const others = openExtraGames(s).map((x): Place => ({ x: x.name }));
  const isLast = (at: Place) => isExtra(at) && at.x === last;
  return [...others.filter(isLast), ...taught, ...others.filter((at) => !isLast(at))];
}
