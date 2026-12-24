import { AREA_SINGLES, S, applyTools, logicOrder, rank } from './curriculum';
import { IDS, skillName } from './lessons';
import { APPLY_DONE_LIMIT, applyIsSolved, applyKey, checkMastered, newTask, submitQuestion } from './practice';
import { pool } from './catalog';
import { blockersOf, emptyNotes, isBoardText, readBoard } from './position';
import {
  bit,
  maskOf,
  canProveErase,
  candidates,
  cells,
  decodeNotes,
  encodeNotes,
  movesFor,
  peers,
  solutions,
  units,
  values,
} from './solver';
import { maxHint, notesMultiTarget } from './hints';
import { aN, list, setWords, sharedKind, unitKind, unitsOfCell } from './words';
import { areaList, facts } from './facts';
/* eslint-disable @typescript-eslint/no-non-null-assertion, @typescript-eslint/restrict-plus-operands -- Solve state comes from a vetted catalog puzzle. */
import type { Technique } from './curriculum';
import type { Facts } from './facts';
import type { FeedbackMarks, Position, Question } from './question';
import type { LessonProgress } from './practice';
import type { Board, CellDigit, Move, NoteDelta, Notes, Puzzle } from './types';

export interface SolveMessage {
  tone: '' | 'try';
  text: string;
  marks: FeedbackMarks;
  /** Do it made this move: its pattern stays up while the words about it do */
  did?: Move;
}
export interface UseItBoard {
  t: Technique;
  idx: number;
  p: Puzzle;
  key: string;
  b: Board;
  m: Notes;
  given: Board;
  sol: Board;
  sel: number;
  mode: 'place' | 'erase';
  msg: SolveMessage | null;
  hint: number;
  hints: number;
  shown: Move | null;
  mistakes: number;
  /** Show me or Do it was used: the solve doesn't count (fix T10, owner: Hint and Where? still count) */
  told?: boolean;
  /** wrong digits tried, as cell * 10 + digit: the same wrong digit in the same square counts once (fix T11) */
  wrong?: number[];
  /**
   * Notes a move ruled out before they were erased, by square: they stay ruled out, as Play's removed notes do. Later
   * moves can break the pattern up (a naked pair whose square is filled), so the board alone can't always show it again.
   */
  ruled?: Notes;
  done: boolean;
  counted?: boolean;
  placed: number;
  order: number[];
  nudged: Set<number>;
}
export interface UseItNotes {
  t: typeof S.NOTES;
  idx: number;
  p: Puzzle;
  key: string;
  multi: Question;
  /** Do it filled a square's notes: the box can still be finished, but it doesn't count (A6, as Show me in a board) */
  told?: boolean;
}
export type UseItSession = UseItBoard | UseItNotes | { t: Technique; empty: true };
export type SavedUseIt =
  | {
      b: string;
      m: NoteDelta[];
      order: number[];
      mistakes: number;
      hints: number;
      hint: number;
      told?: true;
      wrong?: number[];
      ruled?: NoteDelta[];
    }
  | { cell: number; hints: number; hint: number; notesBy: Record<number, number>; told?: true };

export const APPLY_MAX_MISTAKES = 3;
export const applySessionKey = (t: Technique, p: Puzzle) => 'apply:' + IDS[t] + ':' + applyKey(p);
export const selfTidy = (t: Technique) => rank(t) >= rank(S.ELIM);
export function applyIndex(t: Technique, lesson: LessonProgress) {
  const n = pool(t, 'apply').length;
  return n ? (((lesson.applyIdx ?? 0) % n) + n) % n : 0;
}
export function nextApplyIndex(t: Technique, lesson: LessonProgress, step: number | 'unsolved') {
  const ps = pool(t, 'apply'),
    n = ps.length,
    k = applyIndex(t, lesson);
  if (!n) return 0;
  if (step === 'unsolved')
    return ps.map((_, j) => (k + 1 + j) % n).find((j) => !applyIsSolved(lesson, ps[j]!)) ?? (k + 1) % n;
  return (k + step + n) % n;
}
export function markApplied(t: Technique, p: Puzzle, lesson: LessonProgress) {
  return checkMastered(t, {
    ...lesson,
    applied: true,
    applyDone: [...new Set([...(lesson.applyDone ?? []), applyKey(p)])].slice(-APPLY_DONE_LIMIT),
  });
}
/** A saved board the puzzle keeps: 81 numbers, its givens where they are, every other number the solution's. */
const boardFits = (b: Board, sol: readonly number[], nb: readonly number[]): boolean =>
  nb.length === 81 && nb.every((n, i) => n >= 0 && n <= 9 && (!b[i] || n === b[i]) && (!n || n === sol[i]));

