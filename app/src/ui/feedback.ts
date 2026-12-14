// One call per game moment: the sound (if Sound is on) and the haptic (if Haptics is on). Motion is separate
// (the element moves through motion.ts `play`), because it needs the element.
import { buzz, type HapticName } from './haptics';
import { pip, type PipEvent } from './pip/pipBus';
import { playSound, type SoundName } from './sound';

/** unit: a right number that finishes a row, column or box. One call per tap, so one haptic per tap. */
export type Moment = 'place' | 'right' | 'unit' | 'wrong' | 'solved' | 'mastered';

const MAP: Record<Moment, [SoundName, HapticName]> = {
  place: ['place', 'tap'],
  right: ['right', 'right'],
  unit: ['right', 'right'],
  wrong: ['wrong', 'wrong'],
  solved: ['solved', 'solved'],
  mastered: ['mastered', 'solved'],
};

const PIP: Partial<Record<Moment, PipEvent>> = {
  right: 'right',
  unit: 'unit',
  wrong: 'wrong',
  solved: 'solved',
  mastered: 'solved',
};

export function feedback(moment: Moment): void {
  const p = PIP[moment];
  if (p) pip.react(p);
  const [s, h] = MAP[moment];
  playSound(s);
  buzz(h);
}
