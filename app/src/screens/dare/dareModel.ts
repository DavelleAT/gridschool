// Dares as the screens use them: your own solve of a puzzle, who you're up against, and the words. No React here.
import {
  bestOf,
  canSend,
  fillText,
  playHintCount,
  puzzleCode,
  wholeSecs,
  writeDare,
  type Dare,
  type Outcome,
  type PlayGame,
  type Solve,
} from '../../engine';
import {
  extraName,
  friendSolves,
  localDay,
  ownSolve,
  puzzleKey,
  readExtra,
  readExtraName,
  solveId,
  wasDropped,
  type FriendSolve,
  type OwnSolve,
  type SaveV1,
} from '../../save';
import { fromHref } from '../links';
import { clock, clockWords } from '../play/model';

export const timeOf = (secs: number): string => clock(secs * 1000);
export const timeWords = (secs: number): string => clockWords(secs * 1000);

type Finished = Pick<PlayGame, 'elapsed' | 'fills'> & { data: Pick<PlayGame['data'], 'hints' | 'finished'> };
/** A finished puzzle as your own solve: the time on Solved, and any help that stops a best time as a hint. */
export function solveOf(given: readonly number[], g: Finished): OwnSolve {
  const puzzle = puzzleKey(given),
    when = g.data.finished ?? 0;
  return {
    puzzle,
    id: solveId(puzzle, when),
    secs: wholeSecs(g.elapsed / 1000),
    hints: playHintCount(g) || Number(g.data.hints.length > 0),
    at: fillText(given, g.fills, g.elapsed / 1000),
    when,
  };
}
/** Your first solve of these numbers. One from before solves were kept counts while its finished game is still here. */
export function firstSolve(s: SaveV1, given: readonly number[], day: string | null = null): OwnSolve | undefined {
  const own = ownSolve(s, puzzleKey(given));
  if (own) return own;
  if (wasDropped(s, puzzleKey(given))) return undefined;
  const code = puzzleCode(given.join(''));
  for (const name of [extraName(code, day), code, extraName(code, localDay(new Date()))]) {
    const g = readExtra(s, name)?.game;
    if (g?.data.finished) return solveOf(given, g as unknown as Finished);
  }
  return undefined;
}
/** You've solved this one before, or dropped a try at it: this game can't win or lose, and has no time to send. */
export function isReplay(s: SaveV1, g: PlayGame): boolean {
  const puzzle = puzzleKey(g.given),
    own = ownSolve(s, puzzle);
  return own ? own.when !== g.data.finished : wasDropped(s, puzzle);
}
/** Who this game is against: the friend whose dare was opened last. A level's puzzle is against no one. */
export const rivalOf = (s: SaveV1, g: PlayGame): FriendSolve | undefined =>
  g.extra === undefined || isReplay(s, g) ? undefined : friendSolves(s, puzzleKey(g.given))[0];
/** Of the friends who sent a time for these numbers, the one to beat. */
export const bestFriend = (s: SaveV1, given: readonly number[]): FriendSolve | undefined =>
  given.length ? bestOf(friendSolves(s, puzzleKey(given))) : undefined;
/** Its time can go with it: the first solve, and not days long. */
export const canDare = (s: SaveV1, g: PlayGame): boolean =>
  !!g.data.finished && !isReplay(s, g) && canSend(wholeSecs(g.elapsed / 1000));

/** The day, for the puzzle of a day. */
export const dayOf = (g: Pick<PlayGame, 'extra'>): string | null =>
  g.extra === undefined ? null : (readExtraName(g.extra)?.day ?? null);
/** The address after the page's own. */
export const dareHref = (given: readonly number[], dare: Dare): string => {
  const code = puzzleCode(given.join(''));
  return fromHref(code, writeDare(code, dare));
};
export const linkOf = (given: readonly number[], dare: Dare): string =>
  window.location.origin + window.location.pathname + dareHref(given, dare);

/** The words that go with the link: the sender's own. */
export const dareWords = (s: Solve): string => `Beat my ${timeOf(s.secs)}${s.hints ? ', with a hint' : ''}`;
export const replyWords = (s: Solve): string => `I got ${timeOf(s.secs)}${s.hints ? ', with a hint' : ''}`;
/** "with a hint"; '' without one. */
export const hintWords = ({ hints }: Pick<Solve, 'hints'>): string =>
  hints ? (hints === 1 ? 'with a hint' : `with ${String(hints)} hints`) : '';
/** "used a hint." */
export const hintsUsed = ({ hints }: Pick<Solve, 'hints'>): string =>
  `used ${hints === 1 ? 'a hint' : `${String(hints)} hints`}.`;

/** Two solves side by side: `right` is yours, unless neither is. */
export interface Pair {
  left: Solve;
  right: Solve;
  /** the right one is yours */
  mine: boolean;
}
/** Who that is under their time. */
export const leftName = ({ left, mine }: Pair): string => left.name || (mine ? 'Them' : 'Sender');
export const rightName = ({ right, mine }: Pair): string => (mine ? 'You' : right.name || 'Friend');
/** The ending's title: the name apart, for its own font. `o`: how the right one did. */
export function winWords(pair: Pair, o: Outcome): { name: string; rest: string } {
  if (o === 'tie') return { name: '', rest: 'A tie' };
  if (o === 'none') return { name: '', rest: 'No winner' };
  if (o === 'win') return pair.mine ? { name: '', rest: 'You win' } : { name: rightName(pair), rest: ' wins' };
  return !pair.left.name && pair.mine ? { name: '', rest: 'They win' } : { name: leftName(pair), rest: ' wins' };
}
/** The whole ending, as a screen reader says it. */
export function endWords(pair: Pair, o: Outcome): string {
  const { name, rest } = winWords(pair, o);
  const one = (who: string, s: Solve) => [who, timeWords(s.secs), hintWords(s)].filter(Boolean).join(' ');
  return `${name}${rest}. ${one(rightName(pair), pair.right)}, ${one(leftName(pair), pair.left)}.`;
}
