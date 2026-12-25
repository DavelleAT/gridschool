// The questions of "What do you see?", how large its words can be, and its way out.
import type { Words } from '../../engine';
import { closeTo } from '../../shell/router';

/** The first board says what to do; from then on it only asks. */
export const FIRST: Words = ['Cross out a note that can’t be right.'];
export const ASK: Words = ['What do you see?'];
export const NEXT: Words = ['And now?'];
export const OPENED: Words = ['That opened it.'];
/** The large ones. */
export const ASKED: readonly Words[] = [FIRST, ASK, NEXT, OPENED];

export const SEE_LEAST_SIZE = 21;
/** The most, in px: as wide as the green area they're in, so a headline never breaks into more than three lines. */
export const sizeMost = (): number => {
  const area = document.querySelector('.see .teach-say');
  return Math.max(SEE_LEAST_SIZE, Math.min(56, (area?.clientWidth ?? 0) * 0.0895));
};
/** For useFitWords. */
export const seeSizes = () => [SEE_LEAST_SIZE, sizeMost()] as const;

export const toToday = {
  label: 'Back to Today',
  onClick: () => {
    closeTo('today');
  },
};
