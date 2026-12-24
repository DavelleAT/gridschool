// Remembering a lesson's place: the step's id, and its number (only if it isn't the first). Reaching the last step the
// first time marks Watch done and counts as the day's practice.
import { markPractice, useSave, useSaveActions } from '../../save';
import type { Technique } from '../../engine';
import { changeLesson, lessonOf } from './model';

export function useWatchPlace(t: Technique, readOnly: boolean) {
  const learned = useSave((s) => !!lessonOf(s, t).learned);
  const { update } = useSaveActions();
  return (id: string, at: number, last: boolean) => {
    if (readOnly) return;
    update(
      changeLesson(t, (L) => {
        if (L.watchStep === id && (L.watchFrame ?? 0) === at && (!last || L.learned)) return L;
        const next = { ...L, watchStep: id };
        if (at) next.watchFrame = at;
        else delete next.watchFrame;
        if (last) next.learned = true;
        return next;
      }),
    );
    if (last && !learned) update(markPractice('lesson', false));
  };
}