/**
 * Would startUseIt resume this saved session, or quietly start the puzzle fresh (losing its hints and the coach flag)?
 * Notes keeps its notes square by square (notesBy), every other skill a board that fits the puzzle. Restore offers only
 * sessions it resumes (Codex re-review #8).
 */
export function resumesUseIt(t: Technique, idx: number, saved: unknown): boolean {
  const p = pool(t, 'apply')[idx];
  if (!p || typeof saved !== 'object' || saved === null) return false;
  const v = saved as Record<string, unknown>;
  if (t === S.NOTES) return typeof v.notesBy === 'object' && v.notesBy !== null && !Array.isArray(v.notesBy);
  if (!isBoardText(v.b)) return false;
  const b = readBoard(p.b);
  return boardFits(b, solutions(b, 1)[0]!, readBoard(v.b));
}

export function startUseIt(t: Technique, idx: number, saved?: SavedUseIt): UseItSession {
  const p = pool(t, 'apply')[idx];
  if (!p) return { t, empty: true };
  const b = readBoard(p.b),
    key = applySessionKey(t, p);
  if (t === S.NOTES) {
    const cellsInBox = units[18 + p.x!]!.filter((i) => !b[i]);
    const x: Position = {
      t,
      p,
      kind: 'apply',
      b,
      m: emptyNotes(),
      cells: cellsInBox,
      id: p.b + '|apply',
      move: null,
      unit: -1,
      digit: 0,
      cell: -1,
    };
    const initial = newTask('notesMulti', x, 'apply');
    const notesBy = { ...initial.notesBy };
    const multi = { ...initial, notesBy };
    if (saved && 'notesBy' in saved) {
      if (cellsInBox.includes(saved.cell)) multi.cell = saved.cell;
      for (const i of cellsInBox) {
        const mask = saved.notesBy[i];
        if (mask !== undefined && Number.isInteger(mask) && mask >= 0 && mask < 512) notesBy[i] = new Set(values(mask));
      }
    }
    multi.hints = Math.max(0, (saved?.hints ?? 0) | 0);
    multi.hint = Math.max(0, Math.min(maxHint(multi), (saved?.hint ?? 0) | 0));
    return { t, idx, p, key, multi, ...(saved && 'notesBy' in saved && saved.told === true ? { told: true } : {}) };
  }
  const m = t === S.SCAN ? emptyNotes() : decodeNotes(b, p.d);
  const sol = solutions(b, 1)[0]!;
  const s: UseItBoard = {
    t,
    idx,
    p,
    key,
    b,
    m,
    given: [...b],
    sol,
    sel: -1,
    mode: 'place',
    msg: null,
    hint: 0,
    hints: 0,
    shown: null,
    mistakes: 0,
    done: false,
    placed: -1,
    order: [],
    nudged: new Set(),
  };
  if (!saved || !('b' in saved)) return s;
  // Keep the legacy recovery contract for a missing value versus a board that doesn't fit.
  const text: unknown = saved.b;
  if (text == null) throw new TypeError('Missing saved board');
  if (!isBoardText(text)) return s;
  const nb = readBoard(text);
  if (!boardFits(b, sol, nb)) return s;
  const nm =
    t === S.SCAN
      ? emptyNotes()
      : decodeNotes(
          nb,
          (Array.isArray(saved.m) ? saved.m : []).filter(
            (e) =>
              Array.isArray(e) &&
              Number.isInteger(e[0]) &&
              e[0] >= 0 &&
              e[0] < 81 &&
              Number.isInteger(e[1]) &&
              e[1] >= 0 &&
              e[1] < 512,
          ),
        );
  for (const i of cells) if (nb[i]) nm[i] = 0;
  Object.assign(s, {
    b: nb,
    m: nm,
    mistakes: Math.max(0, saved.mistakes | 0),
    hints: Math.max(0, saved.hints | 0),
    hint: Math.min(3, Math.max(0, saved.hint | 0)),
    order: (Array.isArray(saved.order) ? saved.order : []).filter((i) => Number.isInteger(i) && nb[i] && !b[i]),
  });
  if (saved.told === true) s.told = true;
  // the wrong numbers already tried, so the same mistake after a reload isn't counted twice (review2 #2)
  const wrong = (Array.isArray(saved.wrong) ? saved.wrong : []).filter(
    (w) => Number.isInteger(w) && w >= 0 && w < 810 && w % 10 > 0 && !b[Math.floor(w / 10)],
  );
  if (wrong.length) s.wrong = [...new Set(wrong)];
  // never a square's answer, whatever the save says: Hint must always be able to put that note back
  for (const e of Array.isArray(saved.ruled) ? saved.ruled : [])
    if (Array.isArray(e) && Number.isInteger(e[0]) && e[0] >= 0 && e[0] < 81 && Number.isInteger(e[1]) && !nb[e[0]])
      ruleOut(s, e[0], e[1] & 511 & ~bit(sol[e[0]]!));
  if (s.hint) {
    s.shown = solveNextMove(s);
    if (s.shown) showSolveHint(s, s.shown, solveHintFacts(s, s.shown));
    else s.hint = 0;
  }
  return s;
}
export function saveUseIt(s: UseItSession): SavedUseIt | null {
  if ('empty' in s) return null;
  if ('multi' in s) {
    if (s.multi.state === 'right') return null;
    const { cell, notesBy, hints, hint } = s.multi;
    return {
      cell,
      hints: hints ?? 0,
      hint,
      notesBy: Object.fromEntries(Object.entries(notesBy!).map(([i, ns]) => [i, maskOf([...ns])])),
      ...(s.told ? { told: true as const } : {}),
    };
  }
  if (s.done) return null;
  const ruled = (s.ruled ?? []).flatMap((x, i): NoteDelta[] => (x && !s.b[i] ? [[i, x]] : []));
  return {
    b: s.b.join(''),
    m: s.t === S.SCAN ? [] : encodeNotes(s.b, s.m),
    order: s.order.slice(-81),
    mistakes: s.mistakes,
    hints: s.hints,
    hint: s.hint < 4 ? s.hint : 0,
    ...(s.told ? { told: true as const } : {}),
    ...(s.wrong?.length ? { wrong: s.wrong.slice(-200) } : {}),
    ...(ruled.length ? { ruled } : {}),
  };
}

