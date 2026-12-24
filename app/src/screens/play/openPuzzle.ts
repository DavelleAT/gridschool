// A puzzle as Today and Play's first page show it: how much of it is done, and a new one's first numbers. Its numbers
// arrive a moment after the page (the puzzles are their own download), so everything here can be missing at first.
import { useEffect, useState } from 'react';
import { playPuzzle } from '../../engine';
import { readPlayGame, useSave } from '../../save';
import { percentDone } from './model';

/** The first numbers of puzzle n at a difficulty; null until they're here, or when they can't be fetched. */
export function useGiven(L: number, n: number): readonly number[] | null {
  const key = `${String(L)}:${String(n)}`;
  const [got, setGot] = useState<{ key: string; given: readonly number[] } | null>(null);
  useEffect(() => {
    if (n < 0) return;
    let live = true;
    void playPuzzle(L, n).then(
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
  }, [L, n, key]);
  return got?.key === key ? got.given : null;
}

export interface OpenPuzzle {
  board: readonly number[];
  /** null until its first numbers are here */
  given: readonly number[] | null;
  /** "40% done"; '' until its first numbers are here */
  done: string;
  /** ms played */
  elapsed: number;
}
/** The puzzle left open at a difficulty; null when there's none. */
export function useOpenPuzzle(L: number): OpenPuzzle | null {
  const save = useSave((s) => s);
  const g = readPlayGame(save, L);
  const open = !!g && !g.data.finished;
  const given = useGiven(L, open ? (save.play.cur[L] ?? -1) : -1);
  if (!g || !open) return null;
  return {
    board: g.data.b,
    given,
    done: given ? `${String(percentDone(g.data.b, given))}% done` : '',
    elapsed: g.elapsed,
  };
}
