// A puzzle as Today and Play's first page show it: how much of it is done, and a new one's first numbers. Its numbers
// arrive a moment after the page (the puzzles are their own download), so everything here can be missing at first.
import { useEffect, useState } from 'react';
import { playPuzzle } from '../../engine';
import { readPlayGame, skillPlaying, useSave, useSaveActions, type Recipe } from '../../save';
import { navigate } from '../../shell/router';
import { openPuzzle } from './intent';
import { chooseLevel, doneWords, type LevelIndex } from './model';
import { openSkill } from './skillPuzzle';

/** Where a puzzle can be left open: one at each level, and one for a skill. */
export type Place = LevelIndex | 'skill';

/**
 * The first numbers of puzzle n at a difficulty; null until they're here, or when they can't be fetched. `board`: the
 * saved game's, for one left open (playPuzzle).
 */
export function useGiven(L: number, n: number, board?: readonly number[]): readonly number[] | null {
  const key = `${String(L)}:${String(n)}`;
  const text = board?.join('') ?? '';
  const [got, setGot] = useState<{ key: string; given: readonly number[] } | null>(null);
  useEffect(() => {
    if (n < 0) return;
    let live = true;
    void playPuzzle(L, n, text ? Array.from(text, Number) : undefined).then(
      (p) => {
        if (live) setGot({ key, given: p.given });
      },
      () => {
        /* the page does without them; opening the puzzle offers to try again */
      },
    );
    return () => {
      live = false;
    };
  }, [L, n, key, text]);
  return got?.key === key ? got.given : null;
}

export interface OpenPuzzle {
  board: readonly number[];
  /** null until its first numbers are here */
  given: readonly number[] | null;
  /** "40% done" or "Board full"; '' until its first numbers are here */
  done: string;
  /** ms played */
  elapsed: number;
}
/** The puzzle left open in a place; null when there's none. */
export function useOpenPuzzle(at: Place): OpenPuzzle | null {
  const save = useSave((s) => s);
  const L = at === 'skill' ? 0 : at;
  const g = at === 'skill' ? null : readPlayGame(save, L);
  const open = !!g && !g.data.finished;
  const given = useGiven(L, open ? (save.play.cur[L] ?? -1) : -1, g?.data.b);
  if (at === 'skill') {
    const p = openSkill(save);
    if (!p) return null;
    const board = p.game?.data.b ?? p.given;
    return { board, given: p.given, done: doneWords(board, p.given), elapsed: p.game?.elapsed ?? 0 };
  }
  if (!g || !open) return null;
  return {
    board: g.data.b,
    given,
    done: given ? doneWords(g.data.b, given) : '',
    elapsed: g.elapsed,
  };
}

/** Opens the puzzle in a place with its clock running, once `change` is saved: by default, it's the one played last. */
export function useOpen(): (at: Place, change?: Recipe) => boolean {
  const { update } = useSaveActions();
  return (at, change = at === 'skill' ? skillPlaying(true) : chooseLevel(at)) => {
    if (!update(change)) return false;
    openPuzzle('resume');
    navigate('play', at === 'skill' ? 'skill' : 'game');
    return true;
  };
}
