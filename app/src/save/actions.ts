// Common changes (recipes for store.update) and what the screens read from a save (selectors). Pure functions.
import { freshLesson, kindStreakOf, localDay, trimDays, trimDid } from './legacy';
import { freshSave, playGameKey } from './model';
import { carriedDares } from './dares';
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

/** How sudoku works was finished, its sudoku too. The first time, that's the day's work, on the day it was finished. */
export const finishIntro =
  (now = new Date()): Recipe =>
  (s) =>
    s.app.intro === 'done' ? s : markPractice('lesson', true, now)(markIntro('done')(s));

/**
 * Start over from scratch (About): lessons, streak, puzzles and stats go, and the app opens on Welcome again.
 * Settings stay, as in the live app, with the name for a puzzle you send, and so does having met the Sound switch. The save's rev and meta carry on (it's the same device's save).
 */
export const startOver: Recipe = (s) => {
  const fresh = freshSave();
  return {
    ...fresh,
    rev: s.rev,
    settings: s.settings,
    learn: { ...fresh.learn, sessions: carriedDares(s) },
    meta: s.meta,
    app: { ...fresh.app, ...(s.app.soundMet ? { soundMet: true } : {}) },
  };
};

// ---------------------------------------------------------------- selectors

export const kindStreak = (s: SaveV1, now = new Date()): number => kindStreakOf(s.today, now);
/** Today's three: which kinds were finished today */
export const didToday = (s: SaveV1, kind: StreakKind, now = new Date()): boolean =>
  (s.today.streak.did[localDay(now)] ?? []).includes(kind);

/** The color-blind shapes setting has been mentioned (once, at the first mistake shown). */
export const markShapesTip: Recipe = (s) => (s.app.shapesTip ? s : { ...s, app: { ...s.app, shapesTip: true } });

/** The Sound switch was used, or shown on Solved, where it shows only once. */
export const markSoundMet: Recipe = (s) => (s.app.soundMet ? s : { ...s, app: { ...s.app, soundMet: true } });
