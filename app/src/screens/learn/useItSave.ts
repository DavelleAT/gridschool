// How a Use it board is kept between visits (the screen's part; the engine's saveUseIt/startUseIt do the rest):
// - Notes on (erasing notes) is kept with the board (audit A11);
// - a solved board is kept, with its result, until Next puzzle or Start over (audit A5), so a reload shows the
//   same Solved card instead of a new puzzle;
// - placing a digit, a counted wrong digit or the coach's Do it counts as practice for the day (audit A10).
import {
  APPLY_MAX_MISTAKES,
  applyIndex,
  applyIsSolved,
  applySessionKey,
  changedUseIt,
  nextApplyIndex,
  pool,
  saveUseIt,
  startUseIt,
  type SavedUseIt,
  type Technique,
  type UseItBoard,
  type UseItSession,
} from '../../engine';
import type { LessonProgress, Recipe, SaveV1 } from '../../save';
import { changeLesson, lessonOf, setSession } from './model';

export type KeptUseIt = SavedUseIt & { mode?: 'erase'; done?: true };

/** What goes into learn.sessions for this puzzle (undefined drops it). */
export function keepUseIt(s: UseItSession): KeptUseIt | undefined {
  if ('empty' in s) return undefined;
  if ('multi' in s) return saveUseIt(s) ?? undefined;
  if (s.done)
    return {
      b: s.b.join(''),
      m: [],
      order: s.order.slice(-81),
      mistakes: s.mistakes,
      hints: s.hints,
      hint: 0,
      ...(s.told ? { told: true as const } : {}),
      done: true,
    };
  const saved = saveUseIt(s);
  if (!saved) return undefined;
  return s.mode === 'erase' ? { ...saved, mode: 'erase' } : saved;
}

/** The puzzle as kept: a solved one comes back solved (with whether it counted), Notes mode comes back on. */
export function restoreUseIt(t: Technique, idx: number, kept: KeptUseIt | undefined): UseItSession {
  const s = startUseIt(t, idx, kept);
  if ('empty' in s || 'multi' in s || !kept || !('b' in kept)) return s;
  if (kept.done && !s.b.includes(0)) {
    const board: UseItBoard = { ...s, done: true, sel: -1, msg: null, shown: null, hint: 0 };
    board.counted = board.mistakes <= APPLY_MAX_MISTAKES && !board.told;
    return board;
  }
  if (kept.mode === 'erase' && s.mode !== 'erase') return { ...s, mode: 'erase' };
  return s;
}

export const isKeptResult = (kept: unknown): boolean =>
  !!kept && typeof kept === 'object' && (kept as { done?: unknown }).done === true;

/**
 * The puzzle Use it opens on: the one saved as open, or (as enterStage does) the next unsolved one once the open
 * one is solved, unless its Solved card is still kept (then that card shows again).
 */
export function openUseItIndex(t: Technique, L: LessonProgress, keptOf: (idx: number) => unknown): number {
  const ps = pool(t, 'apply');
  const k = applyIndex(t, L);
  const open = ps[k];
  if (isKeptResult(keptOf(k))) return k;
  if (ps.length > 1 && open && applyIsSolved(L, open) && ps.some((p) => !applyIsSolved(L, p)))
    return nextApplyIndex(t, L, 'unsolved');
  return k;
}

/** Has anything been done on this puzzle since it was dealt? */
function isBegun(s: UseItSession): boolean {
  if ('empty' in s) return false;
  if ('multi' in s)
    return !!s.told || !!s.multi.hints || Object.values(s.multi.notesBy ?? {}).some((ns) => ns.size > 0);
  return !s.done && changedUseIt(s);
}

/** The puzzle a mastered skill's Use it opens on: one left half finished (the last one opened, if there are several),
 *  else the first one not solved yet. None once they're all solved. */
export function leftUseIt(s: SaveV1, t: Technique): number | undefined {
  const L = lessonOf(s, t);
  const left = pool(t, 'apply').flatMap((p, i) => (applyIsSolved(L, p) ? [] : [{ i, key: applySessionKey(t, p) }]));
  const begun = left.filter(({ i, key }) => {
    const kept = s.learn.sessions[key] as KeptUseIt | undefined;
    return !!kept && isBegun(restoreUseIt(t, i, kept));
  });
  return (begun.find(({ i }) => i === applyIndex(t, L)) ?? begun[0] ?? left[0])?.i;
}

/** Makes that puzzle the open one. A solved board still kept for a reload, there or where Use it was, is let go: it would
 *  show in its place. */
export const openLeftUseIt =
  (t: Technique): Recipe =>
  (s) => {
    const to = leftUseIt(s, t);
    if (to === undefined) return s;
    let next = s;
    for (const k of [applyIndex(t, lessonOf(s, t)), to]) {
      const p = pool(t, 'apply')[k];
      const key = p ? applySessionKey(t, p) : '';
      if (isKeptResult(next.learn.sessions[key])) next = setSession(key, undefined)(next);
    }
    return changeLesson(t, (L) => (L.applyIdx === to ? L : { ...L, applyIdx: to }))(next);
  };

/** A move that counts as practice for the day: a digit placed (by you or Do it) or a counted wrong digit. */
export const practicedMove = (before: UseItBoard, after: UseItBoard): boolean =>
  after.order.length > before.order.length || after.mistakes > before.mistakes;

/**
 * Undo or Redo to an earlier or later board. The board's squares and notes travel; what belongs to the attempt
 * stays: mistakes, wrong numbers tried, hints, and whether Show me or Do it was used (fix review2 #1).
 */
export function travelUseIt(now: UseItBoard, to: UseItBoard): UseItBoard {
  return {
    ...to,
    mistakes: now.mistakes,
    ...(now.wrong ? { wrong: now.wrong } : {}),
    hints: now.hints,
    hint: 0,
    msg: null,
    shown: null,
    ...(now.told || to.told ? { told: true } : {}),
    ...(now.counted === undefined ? {} : { counted: now.counted }),
    mode: now.mode,
    placed: -1,
  };
}