export function notesMultiAnswer(question: Question): Question {
  const i = notesMultiTarget(question);
  const task = { ...question, hint: 0, fb: null, issue: '' };
  if (i < 0) return task;
  return {
    ...task,
    cell: i,
    notesBy: { ...task.notesBy, [i]: new Set(values(candidates(task.x.b)[i]!)) },
  };
}
export type UseItAction =
  { type: 'place' | 'erase'; cell: number; digit: number } | { type: 'clear'; cell: number } | { type: 'hint' };
export function updateUseIt(board: UseItBoard, action: UseItAction, lesson: LessonProgress = {}) {
  const s = structuredClone(board);
  if (action.type === 'hint') solveHint(s);
  else if (action.type === 'place') solvePlace(s, action.cell, action.digit);
  else if (action.type === 'clear') solveErase(s, action.cell, 511);
  else solveErase(s, action.cell, bit(action.digit));
  const practiced = !board.done && s.done;
  return { board: s, lesson: practiced && s.counted ? markApplied(s.t, s.p, lesson) : lesson, practiced };
}

export const solveTools = (t: Technique): readonly Technique[] =>
  t === S.SCAN || t === S.ELIM
    ? [S.SCAN, S.NAKED_SINGLE]
    : t === S.NAKED_SINGLE || t === S.HIDDEN_SINGLE
      ? [S.NAKED_SINGLE, S.HIDDEN_SINGLE]
      : t === S.TOGETHER
        ? logicOrder
        : applyTools(t);
