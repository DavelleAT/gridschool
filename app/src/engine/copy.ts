import { ORDER, S } from './curriculum';
import type { Technique } from './curriculum';
import { T, nextLesson, nextToMaster, skillName } from './lessons';
import { applyNeed, applySolved, hasApply } from './practice';
import type { LessonProgress } from './practice';
import type { Words } from './question';
import { hasSpot } from './spot';
import type { SpotProgress } from './spot';
import { spotOneDigit } from './spot-stream';
import { selfTidy, useItCreditText } from './use-it';
import type { UseItBoard } from './use-it';
import { numWord, plural } from './words';

// Indexed by the curriculum's Technique IDs.
const lessonName = (t: Technique) => T[t]?.name ?? '';
export function skillRef(t: Technique) {
  const name = lessonName(t);
  return /[A-Z]/.test(name.slice(1)) || !name.includes(' ') ? name : name.toLowerCase();
}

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

/** The next speed's words, over the board you just solved. */
export const spotUpWords = (t: Technique, lv: 2 | 3): Words => [
  `Speed ${String(lv)}`,
  lv === 3
    ? 'These boards are from earlier in the game, so they have more notes.'
    : spotOneDigit(t)
      ? 'Now you see every number’s notes.'
      : 'These boards are from the middle of the game, so they have more notes.',
];
/** Spot practice for a skill that ends (naked singles): the last board's words. */
export const spotEndWords = (t: Technique): Words => [
  'Right.',
  `You’ll use ${skillRef(t)} in every puzzle, so Spot practice for them ends here.`,
];

export function masteredSummary(
  t: Technique,
  lesson: LessonProgress,
  /** the Practice round that passed: right first time, out of (fix T17; none in a save from before it was kept) */
  pass?: { best: number; of: number },
  spot?: SpotProgress,
  /** which skills are mastered: Next skill passes over them (C13) */
  mastered?: (k: Technique) => boolean,
) {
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
    facts,
    next:
      next === t
        ? { label: 'Back to Learn', action: 'learn' }
        : { label: 'Next skill: ' + lessonName(next), action: `lesson:${next}` },
  };
}
