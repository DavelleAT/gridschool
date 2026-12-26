// A puzzle as Today and Play's first page show it: how much of it is done, and a new one's first numbers. Its numbers
// arrive a moment after the page (the puzzles are their own download), so everything here can be missing at first.
import { useEffect, useState } from 'react';
import { playPuzzle, type PlayGame } from '../../engine';
import {
  quitExtra,
  quitLevel,
  quitSkill,
  readExtra,
  readPlayGame,
  setExtraPlaying,
  useSave,
  useSaveActions,
  type Recipe,
  type SaveV1,
} from '../../save';
import { navigate } from '../../shell/router';
import { nameInText, nameOf } from '../learn/model';
import { extraInText, extraTitle, savedExtra } from './extraPuzzle';
import { openPuzzle } from './intent';
import { chooseLevel, doneWords, hasYours, levelName, type LevelIndex } from './model';
import { chooseSkill, openSkill } from './skillPuzzle';

/** A puzzle typed in, sent or a day's, by its name in the save. */
export interface ExtraPlace {
  x: string;
}
/** Where a puzzle can be left open: one at each level, one for a skill, and each one that came from elsewhere. */
export type Place = LevelIndex | 'skill' | ExtraPlace;
export const isExtra = (at: Place): at is ExtraPlace => typeof at === 'object';
export const placeKey = (at: Place): string => (isExtra(at) ? at.x : String(at));

/** What a puzzle left open is called: its level, the skill it's for, or where it came from. */
export function nameOfPlace(s: SaveV1, at: Place): string {
  if (isExtra(at)) {
    const p = savedExtra(s, at.x);
    return p ? extraTitle(p) : '';
  }
  if (at !== 'skill') return levelName(at);
  const t = openSkill(s)?.t;
  return t === undefined ? '' : nameOf(t);
}

/** The same, in a sentence: "the Easy puzzle", "your own puzzle". */
export function placeInText(s: SaveV1, at: Place): string {
  if (isExtra(at)) {
    const p = savedExtra(s, at.x);
    return p ? extraInText(p) : '';
  }
  if (at !== 'skill') return `the ${levelName(at)} puzzle`;
  const t = openSkill(s)?.t;
  return t === undefined ? '' : `the ${nameInText(t)} puzzle`;
}
/** Where a game is kept. */
export const placeIn = (g: Pick<PlayGame, 'L' | 'skill' | 'extra'>): Place =>
  g.extra !== undefined ? { x: g.extra } : g.skill !== undefined ? 'skill' : (g.L as LevelIndex);
/** The change that quits the puzzle that's in a place in this save, and no other that takes its place: not even the same
 *  one sent again, or played since. `given`: its first numbers. */
export function quitPlace(s: SaveV1, at: Place, given: readonly number[] | null): Recipe {
  if (at === 'skill') return quitSkill(openSkill(s)?.text ?? '');
  if (!isExtra(at)) return quitLevel(at, s.play.cur[at] ?? -1, given);
  const played = readExtra(s, at.x)?.at,
    quit = quitExtra(at.x, Date.now());
  return (x) => (readExtra(x, at.x)?.at === played ? quit(x) : x);
}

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
  /** "40% done" or "Board full"; '' with nothing in it yet, and until its first numbers are here */
  done: string;
  /** ms played */
  elapsed: number;
  /** quitting it would lose something: it asks first */
  yours: boolean;
}
/** The puzzle left open in a place; null when there's none. */
export function useOpenPuzzle(at: Place): OpenPuzzle | null {
  const save = useSave((s) => s);
  const L = typeof at === 'number' ? at : 0;
  const g = typeof at === 'number' ? readPlayGame(save, L) : null;
  const open = !!g && !g.data.finished;
  const given = useGiven(L, open ? (save.play.cur[L] ?? -1) : -1, g?.data.b);
  if (typeof at !== 'number') {
    const p = isExtra(at) ? savedExtra(save, at.x) : openSkill(save);
    if (!p) return null;
    const first = 'board' in p ? p.board : p.given;
    const board = p.game?.data.b ?? first;
    return {
      board,
      given: first,
      done: doneWords(board, first),
      elapsed: p.game?.elapsed ?? 0,
      yours: !!p.game && hasYours(p.game.data, first),
    };
  }
  if (!g || !open) return null;
  return {
    board: g.data.b,
    given,
    done: given ? doneWords(g.data.b, given) : '',
    elapsed: g.elapsed,
    yours: hasYours(g.data, given),
  };
}

/** Opens the puzzle in a place with its clock running, once `change` is saved: by default, it's the one played last. */
export function useOpen(): (at: Place, change?: Recipe) => boolean {
  const { update } = useSaveActions();
  return (at, change = isExtra(at) ? setExtraPlaying(at.x) : at === 'skill' ? chooseSkill : chooseLevel(at)) => {
    if (!update(change)) return false;
    openPuzzle('resume');
    if (isExtra(at)) navigate('play', 'x', at.x);
    else navigate('play', at === 'skill' ? 'skill' : 'game');
    return true;
  };
}
