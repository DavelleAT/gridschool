import { ORDER, S } from './curriculum';
import type { Technique } from './curriculum';
import { T, nextLesson, nextToMaster, skillName } from './lessons';
import { MASTERY_PASS, applyNeed, applySolved, firstTime, hasApply, hintOnly } from './practice';
import type { LessonProgress, PracticeRound } from './practice';
import { SPOT_ENOUGH, SPOT_UP, hasSpot } from './spot';
import type { SpotProgress, SpotRun } from './spot';
import { selfTidy, useItCreditText } from './use-it';
import type { UseItBoard } from './use-it';
import { numWord, plural } from './words';

// Indexed by the curriculum's Technique IDs.
const lessonName = (t: Technique) => T[t]?.name ?? '';
export function skillRef(t: Technique) {
  const name = lessonName(t);
  return /[A-Z]/.test(name.slice(1)) || !name.includes(' ') ? name : name.toLowerCase();
}

export function roundSummary(
  round: Pick<PracticeRound, 't' | 'plan' | 'hist' | 'clean' | 'wasMastered'>,
  lesson: LessonProgress,
) {
  const total = round.plan.length;
  const first = firstTime(round);
  // one score line (fix T12): how many right first time, and the pass mark out of the round's total
  const tally = `${first} right first time. Pass is ${String(MASTERY_PASS)} of ${String(total)}`;
  if (round.clean) {
    return {
      tally,
      // "Clean" only for every question right first time (fix T12)
      title: first === total ? 'Clean round!' : 'Round passed!',
      message: lesson.mastered
        ? round.wasMastered
          ? ''
          : 'Skill mastered.'
        : 'It counts toward mastering ' + skillRef(round.t) + '.',
    };
  }
  const message =
    lesson.passed || lesson.mastered
      ? ''
      : hintOnly(round)
        ? 'Questions with a hint don’t count as right first time.'
        : '';
  return { tally, title: 'Round done', message };
}

/** The rule a round is held to: said as a round starts (audit E6) and again at its end when it fell short. */
/** The rule on a round's first question, in its hint line beside Hint (C18): short enough for three lines at 320. */
/** Practice question 1: the round's goal in its top line, so it shows at the start even where the page scrolls
 *  (Codex R3 #3); the hint line beside Hint says the other half */
export const roundGoal = (total: number) => `Get ${String(MASTERY_PASS)} of ${String(total)} right first time`;
export const roundHintRule = 'Hints don’t count.';
export const masteryRule = (total: number) =>
  `Get ${String(MASTERY_PASS)} of ${String(total)} right first time to count it toward mastery. Hinted ones don’t count.`;

export function useItIntro(t: Technique) {
  if (t === S.NOTES) return 'Write the notes for every marked square, then Check.';
  if (t === S.SCAN) return 'Fill every empty square by scanning.';
  if (t === S.NAKED_SINGLE) return 'Solve it with naked singles.';
  if (t === S.HIDDEN_SINGLE) return 'Solve it with hidden singles.';
  if (t === S.ELIM) return 'Solve it by scanning. When a number goes in, erase its notes from every square it sees.';
  if (t === S.TOGETHER) return 'Solve it: singles first, then a pattern.';
  return 'Solve it. You’ll need ' + String(skillName(t, 'article')) + '.';
}

export function useItSubline(
  t: Technique,
  solve: Pick<UseItBoard, 'counted' | 'mistakes' | 'told'>,
  lesson: LessonProgress,
) {
  const credit = useItCreditText(solve);
  if (credit) return credit;
  if (lesson.mastered) return 'Skill mastered.';
  const left = applyNeed(t) - applySolved(t, lesson);
  if (left > 0) return 'Solve ' + numWord(left) + ' more to master ' + skillRef(t) + '.';
  return lesson.passed ? '' : 'Last step: pass a Practice round.';
}

export function useItSolvedSummary(
  t: Technique,
  solve: Pick<UseItBoard, 'counted' | 'mistakes' | 'hints' | 'told'>,
  lesson: LessonProgress,
) {
  const need = applyNeed(t);
  const done = applySolved(t, lesson);
  // the "n of m solved" count is the way to mastering: once mastered it has no job (D11)
  const count = lesson.mastered ? [] : [{ value: `${Math.min(done, need)} of ${need}`, label: 'solved' }];
  return {
    title: 'Solved!',
    message: useItSubline(t, solve, lesson),
    stats: [
      { value: solve.mistakes, label: plural(solve.mistakes, 'mistake') },
      { value: solve.hints, label: plural(solve.hints, 'hint') },
      ...count,
    ],
  };
}