export function solveNotesClean(s: UseItBoard): Notes {
  const raw = candidates(s.b);
  return s.t === S.SCAN ? raw : s.m.map((x, i) => (s.b[i] ? 0 : x & raw[i]!));
}
// Out-of-date notes: a note for a digit already placed in the square's row, column or box. As 'square:digit'.
export function staleNotes(s: UseItBoard) {
  if (s.t === S.SCAN || !selfTidy(s.t)) return [];
  const c = candidates(s.b);
  return cells.flatMap((j) => (s.b[j] ? [] : values(s.m[j]! & ~c[j]!).map((n) => j + ':' + n)));
}
// The placed digits that left those notes behind, newest first.
export function staleSources(s: UseItBoard, ids: string[]) {
  const src = new Set<number>();
  for (const id of ids) {
    const [j, n] = id.split(':').map(Number) as CellDigit;
    for (const i of peers[j]!) if (s.b[i] === n) src.add(i);
  }
  return [...src].sort((a, b) => s.order.lastIndexOf(b) - s.order.lastIndexOf(a) || a - b);
}
// "Some notes are out of date": names the newest digit that left notes behind and crosses out every old note.
function staleNudge(s: UseItBoard, ids: string[]): SolveMessage {
  const p = staleSources(s, ids)[0],
    n = s.b[p!];
  const kind = (j: number) => sharedKind(j, p!);
  const mine = ids.map((id) => id.split(':').map(Number)).filter(([j, d]) => d === n && peers[p!]!.includes(j!));
  const where = ['row', 'column', 'box'].filter((k) => mine.some(([j]) => kind(j!) === k));
  const more = ids.length > mine.length;
  return {
    tone: '',
    text:
      'Some notes are out of date. The green ' +
      n +
      ' is placed, so the crossed-out ' +
      n +
      (mine.length === 1 ? '' : 's') +
      ' in its ' +
      list(where) +
      ' can go.' +
      (more ? ' Other old notes are crossed out too.' : ''),
    marks: { key: [p], stale: ids, keyLabel: 'Placed number' },
  };
}
export function solveNextMove(s: UseItBoard) {
  const m = solveNotesClean(s);
  for (const k of solveTools(s.t)) {
    const mv = movesFor(s.b, m, k)[0];
    if (mv) return mv;
  }
  return null;
}
// Write a digit in. Before Elimination the notes it rules out go by themselves; from Elimination on they stay for you to erase.
function solvePut(s: UseItBoard, i: number, d: number) {
  s.b[i] = d;
  s.m[i] = 0;
  s.order.push(i);
  if (!selfTidy(s.t)) for (const j of peers[i]!) s.m[j]! &= ~bit(d);
  s.placed = i;
}
function solveFinish(s: UseItBoard) {
  // solved: the selection and the coach's tints go, so the finished board reads clean
  // a solve counts toward mastery with APPLY_MAX_MISTAKES wrong digits or fewer (the card says so when it doesn't)
  if (!s.b.includes(0)) {
    s.done = true;
    s.sel = -1;
    s.msg = null;
    s.shown = null;
    s.hint = 0;
    s.counted = s.mistakes <= APPLY_MAX_MISTAKES && !s.told;
  }
}
// The right digit goes in. Any other digit is a mistake, as in Play: counted, the square goes red, and it isn't placed.
// The reason shows when the board has one (a digit already in its row, column or box, or a note already erased).
function solvePlace(s: UseItBoard, i: number, d: number) {
  if (s.done || s.given[i] || s.b[i]) return;
  // the same wrong digit in the same square again (a fast double tap): already counted and said (fix T11)
  if (d !== s.sol[i] && s.wrong?.includes(i * 10 + d)) return;
  s.placed = -1;
  if (d !== s.sol[i]) {
    const bl = blockersOf(s.b, i, d);
    s.mistakes++;
    (s.wrong ??= []).push(i * 10 + d);
    // a digit that only looked possible because its note was never erased
    if (bl.length && selfTidy(s.t) && s.m[i]! & bit(d)) {
      const placed = units[bl[0]!]!.find((j) => j !== i && s.b[j] === d);
      s.msg = {
        tone: 'try',
        text:
          d +
          ' can’t go there: there’s already ' +
          aN(d) +
          ' in its ' +
          unitKind(bl[0]!) +
          ', so that note was out of date. Out-of-date notes are crossed out. Erase them as you go.',
        marks: { bad: [i], key: [placed], stale: staleNotes(s), keyLabel: 'Already placed' },
      };
    } else
      s.msg = {
        tone: 'try',
        text: bl.length
          ? d + ' can’t go there: there’s already ' + aN(d) + ' in its ' + unitKind(bl[0]!) + '.'
          : s.t !== S.SCAN && !(s.m[i]! & bit(d))
            ? d + ' isn’t one of this square’s notes, so it can’t go there.'
            : 'That’s not this square’s number.',
        marks: { bad: [i] },
      };

    return;
  }
  solvePut(s, i, d);
  s.hint = 0;
  s.shown = null;
  s.msg = staleNudgeFor(s, i);
  solveFinish(s);
}
/**
 * From Elimination on, notes stay for you to erase: a number you place that leaves notes out of date gets a short
 * nudge, with those notes crossed out (A14, owner Q5). It points, it doesn't erase.
 */
