// A finished Practice round for the round-end tests: Hidden singles, six questions answered as `kinds` says.
import {
  S,
  buildDrillTask,
  savePractice,
  startPractice,
  type DrillKind,
  type DrillQuestion,
  type Technique,
} from '../src/engine';

export type Kind = 'first' | 'later' | 'hint';

export function finishedRound(kinds: Kind[], wasMastered = false) {
  const base = startPractice(S.HIDDEN_SINGLE, 1000).round;
  const task = base.task;
  if (!task) throw new Error('no question dealt');
  const hist: DrillQuestion[] = [];
  kinds.forEach((k, qi) => {
    const q = { ...task, qi };
    if (k === 'first') hist.push({ ...q, state: 'right', tries: 0, hint: 0 });
    if (k === 'hint') hist.push({ ...q, state: 'right', tries: 0, hint: 1 });
    if (k === 'later') {
      hist.push({ ...q, state: 'wrong', tries: 1, hint: 0 });
      hist.push({ ...q, state: 'right', tries: 0, hint: 0, retry: true });
    }
  });
  const firstN = kinds.filter((k) => k === 'first').length;
  const clean = firstN >= 5 && !kinds.includes('hint');
  const plan = base.plan.slice(0, kinds.length);
  return savePractice({ ...base, plan, i: plan.length, task: null, hist, view: null, clean, wasMastered });
}

/** A Practice round on its first question, of the kind asked for (the layout tests deal each kind on purpose). */
export function roundOn(t: Technique, kind: DrillKind, idx = 0) {
  const base = startPractice(t, 1000).round;
  return savePractice({ ...base, task: buildDrillTask(t, kind, 'drill', idx, 0) });
}
