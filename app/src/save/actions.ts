// Common changes (recipes for store.update) and what the screens read from a save (selectors). Pure functions.
import { freshLesson, kindStreakOf, localDay, trimDays, trimDid, weekOf, type WeekDay } from './legacy';
import { LESSON_COUNT, freshSave, masteredCount, playGameKey } from './model';
import type { Recipe } from './store';
import type { IntroState, LessonProgress, PlayGameSave, SaveV1, StreakKind } from './types';

// ---------------------------------------------------------------- recipes

/** One skill's progress changed. */
export const updateLesson =
  (id: string, f: (L: LessonProgress) => LessonProgress): Recipe =>
  (s) => {
    const L = s.learn.lessons[id] ?? freshLesson();
    const next = f(L);
    if (next === L) return s;
    return { ...s, learn: { ...s.learn, lessons: { ...s.learn.lessons, [id]: next } } };
  };

/**
 * Today is a practice day (the live app's markPractice). finished: this also finishes a board or a puzzle, which
 * ticks its row in Today's three.
 */
export const markPractice =
  (kind: StreakKind, finished = true, now = new Date()): Recipe =>
  (s) => {
    const day = localDay(now);
    const days = s.today.days.includes(day) ? s.today.days : [...s.today.days, day];
    let streakDays = s.today.streak.days;
    if (!streakDays.includes(day)) streakDays = trimDays([...streakDays, day].sort());
    let did = s.today.streak.did;
    if (finished) {
      const list = did[day] ?? [];
      did = trimDid({ ...did, [day]: list.includes(kind) ? list : [...list, kind] }, streakDays);
    } else if (streakDays !== s.today.streak.days) did = trimDid(did, streakDays);
    if (days === s.today.days && streakDays === s.today.streak.days && did === s.today.streak.did) return s;
    return { ...s, today: { days, streak: { days: streakDays, did } } };
  };

/** Saves (or, with null, drops) the puzzle in progress for a difficulty. */
export const setPlayGame =
  (level: number, n: number, game: PlayGameSave | null): Recipe =>
  (s) => {
    const k = playGameKey(level, n);
    const games = { ...s.play.games };
    if (game) games[k] = game;
    else Reflect.deleteProperty(games, k);
    return { ...s, play: { ...s.play, games } };
  };

/** A puzzle solved: counts it, and keeps the best time (seconds) unless a hint helped. */
export const recordSolve =
  (level: number, seconds: number, hinted = false): Recipe =>
  (s) => {
    const solved = s.stats.solved.map((x, l) => (l === level ? x + 1 : x));
    const t = Math.max(1, Math.round(seconds));
    // a solve with any hint never counts toward a best (P3)
    const best = s.stats.best.map((b, l) => (l === level && !hinted && (b === null || t < b) ? t : b));
    return { ...s, stats: { solved, best } };
  };

/** Welcome is done (Start with the basics, I've played before, or any way into the app). */
export const markWelcomed: Recipe = (s) => (s.app.welcomed ? s : { ...s, app: { ...s.app, welcomed: true } });

/** The beginner intro was finished or skipped (Today then shows Up next instead of "How sudoku works"). */
export const markIntro =
  (state: IntroState): Recipe =>
  (s) => {
    const intro: IntroState = s.app.intro === 'done' ? 'done' : state;
    if (s.app.welcomed && s.app.intro === intro) return s;
    return { ...s, app: { ...s.app, welcomed: true, intro } };
  };

/**
 * Start over from scratch (About): lessons, streak, puzzles and stats go, and the app opens on Welcome again.
 * Settings stay, as in the live app. The save's rev and meta carry on (it's the same device's save).
 */
export const startOver: Recipe = (s) => {
  const fresh = freshSave();
  return { ...fresh, rev: s.rev, settings: s.settings, meta: s.meta };
};

// ---------------------------------------------------------------- selectors

export const masteredOf = (s: SaveV1): number => masteredCount(s.learn.lessons);
export { LESSON_COUNT };
export const kindStreak = (s: SaveV1, now = new Date()): number => kindStreakOf(s.today, now);
/** Today's week strip: the seven days ending today (D31). */
export const weekStrip = (s: SaveV1, now = new Date()): WeekDay[] => weekOf(s.today, now, true);
/** Today's three: which kinds were finished today */
export const didToday = (s: SaveV1, kind: StreakKind, now = new Date()): boolean =>
  (s.today.streak.did[localDay(now)] ?? []).includes(kind);

/** Right answers in the last n attempts, as a percentage (null with none). */
export function accuracy(s: SaveV1, id: string, n = Infinity): number | null {
  const a = (s.learn.lessons[id]?.attempts ?? []).slice(-n);
  return a.length ? Math.round((100 * a.filter((x) => x.ok).length) / a.length) : null;
}
export function skillStatus(s: SaveV1, id: string): 'Mastered' | 'Learning' | 'Not started' {
  const L = s.learn.lessons[id];
  if (!L) return 'Not started';
  return L.mastered ? 'Mastered' : L.seen || L.step || L.attempts.length ? 'Learning' : 'Not started';
}

/** The color-blind shapes setting has been mentioned (once, at the first mistake shown). */
export const markShapesTip: Recipe = (s) => (s.app.shapesTip ? s : { ...s, app: { ...s.app, shapesTip: true } });
