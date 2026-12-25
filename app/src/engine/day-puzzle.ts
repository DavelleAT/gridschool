// The puzzle of the day. The date picks it, so everyone gets the same one with nothing to ask a server: Easy on weekdays,
// Medium at the weekend. The puzzles are their own download (day-puzzles.ts), and none comes back until all the others of
// its kind have been; then it's turned and renumbered another way.
import { readBoard } from './position';
import { spotSeed, symBoard, symmetry } from './spot-stream';
import type { Board } from './types';

/** Its place in its list: weekdays and weekend days are counted apart, from Monday 1/1/2024. */
export function dayPlace(day: string): { weekend: boolean; n: number } {
  const [y = 0, m = 1, d = 1] = day.split('-').map(Number);
  const since = Math.round((Date.UTC(y, m - 1, d) - Date.UTC(2024, 0, 1)) / 86_400_000);
  const week = Math.floor(since / 7),
    at = since - week * 7;
  return at > 4 ? { weekend: true, n: week * 2 + at - 5 } : { weekend: false, n: week * 5 + at };
}

/** The first numbers of a day's puzzle. `day` is the player's own date, 'YYYY-MM-DD'. */
export async function dayPuzzle(day: string): Promise<Board> {
  const { EASY_DAYS, MEDIUM_DAYS } = await import('./day-puzzles');
  const { weekend, n } = dayPlace(day);
  const list = weekend ? MEDIUM_DAYS : EASY_DAYS;
  const text = list[((n % list.length) + list.length) % list.length];
  if (!text) throw new RangeError('No puzzle for this day');
  return symBoard(symmetry(spotSeed(weekend ? 2 : 1, n + 1, 6151)), readBoard(text), []).b;
}
