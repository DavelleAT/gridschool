import type { LessonProgress } from '../../save';

/** A lesson nobody has opened (the save's freshLesson; every lesson exists in a real save). */
export const freshLessonFor = (): LessonProgress => ({
  stage: 'learn',
  step: 0,
  attempts: [],
  mastered: false,
  applied: false,
  passed: false,
  seen: false,
  recent: [],
});
