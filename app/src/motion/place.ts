// Where a screen opens from: a puzzle from its small board on Play, a lesson from its tile on Learn; and which motion a
// change of address asks for.
import type { Route, ScreenId } from '../shell/router';

export type Kind = 'tabs' | 'fade' | 'open' | 'close' | 'learn' | 'path' | 'mastered' | 'today';

export const TABS: readonly ScreenId[] = ['today', 'learn', 'play'];
export const isTab = (r: Route): boolean => TABS.includes(r.screen) && !r.rest.length;

const isPuzzle = ({ screen, rest: [what, name] }: Route): boolean =>
  screen === 'play' && (what === 'game' || what === 'skill' || (what === 'x' && !!name));
/** Its data-place on Play (openPuzzle.ts, placeKey). `level`: the one being played, which the address doesn't say. */
export function placeOf(r: Route, level: number): string | null {
  if (!isPuzzle(r)) return null;
  const [what, name = ''] = r.rest;
  return what === 'x' ? name : what === 'skill' ? 'skill' : String(level);
}
/** The data-tile on Learn of a lesson or a level's check; null for any other address. */
export function tileOf({ screen, rest: [id, which = ''] }: Route): string | null {
  if (screen !== 'learn' || !id) return null;
  return id === 'checkpoint' ? checkTile(which) : id;
}
export const checkTile = (id: string): string => `check-${id}`;

/** null: nothing plays. `wide`: rows would have a long way to go. `solved`: the puzzle being left is on its ending. */
export function kindOf(from: Route, to: Route, { wide, solved }: { wide: boolean; solved: boolean }): Kind | null {
  if (isTab(from) && isTab(to)) return wide ? 'fade' : 'tabs';
  if (isPuzzle(to)) return isPuzzle(from) ? 'fade' : 'open';
  if (isPuzzle(from) && to.screen === 'play') return 'close';
  if (isPuzzle(from) && to.screen === 'today' && solved) return 'today';
  const was = tileOf(from),
    now = tileOf(to);
  // a lesson's steps change as they always did, but for the last
  if (was !== null && was === now) return to.rest[1] === 'mastered' ? 'mastered' : null;
  if (now !== null) return was === null ? 'learn' : 'fade';
  if (was !== null && to.screen === 'learn') return 'path';
  return from.screen === to.screen ? null : 'fade';
}
