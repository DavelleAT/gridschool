// Every route that crosses from one builder's screens into another's, in one place (agreed with the coordinator,
// step 5). Change a route here and every link follows.
import { hrefFor } from '../shell/router';

/** Today. */
export const todayHref = (): string => hrefFor('today');
/** A skill's lesson, opening on its current stage (Watch, Practice, Use it, Mastered). */
export const lessonHref = (lessonId: string): string => hrefFor('learn', lessonId);
/** One step of a skill's lesson: Watch, Practice or Use it. */
export const lessonStepHref = (lessonId: string, step: 'learn' | 'drill' | 'apply'): string =>
  hrefFor('learn', lessonId, step === 'learn' ? 'watch' : step === 'drill' ? 'practice' : 'useit');
/** A skill's Spot practice. */
export const spotHref = (lessonId: string): string => hrefFor('learn', lessonId, 'spot');
/** Keep sharp (mixed Spot practice). */
export const keepHref = (): string => '#/keep';
/** "What do you see?". */
export const seeHref = (): string => hrefFor('see');
/** Play: setup, or the puzzle in progress. */
export const playHref = (): string => hrefFor('play');
/** Typing in a puzzle of your own. */
export const typeHref = (): string => hrefFor('type');
/** What a puzzle's link opens, by its code (engine/puzzleCode.ts), with a dare after it (engine/dare.ts) or without. */
export const fromHref = (code: string, dare = ''): string => hrefFor('from', code, ...(dare ? [dare] : []));
/** Settings and its pages. */
export const settingsHref = (page?: 'backup' | 'restore' | 'about'): string =>
  page ? hrefFor('settings', page) : hrefFor('settings');
/** Welcome, the first screen of a new install. */
export const welcomeHref = (): string => '#/welcome';
/** How sudoku works, steps 1 to 10 (introLogic.ts). */
export const introHref = (step = 1): string => '#/intro/' + String(step);
