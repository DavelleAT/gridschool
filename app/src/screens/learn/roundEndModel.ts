// What Practice's rounds and the level checks show about how it went: the markers over each question, the round end's
// tiles, and a check's skills. Only a question right first time without a hint counts (the engine's firstTime).
import {
  applyNeed,
  applySolved,
  firstTime,
  hasApply,
  hintOnly,
  type DrillQuestion,
  type LessonProgress,
  type PracticeRound,
  type Technique,
} from '../../engine';
import type { StepState } from '../../ui/Progress';
import { isOver } from './askView';

/** mastered: this round mastered the skill. clean: it passed. again: it didn't. sharp: a skill passed before. */
export type RoundEndState = 'mastered' | 'clean' | 'again' | 'sharp';

export interface RoundEnd {
  state: RoundEndState;
  first: number;
  total: number;
  /** One per question in the plan, in order: right first time or not, and the number on it. */
  tiles: { right: boolean; n: number }[];
  /** Use it puzzles still to solve before the skill is mastered. */
  applyLeft: number;
  /** Only its hints kept the round from counting. */
  hinted: boolean;
}

/** The number a question is about: the one it places, else the one it erases when that's a single number; else 0. */
function moveDigit(q: DrillQuestion | undefined): number {
  const m = q?.x.move;
  if (!m) return 0;
  if (m.put) return m.put[1];
  const ds = new Set(m.cut.map((c) => c[1]));
  return ds.size === 1 ? ([...ds][0] ?? 0) : 0;
}

const firstTry = (q: DrillQuestion | undefined): boolean => !!q && !q.retry && firstTime({ hist: [q] }) > 0;

export function roundEnd(
  round: Pick<PracticeRound, 't' | 'plan' | 'hist' | 'clean' | 'wasMastered'>,
  L: LessonProgress,
): RoundEnd {
  const asked = round.plan.map((_, qi) => round.hist.find((q) => q.qi === qi));
  const digits = asked.map(moveDigit);
  // the numbers they were about; where one is about several, all of them show which question it was instead
  const about = digits.every(Boolean);
  const applyLeft = hasApply(round.t) ? Math.max(0, applyNeed(round.t) - applySolved(round.t, L)) : 0;
  const state: RoundEndState = round.clean
    ? round.wasMastered
      ? 'sharp'
      : L.mastered
        ? 'mastered'
        : 'clean'
    : L.passed || L.mastered
      ? 'sharp'
      : 'again';
  return {
    state,
    first: firstTime(round),
    total: round.plan.length,
    tiles: asked.map((q, i) => ({ right: firstTry(q), n: about ? (digits[i] ?? 0) : i + 1 })),
    applyLeft,
    hinted: state === 'again' && hintOnly(round),
  };
}

/** A level check's skills in the order they were asked, and how each of their questions went. "Name the skill" is about
 *  the skill it asked for. */
export function checkedSkills(round: Pick<PracticeRound, 'hist'>): { t: Technique; right: boolean[] }[] {
  const out = new Map<Technique, boolean[]>();
  for (const q of round.hist) {
    const t = q.kind === 'order' ? (q.x.answer ?? q.x.move?.t ?? q.t) : q.t;
    out.set(t, [...(out.get(t) ?? []), firstTry(q)]);
  }
  return [...out].map(([t, right]) => ({ t, right }));
}

/** The markers over a round's questions: filled for right first time without a hint, outlined for the rest. */
export function roundSteps(round: Pick<PracticeRound, 'plan' | 'hist' | 'i' | 'task'>): StepState[] {
  const { task, i } = round;
  const over = !!task && isOver(task);
  const asked = over ? [...round.hist, task] : round.hist;
  return round.plan.map((_, qi) => {
    if (qi > i) return 'later';
    if (qi === i && !over) return 'now';
    return firstTry(asked.find((q) => q.qi === qi)) ? 'done' : 'missed';
  });
}
/** Where you are in a round, in words. */
export const roundCount = (round: Pick<PracticeRound, 'plan' | 'i' | 'task'>): string =>
  `Question ${String(round.i + 1)} of ${String(round.plan.length)}${round.task?.retry ? ', another one like it' : ''}`;
