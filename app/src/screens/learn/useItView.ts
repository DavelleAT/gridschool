// Use it's board and line of words, from what the engine says about the puzzle. The words and the board always go
// together: nothing here decides a hint or what counts.
import {
  APPLY_MAX_MISTAKES,
  bit,
  solveNotesClean,
  useItIntro as introLine,
  useItTidyTip as tidyTip,
  type LessonProgress,
  type Technique,
  type UseItBoard,
} from '../../engine';
import type { BoardProps } from '../../ui/board/Board';
import { apart, sees } from '../../ui/board/boardLogic';
import { moveView, whereView, type HintView } from '../play/hintView';

/** The wrong number just tried: it isn't kept, but it's shown, flipped, for as long as its square is picked and the words
 *  are about it. */
export function triedNumber(s: UseItBoard): { cell: number; digit: number; by: number[] } | null {
  const last = s.wrong?.at(-1);
  const bad = s.msg?.marks.bad;
  if (s.done || s.msg?.tone !== 'try' || last === undefined || bad?.length !== 1 || bad[0] !== s.sel) return null;
  const cell = Math.floor(last / 10),
    digit = last % 10;
  if (cell !== s.sel || s.b[cell]) return null;
  const by = s.b.flatMap((v, i) => (v === digit && sees(i, cell) ? [i] : []));
  return { cell, digit, by: by.sort((x, y) => apart(x, cell) - apart(y, cell)) };
}

/** What a hint, or a word about the notes, marks on the board. */
export function puzzleHint(s: UseItBoard): HintView | null {
  const { msg } = s;
  if (!msg || s.done) return null;
  const M = msg.marks;
  const view: HintView = { awake: [], beams: [], marks: {}, noteMarks: {} };
  const each = (cells: readonly (number | undefined)[] | undefined, mark: 'proof' | 'ring' | 'right') => {
    for (const i of cells ?? []) if (i !== undefined) view.marks[i] = [mark];
  };
  if (msg.did) {
    const { did } = msg;
    if (did.put) {
      each([did.put[0]], 'right');
      return view;
    }
    // the notes are gone; the pattern that took them stays while the words are about it
    const before = [...solveNotesClean(s)];
    for (const [i, d] of did.cut) before[i] = (before[i] ?? 0) | bit(d);
    return { ...moveView(s.b, before, did, { key: did.key }), noteMarks: {} };
  }
  if (s.shown && M.key && M.red)
    return moveView(s.b, solveNotesClean(s), s.shown, { key: s.shown.key, outline: M.outline });
  if (M.outline?.length) return whereView(M.outline);
  if (M.stale) {
    each(M.key, 'proof');
    for (const id of M.stale) {
      const [i = 0, d = 0] = id.split(':').map(Number);
      (view.noteMarks[i] ??= {})[d] = 'cut';
    }
    return view;
  }
  // notes Hint put back
  if (!M.miss) return null;
  each(M.miss, 'ring');
  return view;
}

/** The puzzle's board. */
export function puzzleBoard(s: UseItBoard): Pick<BoardProps, 'values' | 'wrong' | 'clash'> & Partial<HintView> {
  const tried = triedNumber(s);
  return {
    values: tried ? s.b.map((v, i) => (i === tried.cell ? tried.digit : v)) : s.b,
    ...(tried
      ? { wrong: new Set([tried.cell]), clash: tried.by.length ? { at: tried.cell, by: tried.by } : null }
      : {}),
    ...puzzleHint(s),
  };
}

const MAX = String(APPLY_MAX_MISTAKES);

/** The line under the board. */
export function puzzleWords(s: UseItBoard, lessons: Partial<Record<Technique, LessonProgress>>): string {
  const { msg, mistakes } = s;
  const over = mistakes > APPLY_MAX_MISTAKES;
  if (!msg) {
    return over
      ? `More than ${MAX} mistakes, so this one won’t count. You can still finish it.`
      : tidyTip(s, lessons) || introLine(s.t);
  }
  // the first mistake says once what the limit does (R17); the one that passes it says so first (C11)
  if (msg.tone === 'try' && msg.marks.bad && triedNumber(s)) {
    if (mistakes === 1) return `${msg.text} A ${String(APPLY_MAX_MISTAKES + 1)}th mistake and this one won’t count.`;
    if (mistakes === APPLY_MAX_MISTAKES + 1)
      return `That’s ${String(mistakes)} mistakes, so this one won’t count. ${msg.text}`;
  }
  // Where? says what the next step costs (T10: Hint and Where? still count)
  if (s.shown && s.hint === 2 && !s.told && !over) return `${msg.text} If you use Show me, this one won’t count.`;
  return msg.text;
}
