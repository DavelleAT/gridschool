// One call per game moment: the sound (if Sound is on) and the haptic (if Haptics is on). Motion is separate
// (the element moves through motion.ts `play`), because it needs the element.
import { buzz, type HapticName } from './haptics';
import { playSound, type SoundName, type SoundOf } from './sound';

/** unit: a right number that finishes a row, column or box. One call per tap, so one haptic per tap.
 *  tap: a square picked (sound only: the squares carry no haptic). best: solved, and faster than ever. */
export type Moment = 'tap' | 'place' | 'right' | 'unit' | 'wrong' | 'solved' | 'best' | 'mastered';

const MAP: Record<Moment, [SoundName, HapticName | null]> = {
  tap: ['tap', null],
  place: ['place', 'tap'],
  right: ['right', 'right'],
  unit: ['unit', 'right'],
  wrong: ['wrong', 'wrong'],
  solved: ['solved', 'solved'],
  best: ['best', 'solved'],
  mastered: ['mastered', 'solved'],
};

// right answers in a row: each moves the chord under Right on; anything wrong or a finished moment starts it over
let run = 0;
export function resetRun(): void {
  run = 0;
}

/** `of`: the number it's about, and a finished row's nine. A number going in has its own note; rubbing one out, or a
 *  round simply ending, has none, so it's a tap. */
export function feedback(moment: Moment, of: Pick<SoundOf, 'n' | 'row'> = {}): void {
  const [s, h] = MAP[moment];
  playSound(s === 'place' && !of.n ? 'tap' : s, { ...of, step: run });
  if (moment === 'right' || moment === 'unit') run++;
  else if (moment !== 'tap' && moment !== 'place') run = 0;
  if (h) buzz(h);
}
