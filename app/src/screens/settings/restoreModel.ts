// The words Restore uses around a code's progress: what changes (asked first, A9) and what came over (C20).
import type { ProgressSummary } from '../../save';

const plural = (n: number, one: string, many: string): string => String(n) + ' ' + (n === 1 ? one : many);

/** What came over, in plain words (C20): never a row of zeros that reads like it failed. */
export function restoredLine(got: ProgressSummary): string {
  if (got.started)
    return (
      plural(got.started, 'skill', 'skills') +
      ' started, ' +
      (got.learned ? String(got.learned) + ' learned.' : 'none learned yet.')
    );
  if (got.solved || got.streak) return 'Everything from your code is here.';
  return 'This code has no progress in it yet.';
}

/** The rows the ask shows (A9): skills learned always, the rest when they change. */
export function swapRows(here: ProgressSummary, inCode: ProgressSummary): [string, number, number][] {
  const rows: [string, number, number][] = [
    ['Skills learned', here.learned, inCode.learned],
    ['Skills started', here.started, inCode.started],
    ['Puzzles solved', here.solved, inCode.solved],
    ['Day streak', here.streak, inCode.streak],
  ];
  return rows.filter(([label, a, b]) => label === 'Skills learned' || a !== b);
}