export function useItTidyTip(
  board: Pick<UseItBoard, 't' | 'msg' | 'order'>,
  lessons: Partial<Record<Technique, LessonProgress>>,
) {
  if (board.msg || board.order.length || !selfTidy(board.t) || board.t === S.ELIM) return '';
  const known = ORDER.some((t) => selfTidy(t) && hasApply(t) && applySolved(t, lessons[t] ?? {}) > 0);
  return known
    ? ''
    : 'Notes don’t tidy themselves here: when you place a number, erase its notes from every square it sees.';
}

export function spotStreakLine(run: Pick<SpotRun, 't' | 'lv' | 'up' | 'task'>, progress: SpotProgress) {
  const enough = SPOT_ENOUGH[run.t];
  if (enough) {
    const got = Math.min(progress.got ?? 0, enough);
    const text =
      got >= enough
        ? `${enough} right. Done here.`
        : got
          ? `${got} right. ${enough - got} more and you’re done.`
          : `Get ${enough} right and you’re done here.`;
    return {
      text,
      level: '',
      dots: { on: got, fresh: run.task.counted && run.task.state === 'right' ? got - 1 : -1, total: enough },
    };
  }
  const { streak } = progress;
  const top = progress.level >= 3 && !run.up;
  let text;
  if (run.up) text = `${SPOT_UP} in a row!`;
  else if (top) {
    text = !streak
      ? 'Top speed. Keep spotting.'
      : streak === 1
        ? 'Top speed. 1 right so far.'
        : `Top speed. ${streak} right in a row.`;
  } else {
    const left = SPOT_UP - streak;
    text = !streak
      ? `Get ${SPOT_UP} right in a row to speed up.`
      : `${streak === 1 ? '1 right. ' : `${streak} in a row. `}${left} more to speed up.`;
  }
  const on = run.up ? SPOT_UP : Math.min(streak, SPOT_UP);
  const fresh = run.up || run.task.counted ? on - 1 : -1;
  return { text, level: `Speed ${run.lv}`, dots: top ? null : { on, fresh, total: SPOT_UP } };
}

export function keepStreakLine(streak: number) {
  return streak ? `${streak} in a row` : '';
}

export function spotStreakNote(run: Pick<SpotRun, 't' | 'up' | 'mixed' | 'broke' | 'task'>, progress: SpotProgress) {
  const { task } = run;
  if (task.state === 'open') return '';
  if (run.up && run.mixed) return `${lessonName(run.t)}: up to speed ${run.up}`;
  if (run.broke) return 'Back to 0 in a row.' + (run.mixed ? '' : ` You stay on speed ${progress.level}.`);
  if (task.state === 'right' && !task.counted) {
    return task.hint
      ? 'Boards with a hint don’t count toward this Spot goal.'
      : 'Only first tries count toward this Spot goal.';
  }
  return '';
}

export function masteredSummary(
  t: Technique,
  frames: readonly { cap: string; short?: boolean }[],
  lesson: LessonProgress,
  /** the Practice round that passed: right first time, out of (fix T17; none in a save from before it was kept) */
  pass?: { best: number; of: number },
  spot?: SpotProgress,
  /** which skills are mastered: Next skill passes over them (C13) */
  mastered?: (k: Technique) => boolean,
) {
  const cap = (frames.find((f) => f.short) ?? frames.at(-1))?.cap.replace(/^In short: /, '') ?? '';
  const recap = cap.charAt(0).toUpperCase() + cap.slice(1);
  const got = applySolved(t, lesson);
  const facts: { value: string | number; label: string }[] = [];
  // the round that passed, as the player saw it ("5 of 6"), not the last ten answers (fix T17)
  if (pass) facts.push({ value: `${String(pass.best)} of ${String(pass.of)}`, label: 'Practice passed' });
  if (hasSpot(t) && spot?.fast) facts.push({ value: `${spot.fast}s`, label: 'your best spot' });
  else if (hasSpot(t) && spot?.best) facts.push({ value: `Speed ${spot.best}`, label: 'in Spot practice' });
  if (hasApply(t) && got) facts.push({ value: got, label: plural(got, 'puzzle') + ' solved' });
  const next = mastered ? nextToMaster(t, mastered) : nextLesson(t);
  return {
    title: 'You’ve mastered ' + lessonName(t),
    eyebrow: `Skill ${ORDER.indexOf(t) + 1} of ${ORDER.length}`,
    recap,
    facts,
    next:
      next === t
        ? { label: 'Back to Learn', action: 'learn' }
        : { label: 'Next skill: ' + lessonName(next), action: `lesson:${next}` },
  };
}

export function spotCompletionCopy(t: Technique) {
  return {
    title: 'You’ve got this one',
    // C16 (Review 4): "They leave Keep sharp too" read as garbled
    text: 'You’ll use ' + skillRef(t) + ' in every puzzle, so Spot practice for them ends here.',
  };
}
