// The words Restore uses around a code's progress: what changes (asked first, A9) and what came over (C20).
import type { ProgressSummary } from '../../save';

/** Heard on Today once a code is in. A code with nothing in it says so on screen too, so it doesn't read like it failed (C20). */
export const restoredLine = (got: ProgressSummary): string =>
  got.empty ? 'Restored. That code had no progress in it yet.' : 'Progress restored.';

/** The rows the ask shows (A9): skills learned always, the rest when they change (at most five). */
export function swapRows(here: ProgressSummary, inCode: ProgressSummary): [string, number, number][] {
  const rows: [string, number, number][] = [
    ['Skills mastered', here.learned, inCode.learned],
    ['Skills started', here.started, inCode.started],
    ['Puzzles solved', here.solved, inCode.solved],
    ['Day streak', here.streak, inCode.streak],
    // a puzzle or lesson in progress the restore would replace (Codex R1 #9)
    ['In progress', here.open, inCode.open],
  ];
  return rows.filter(([label, a, b]) => label === 'Skills mastered' || a !== b);
}
