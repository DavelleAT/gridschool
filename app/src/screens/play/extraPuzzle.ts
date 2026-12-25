// Puzzles typed in, sent and of the day, as the screens use them: the ones left open, what they're called, and starting
// one. The record is the save's (save/extraPuzzles.ts); which numbers can be played is the engine's (extra-play.ts).
import { LEVEL_SKILLS, dayPuzzle, levelOfPuzzle, puzzleCode, readExtraGiven, type Board } from '../../engine';
import { extraName, localDay, openExtras, readExtra, type ExtraPuzzle, type SaveV1 } from '../../save';
import { LEVELS } from './model';

export interface ExtraGame extends ExtraPuzzle {
  board: Board;
  solution: Board;
}
const played = (p: ExtraPuzzle | null): ExtraGame | null => {
  const checked = p && readExtraGiven(p.given);
  return checked ? { ...p, board: checked.given, solution: checked.solution } : null;
};
/** The save's puzzle with that name, solved ones too. Null for none, and for one this version can't play. */
export const savedExtra = (s: SaveV1, name: string): ExtraGame | null => played(readExtra(s, name));
/** The ones left open, the one played last first. */
export const openExtraGames = (s: SaveV1): ExtraGame[] => openExtras(s).flatMap((p) => played(p) ?? []);

const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
] as const;
/** "December 24" */
const dateWords = (day: string): string => {
  const [, m, d] = day.split('-').map(Number);
  return `${MONTHS[(m ?? 1) - 1] ?? ''} ${String(d ?? 1)}`.trim();
};
/** What it's called: the day's goes by its date once that day is over. */
export const extraTitle = ({ kind, day }: Pick<ExtraPuzzle, 'kind' | 'day'>, now = new Date()): string =>
  kind === 'own'
    ? 'Your own puzzle'
    : kind === 'sent'
      ? 'Puzzle sent to you'
      : day === null || day === localDay(now)
        ? 'Puzzle of the day'
        : dateWords(day);
/** The same, in a sentence. */
export const extraInText = (p: Pick<ExtraPuzzle, 'kind' | 'day'>, now = new Date()): string => {
  const title = extraTitle(p, now);
  return p.kind === 'own'
    ? 'your own puzzle'
    : p.kind === 'sent'
      ? 'the puzzle sent to you'
      : title === 'Puzzle of the day'
        ? 'the puzzle of the day'
        : `the puzzle of ${title}`;
};

/** Twice a real code (engine/puzzleCode.ts): room for the marks a message leaves after a link. */
const LONGEST = 94;
/**
 * The code in a link, without the marks after it; '' for none, and for one that's far too long. Its length is looked at
 * first: the pattern can take seconds on a very long one.
 */
export const codeInLink = (part = ''): string => (part.length > LONGEST ? '' : part.replace(/[^\w-]+$/, ''));

/** "an Easy puzzle"; null when the coach can't explain all of it. */
export function levelWords(given: Board): string | null {
  const L = levelOfPuzzle(given);
  const level = L === null ? undefined : LEVELS[Math.min(L, LEVEL_SKILLS.length - 1)];
  return level ? `${level.article} ${level.name} puzzle` : null;
}
export const CANT_EXPLAIN = 'The coach can’t explain all of this puzzle.';

// the date picks the puzzle, and its numbers are their own download: asked for once a day
const days = new Map<string, string>();
/** The name of a day's puzzle, once its numbers are here. */
export const dayName = (day: string): string | null => days.get(day) ?? null;
export async function loadDay(day: string): Promise<string> {
  const known = days.get(day);
  if (known) return known;
  const name = extraName(puzzleCode((await dayPuzzle(day)).join('')), day);
  days.set(day, name);
  return name;
}
