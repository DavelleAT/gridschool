// Spot's times, in words.
import type { SpotRun } from '../../engine';

/** "9 seconds"; from a minute on, "1:09". */
export const secsSay = (n: number): string =>
  n < 60
    ? `${String(n)} ${n === 1 ? 'second' : 'seconds'}`
    : `${String(Math.floor(n / 60))}:${String(n % 60).padStart(2, '0')}`;

/** Does this board have a time? */
export const hasClock = (run: SpotRun): boolean => !!run.t0 || run.stop !== undefined;