function staleNudgeFor(s: UseItBoard, i: number): SolveMessage | null {
  const d = s.b[i]!;
  const ids = staleNotes(s).filter((id) => {
    const [j, n] = id.split(':').map(Number) as CellDigit;
    return n === d && peers[i]!.includes(j);
  });
  if (!ids.length) return null;
  s.nudged.add(i);
  return {
    tone: '',
    text: ids.length === 1 ? 'That ' + d + ' can go now.' : 'Those ' + d + 's can go now.',
    marks: { key: [i], stale: ids, keyLabel: 'Placed number' },
  };
}
// Any note can be erased. If it was the square's answer, the coach's next hint puts it back (see solveHint).
function solveErase(s: UseItBoard, i: number, mask: number) {
  if (s.done || s.b[i] || !(s.m[i]! & mask)) return;
  keepRuledOut(s, i, s.m[i]! & mask);
  s.m[i]! &= ~mask;
  s.msg = null;
  s.hint = 0;
  s.shown = null;
}
/** Anything to start over from: a number in, a mistake, a hint, or a note changed (B16: notes alone count too). */
export function changedUseIt(s: UseItBoard) {
  if (s.order.length || s.mistakes || s.hints || s.told) return true;
  if (s.t === S.SCAN) return false;
  const start = decodeNotes(s.given, s.p.d);
  return s.m.some((x, i) => !s.b[i] && x !== start[i]);
}
/**
 * The notes nothing rules out yet: the starting notes, less every number placed in a square's row, column or box,
 * less every note a pattern rules out, again and again until nothing more goes, and less every note already ruled out
 * when it was erased. Worked out from the board and the moves made on it, never from the answers, so what Hint puts back
 * says nothing a player couldn't work out (Codex #1). The answer is always among them: logic never rules an answer out.
 */
