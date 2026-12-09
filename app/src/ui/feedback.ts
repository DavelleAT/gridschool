// One call per game moment: the sound (if Sound is on) and the haptic (if Haptics is on). Motion is separate
// (the element moves through motion.ts `play`), because it needs the element.
import { buzz, type HapticName } from './haptics';
import { playSound, type SoundName } from './sound';

export type Moment = 'place' | 'right' | 'wrong' | 'solved' | 'mastered';

const MAP: Record<Moment, [SoundName, HapticName]> = {
  place: ['place', 'tap'],
  right: ['right', 'right'],
  wrong: ['wrong', 'wrong'],
  solved: ['solved', 'solved'],
  mastered: ['mastered', 'solved'],
};

export function feedback(moment: Moment): void {
  const [s, h] = MAP[moment];
  playSound(s);
  buzz(h);
}
