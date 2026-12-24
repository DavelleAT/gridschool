// A question as it's asked: Name the skill comes with its four skills, picked from the ones you've met. They're saved
// with the question's first answer or hint, and until then the same question picks the same four.
import { useMemo } from 'react';
import { MAIN, keptChoices, type Question } from '../../engine';
import { getSaveStore } from '../../save';
import { lessonOf, lessonStarted } from './model';

export function useAsked<Q extends Question>(task: Q | null, salt: string): Q | null {
  return useMemo(() => {
    if (task?.kind !== 'order') return task;
    const s = getSaveStore().get();
    const met = new Set(MAIN.filter((t) => lessonStarted(lessonOf(s, t))));
    return { ...task, skills: keptChoices(task, met, salt) };
  }, [task, salt]);
}