function provenNotes(s: UseItBoard): Notes {
  const fits = candidates(s.b),
    m = decodeNotes(s.given, s.p.d).map((x, i) => (s.b[i] ? 0 : x & fits[i]!));
  const settle = () => {
    for (let changed = true, k = 0; changed && k < 200; k++) {
      changed = false;
      for (const t of logicOrder)
        for (const mv of movesFor(s.b, m, t))
          for (const [j, n] of mv.cut)
            if (m[j]! & bit(n)) {
              m[j]! &= ~bit(n);
              changed = true;
            }
    }
  };
  settle();
  // patterns first, then the notes ruled out before: taking those first could break up a pattern that rules out more
  if (s.ruled?.some((x, i) => x & m[i]!)) {
    s.ruled.forEach((x, i) => (m[i]! &= ~x));
    settle();
  }
  return m;
}
/**
 * The player is about to erase these notes of a square: what the board rules out as it is now is kept. The whole move is
 * kept, not only the note: erasing the first note of a pattern can break up the pattern that rules out the rest.
 */
function keepRuledOut(s: UseItBoard, i: number, mask: number) {
  if (s.t === S.SCAN) return;
  const keep = (mv: Move) => {
    for (const [j, n] of mv.cut) ruleOut(s, j, bit(n));
  };
  if (s.shown?.cut.some(([j, n]) => j === i && mask & bit(n))) keep(s.shown);
  // a number placed in its row, column or box always rules a note out: nothing to keep
  const left = values(mask & candidates(s.b)[i]! & ~(s.ruled?.[i] ?? 0));
  if (!left.length) return;
  const proven = provenNotes(s),
    m = solveNotesClean(s),
    // the notes on screen are only a proof while they still hold every note nothing rules out
    whole = !cells.some((j) => proven[j]! & ~m[j]!);
  for (const d of left)
    if (!(whole && canProveErase(s.b, m, i, d, keep)) && !(proven[i]! & bit(d))) ruleOut(s, i, bit(d));
}
function ruleOut(s: UseItBoard, i: number, mask: number) {
  if (mask) (s.ruled ??= emptyNotes())[i]! |= mask;
}
/** Empty squares with a note erased that nothing rules out yet, and those notes (never in Scanning, which has none). */
export function unprovenErasures(s: UseItBoard) {
  if (s.t === S.SCAN) return { cells: [] as number[], notes: [] as Notes };
  const fits = candidates(s.b),
    start = decodeNotes(s.given, s.p.d);
  // only when something the board allows was erased: most hints skip the search
  if (!cells.some((j) => !s.b[j] && start[j]! & fits[j]! & ~s.m[j]!)) return { cells: [], notes: [] };
  const proven = provenNotes(s);
  return { cells: cells.filter((j) => !s.b[j] && proven[j]! & ~s.m[j]!), notes: proven };
}
// The first hint names the skill needed right now. It may be an earlier one than this lesson's. Apply puzzles only need
// skills taught by then, so "later on" is only a safety net.
function solveLook(_s: UseItBoard, mv: Move) {
  // R7: the first hint names the digit; a pattern names its skill too
  const name = aN(skillName(mv.t, 'solve', mv.key.length));
  if (mv.put) return 'Look for ' + aN(mv.put[1]) + ' to place.';
  return 'Singles have run out. Look for ' + name + ' that erases ' + aN(mv.cut[0]![1]) + '.';
}
// The out-of-date notes a move's hint would talk about: the coach reads the board with them gone, so until they're
// erased the hint wouldn't match what's on screen. A naked single needs its own square clean; a single by area needs
// that digit clean in the area; a pattern needs its own squares clean, and its digits clean in the areas it uses.
function staleFor(s: UseItBoard, mv: Move, f: Facts) {
  const st = staleNotes(s);
  if (!st.length) return [];
  const own = new Set(mv.t === S.NAKED_SINGLE ? [mv.put![0]] : AREA_SINGLES.has(mv.t) ? [] : mv.key);
  const ds = new Set([mv.put?.[1], ...mv.cut.map((c) => c[1]), ...f.group].filter(Boolean));
  const area = new Set(mv.t === S.NAKED_SINGLE ? [] : f.focus.flatMap((u) => units[u] || []));
  return st.filter((id) => {
    const [j, d] = id.split(':').map(Number) as CellDigit;
    return own.has(j) || (area.has(j) && ds.has(d));
  });
}
// "Some notes are out of date, and the next step needs them gone": crosses out just those notes and lights the digits behind them.
function staleBlock(s: UseItBoard, ids: string[]): SolveMessage {
  const src = staleSources(s, ids),
    ds = [...new Set(src.map((i) => s.b[i]))].sort((a, b) => a! - b!),
    one = ds.length === 1;
  staleSources(s, staleNotes(s)).forEach((i) => s.nudged.add(i));
  const many = (d: number) => src.filter((i) => s.b[i] === d).length > 1;
  const placed = one
    ? 'The green ' + ds[0] + (many(ds[0]!) ? 's are' : ' is')
    : 'The green ' + list(ds.map((d) => d + (many(d!) ? 's' : ''))) + ' are';
  const what = 'the crossed-out ' + list(ds) + (ids.length > 1 ? ' notes' : ' note');
  return {
    tone: '',
    text:
      'Some notes are out of date, and the next step needs them gone. ' + placed + ' placed, so ' + what + ' can go.',
    marks: { key: src, stale: ids, keyLabel: 'Placed number' },
  };
}
export function solveHintFacts(s: UseItBoard, mv: Move) {
  const m = solveNotesClean(s);
  const unit =
    mv.t === S.SCAN
      ? unitsOfCell(mv.put![0]).find((u) => units[u]!.filter((j) => !s.b[j] && m[j]! & bit(mv.put![1])).length === 1)
      : -1;
  return facts(mv, s.b, m, { unit: unit! });
}
function solveHint(s: UseItBoard) {
  if (s.done) return;
  // an erased note nothing rules out yet: the coach only reads notes that still hold every answer, so it puts every
  // such note back first (one hint). Which ones is worked out from the board, never from the answers, so erasing a
  // number everywhere and pressing Hint can't show where it goes (A5, Codex #1)
  const lost = unprovenErasures(s);
  if (lost.cells.length) {
    const back = lost.cells.reduce((k, j) => k + values(lost.notes[j]! & ~s.m[j]!).length, 0);
    for (const j of lost.cells) s.m[j]! |= lost.notes[j]!;
    s.hints++;
    s.hint = 0;
    s.shown = null;
    s.msg = {
      tone: 'try',
      text:
        back === 1
          ? 'You erased a note nothing rules out yet. It’s back now (outlined).'
          : 'You erased notes nothing rules out yet. They’re back now (outlined).',
      marks: { miss: lost.cells },
    };
    return;
  }
  const mv = s.shown ?? solveNextMove(s);
  if (!mv) {
    s.msg = { tone: 'try', text: 'Something on the board doesn’t add up. Check your last few numbers.', marks: {} };
    return;
  }
  const f = solveHintFacts(s, mv);
  // the hint never describes notes the player can't see gone: out-of-date notes it depends on are pointed out first
  const block = staleFor(s, mv, f);
  if (block.length) {
    s.msg = staleBlock(s, block);
    return;
  }
  // other out-of-date notes come first too, once for each new digit that left some behind, and never in the middle of a hint
  if (s.hint === 0) {
    const stale = staleNotes(s),
      src = staleSources(s, stale);
    if (src.some((i) => !s.nudged.has(i))) {
      src.forEach((i) => s.nudged.add(i));
      s.msg = staleNudge(s, stale);
      return;
    }
  }
  // one hint per move, however far down the ladder it goes (out-of-date nudges are free), as in Play. The count
  // and the rung are saved straight away, so a reload in the middle of a hint carries on with the same one.
  if (s.hint === 0) s.hints++;
  s.shown = mv;
  s.hint = Math.min(4, s.hint + 1);
  if (s.hint >= 3) s.told = true;

  if (s.hint === 4) {
    // making the move also erases the notes a new digit makes out of date in its row, column and box
    let tidied: number[] = [];
    if (mv.put) {
      const [i, n] = mv.put;
      if (selfTidy(s.t)) tidied = peers[i]!.filter((j) => !s.b[j] && s.m[j]! & bit(n));
      solvePut(s, i, n);
      tidied.forEach((j) => (s.m[j]! &= ~bit(n)));
    }
    for (const [i, n] of mv.cut) {
      s.m[i]! &= ~bit(n);
      if (s.t !== S.SCAN) ruleOut(s, i, bit(n));
    }
    const kind = (j: number) => sharedKind(j, mv.put![0]);
    const where = ['row', 'column', 'box'].filter((k) => tidied.some((j) => kind(j) === k));
    s.msg = {
      tone: '',
      text:
        'Done: ' +
        setWords(f.why) +
        (tidied.length ? ' The ' + mv.put![1] + ' notes in its ' + list(where) + ' are erased too.' : ''),
      marks: { answer: mv.put ? [mv.put[0]] : [] },
      did: mv,
    };
    s.hint = 0;
    s.shown = null;
    solveFinish(s);
    return;
  }
  showSolveHint(s, mv, f);
}
function showSolveHint(s: UseItBoard, mv: Move, f: Facts) {
  // the second hint reads as it does in Play and Practice (Simple Coloring names its digit)
  s.msg = {
    tone: '',
    text:
      s.hint === 1
        ? solveLook(s, mv)
        : s.hint === 2
          ? mv.t === S.COLORING
            ? 'Try the ' + f.digit + 's. Follow their strong links through the outlined areas.'
            : 'Look in ' + areaList(f.focus) + ' (outlined).'
          : setWords(f.why),
    marks:
      s.hint === 1
        ? {}
        : s.hint === 2
          ? { outline: f.focus }
          : { key: mv.key, red: mv.cut.map((c) => c.join(':')), outline: f.focus },
  };
}

