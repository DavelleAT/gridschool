import { ORDER, S } from './curriculum';
import type { Technique } from './curriculum';
import { T, skillName } from './lessons';
import { applyNeed, applySolved, hasApply } from './practice';
import type { LessonProgress } from './practice';
import type { Words } from './question';
import { spotOneDigit } from './spot-stream';
import { selfTidy, useItCreditText } from './use-it';
import type { UseItBoard } from './use-it';
import { numWord } from './words';

// Indexed by the curriculum's Technique IDs.
const lessonName = (t: Technique) => T[t]?.name ?? '';
export function skillRef(t: Technique) {
  const name = lessonName(t);
  return /[A-Z]/.test(name.slice(1)) || !name.includes(' ') ? name : name.toLowerCase();
}

export function useItIntro(t: Technique) {
  if (t === S.NOTES) return 'Write the notes for every marked square, then Check.';
  if (t === S.SCAN) return 'Fill every square by scanning.';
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
/** The mix of skills, when an answer moves its skill up a speed. */
export const spotMovedWords = (t: Technique, lv: 2 | 3): Words => [
  'Right.',
  `You’ll get ${skillRef(t)} at speed ${String(lv)} from now on.`,
];
/** Spot practice for a skill that ends (naked singles): the last board's words. */
export const spotEndWords = (t: Technique): Words => [
  'Right.',
  `You’ll use ${skillRef(t)} in every puzzle, so Spot practice for them ends here.`,
];
