// Someone new, whose first visit is one puzzle from a friend: how far they got with it, for Welcome to go on from. The
// save knows a puzzle that's been started; a link closed before that is only remembered while the page is open.
import type { Board } from '../engine';
import { extraPlaying, type ExtraKind, type FriendSolve, type SaveV1 } from '../save';
import { savedExtra } from './play/extraPuzzle';

export interface Link {
  /** the puzzle's name in the save */
  name: string;
  kind: ExtraKind;
  given: Board;
  /** who sent it, '' when it doesn't say */
  by: string;
  /** the time to beat */
  friend: FriendSolve | null;
}
export interface Visit {
  stage: 'solved' | 'half' | 'closed';
  name: string;
  given: Board;
  b: Board;
  /** the last square filled, -1 for none */
  last: number;
  /** solved with no help at all */
  alone: boolean;
  /** closed: to start it after all */
  link: Link | null;
}
let closed: Link | null = null;
/** A link was closed, or (null) its puzzle was started. */
export const setClosedLink = (link: Link | null): void => {
  closed = link;
};

/** Null once they've come in, and for anyone who didn't come by a link. */
export function visitOf(s: SaveV1): Visit | null {
  if (s.app.welcomed) return null;
  if (closed) {
    const { name, given } = closed;
    return { stage: 'closed', name, given, b: given, last: -1, alone: false, link: closed };
  }
  const name = extraPlaying(s);
  const p = name === null ? null : savedExtra(s, name);
  if (!p) return null;
  const done = !!p.game?.data.finished;
  return {
    stage: done ? 'solved' : 'half',
    name: p.name,
    given: p.board,
    b: p.game?.data.b ?? p.board,
    last: p.game?.data.last?.cell ?? -1,
    alone: done && !p.game?.data.hints.length,
    link: null,
  };
}
