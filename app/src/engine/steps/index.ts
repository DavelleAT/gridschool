// Every lesson, loaded when it's opened, and where someone who left off picks up.
import type { Technique } from '../curriculum';
import { savedStepId, type SavedPlace } from '../saved-place';
import type { StepLesson, WatchStep } from './format';
import { picturesOf, type StepPicture } from './pictures';

const loaders: Record<Technique, () => Promise<{ lesson: StepLesson }>> = {
  0: () => import('./scan'),
  1: () => import('./notes'),
  2: () => import('./nakedsingle'),
  3: () => import('./hiddensingle'),
  4: () => import('./elim'),
  5: () => import('./nakedsubset'),
  6: () => import('./hiddensubset'),
  7: () => import('./pointing'),
  8: () => import('./boxline'),
  9: () => import('./xwing'),
  10: () => import('./swordfish'),
  11: () => import('./xywing'),
  12: () => import('./together'),
  13: () => import('./strong'),
  14: () => import('./skyscraper'),
  15: () => import('./kite'),
  16: () => import('./colouring'),
  17: () => import('./xyzwing'),
  18: () => import('./corner'),
  19: () => import('./center'),
  20: () => import('./wwing'),
  21: () => import('./er'),
};

/** A lesson's steps, loaded when it's opened. */
export const stepLesson = async (t: Technique): Promise<StepLesson> => (await loaders[t]()).lesson;

/** What Mastered's replay and Today's "Next up" board draw from, loaded with the lesson. */
export const lessonPictures = async (t: Technique): Promise<StepPicture[]> => picturesOf(await stepLesson(t));

/** The lesson as this player sees it: a step about an optional lesson shows only once they've watched that one. */
export function lessonFor(lesson: StepLesson, watched: { corner: boolean; center: boolean }): StepLesson {
  const steps: WatchStep[] = [];
  for (const s of lesson.steps) {
    const before = steps.at(-1);
    if (!s.after || watched[s.after]) steps.push(s);
    // someone who stopped on a step that's left out opens the one before it
    else if (before) steps[steps.length - 1] = { ...before, was: [...(before.was ?? []), s.id, ...(s.was ?? [])] };
  }
  return { ...lesson, steps };
}

/** The step to open on: the one they left (an old step's place in the new lesson, for a save from before it was
 *  rewritten), or the first one again after watching to the end. */
export function placeInLesson(t: Technique, lesson: StepLesson, saved: SavedPlace & { learned?: boolean }): number {
  const id = savedStepId(t, saved);
  const last = lesson.steps.length - 1;
  const named = lesson.steps.findIndex((s) => s.id === id);
  const at = named >= 0 ? named : lesson.steps.findIndex((s) => id !== undefined && s.was?.includes(id));
  if (at >= 0) return at === last && saved.learned ? 0 : at;
  const index = saved.watchFrame ?? 0;
  return index > 0 && index < last ? index : 0;
}

export { PART_NAMES, boardOf, notePairs, pushed, whatIf } from './format';
export { picturesOf, type PatternRole, type StepPicture } from './pictures';
export type * from './format';