/** Do it in the Notes Use it: the next square's notes are written in, and this box won't count (A6). */
export function revealUseItNotes(session: UseItNotes): UseItNotes {
  // every note already right: Do it has nothing to write, so the box stays the player's own (Codex #5)
  if (session.multi.state !== 'open' || notesMultiTarget(session.multi) < 0) return session;
  return { ...session, multi: notesMultiAnswer(session.multi), told: true };
}

/** Check the box: all right counts toward mastery, unless Do it wrote some of it (A6). */
export function submitUseItNotes(session: UseItNotes, question: Question, lesson: LessonProgress = {}) {
  const result = submitQuestion(question);
  const counts = !!result.practiced && !session.told;
  const multi =
    result.practiced && session.told && result.question.fb
      ? {
          ...result.question,
          fb: {
            ...result.question.fb,
            text: 'All the notes are right, but it doesn’t count: Do it was used. Hint and Where? are fine.',
          },
        }
      : result.question;
  return {
    session: { ...session, multi },
    lesson: counts ? markApplied(session.t, session.p, lesson) : lesson,
    practiced: result.practiced,
    counts,
  };
}

export function useItPad(board: UseItBoard, digit: number, lesson: LessonProgress = {}) {
  const cell = board.sel;
  if (cell < 0) return { board, lesson, practiced: false };
  const erasing = board.mode === 'erase' && board.t !== S.SCAN;
  if (erasing && !board.done && !board.b[cell] && !((board.m[cell] ?? 0) & bit(digit))) {
    const text = 'There’s no ' + String(digit) + ' note in that square.';
    const msg: SolveMessage = { tone: 'try', text, marks: {} };
    return { board: { ...board, msg }, lesson, practiced: false, toast: text };
  }
  return updateUseIt(board, { type: erasing ? 'erase' : 'place', cell, digit }, lesson);
}

/** Why a solve didn't count, and how to count it (fix T10: Show me and Do it, or too many mistakes). */
export function useItCreditText(board: Pick<UseItBoard, 'counted' | 'mistakes' | 'told'>) {
  if (board.counted !== false) return '';
  const over = board.mistakes > APPLY_MAX_MISTAKES;
  if (board.told && over)
    return `It doesn’t count: Show me or Do it was used, and ${String(board.mistakes)} mistakes. Try it again without them.`;
  if (board.told) return 'It doesn’t count: Show me or Do it was used. Hint and Where? are fine.';
  return `Try it again with fewer than ${String(APPLY_MAX_MISTAKES + 1)} mistakes to count it.`;
}
