// Which lessons are written as steps, and where someone who left off picks up. A lesson listed here plays in the new
// player and has no file in ../watch; every other lesson plays in the old one.
import type { Technique } from '../curriculum';
import { savedStepId, type SavedPlace } from '../saved-place';
import type { StepLesson } from './format';

const loaders: Partial<Record<Technique, () => Promise<{ lesson: StepLesson }>>> = {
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

/** This lesson is written as steps. */
export const hasSteps = (t: Technique): boolean => t in loaders;

/** A lesson's steps, loaded when it's opened; null for one still in the old frames. */
export async function stepLesson(t: Technique): Promise<StepLesson | null> {
  const load = loaders[t];
  return load ? (await load()).lesson : null;
}

/** The lesson as this player sees it: a step about an optional lesson shows only once they've watched that one. */
export const lessonFor = (lesson: StepLesson, watched: { corner: boolean; center: boolean }): StepLesson => ({
  ...lesson,
  steps: lesson.steps.filter((s) => !s.after || watched[s.after]),
});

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

export { boardOf, notePairs, pushed, whatIf } from './format';
export type * from './format';
