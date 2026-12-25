// A Practice question as the board draws it: the engine's question in, the Board's own props out. It uses the marks the
// lessons use: green squares make the pattern, pink ones are yours or could be the number, an ink outline is a strong
// link, a pivot or an area the words call outlined. No React, so tests can read it.
/* eslint-disable @typescript-eslint/no-non-null-assertion -- the question invariants the engine's own board view relies on */
import {
  S,
  answerShow,
  candidates,
  clashAt,
  hintCell,
  hintRungs,
  notesMultiTarget,
  solutions,
  spotTaps,
  unitsOfCell,
  units,
  values as numbersIn,
  whyFocus,
  wrongWhy,
  type AskShow,
  bit,
  type Facts,
  type Move,
  type Question,
} from '../../engine';
import type { BoardProps } from '../../ui/board/Board';
import { apart, beamTo, type Beam, type CellMark, type NoteMark } from '../../ui/board/boardLogic';

type Line = readonly [number, number];
export type AskBoard = Pick<
  BoardProps,
  'values' | 'given' | 'notes' | 'bigNotes' | 'corner' | 'center' | 'wrong' | 'awake'
> & {
  marks: Partial<Record<number, CellMark[]>>;
  noteMarks: Partial<Record<number, Partial<Record<number, NoteMark>>>>;
  says: Partial<Record<number, string>>;
  beams: Beam[];
  /** strong links drawn between squares; `tie`: the one that ties a pattern together */
  lines: readonly Line[];
  tie: boolean;
};

/** A group in one row, column or box, which the notes it erases are in too. */
const IN_ONE_UNIT = new Set<number>([S.NAKED_SUBSET, S.HIDDEN_SUBSET, S.POINTING, S.BOXLINE]);
const ONE_NUMBER = new Set<number>([
  S.POINTING,
  S.BOXLINE,
  S.XWING,
  S.SWORDFISH,
  S.SKYSCRAPER,
  S.KITE,
  S.COLORING,
  S.ER,
]);
const isYesNo = (q: Question) => q.kind === 'spot' && !spotTaps(q.x.t);
/** An answered question stops taking taps. */
export const isOver = (q: Question) => q.state !== 'open';
/** A wrong answer still on the board: its reason is showing. */
export const isMissed = (q: Question) => q.state === 'open' && q.fb?.ok === false;

/** The squares a tap can pick. Scanning's and Corner notes' question is about one area. */
export function askCells(q: Question): ReadonlySet<number> {
  const { kind, x } = q;
  if (isOver(q)) return new Set();
  const blank = x.b.flatMap((v, i) => (v ? [] : [i]));
  // Spot's speed 1 shows one number's notes: only the squares that have it
  if (kind === 'spot' && q.only) return new Set(blank.filter((i) => (x.m?.[i] ?? 0) & bit(q.only ?? 0)));
  if (kind === 'find' || (kind === 'spot' && !isYesNo(q)))
    return new Set(x.t === S.SCAN || x.t === S.CORNER ? blank.filter((i) => units[x.unit]?.includes(i)) : blank);
  if (kind === 'cut') return new Set(blank.filter((i) => x.m?.[i]));
  if (kind === 'notesMulti') return new Set(q.cells);
  if (kind === 'place' && !placeGiven(q)) {
    const landed = x.land?.map(([i]) => i) ?? [];
    return new Set(blank.filter((i) => !landed.includes(i)));
  }
  return new Set();
}
/** A Place question whose square is given: only the number is asked. */
export const placeGiven = (q: Question) =>
  q.kind === 'place' && (q.x.t === S.CENTER || (q.mode === 'learn' && q.x.t !== S.TOGETHER && q.x.t !== S.CORNER));

/** `ruled`: squares already tried on this question, each with the small x (only where one square is the answer).
 *  `timed`: Spot, where your time takes the reason's place, so the board can show the X-Wing itself. */
export function askView(q: Question, ruled: ReadonlySet<number> = new Set(), timed = false): AskBoard {
  const { kind, x } = q;
  const { t, move: mv, facts: f } = x;
  const over = isOver(q);
  const right = q.state === 'right';
  const missed = isMissed(q);
  const show: AskShow = missed ? wrongWhy(q).show : over ? answerShow(q) : {};
  const ex = q.mode === 'learn' ? q.example : 3;
  const finding = kind === 'find' || (kind === 'spot' && !isYesNo(q));

  const board = [...x.b];
  const given = x.b.map((v) => v > 0);
  const noted = (x.m ?? x.b.map(() => 0)).map((m) => numbersIn(m));
  const marks: AskBoard['marks'] = {};
  const noteMarks: AskBoard['noteMarks'] = {};
  const says: AskBoard['says'] = {};
  const beams: Beam[] = [];
  const outlined = new Set<number>();
  const awake: { cell: number; at: number }[] = [];
  /** the lines an X-Wing clears, which its two numbers light up */
  let across: number[] | null = null;
  const wrong = new Set<number>();
  let lines: Line[] = [];
  let tie = false;
  let corner: number[][] | null = null;
  let center: number[][] | null = null;

  const mark = (i: number, m: CellMark, say?: string) => {
    const list = (marks[i] ??= []);
    if (!list.includes(m)) list.push(m);
    if (say && !says[i]?.includes(say)) says[i] = says[i] ? `${says[i] ?? ''}, ${say}` : say;
  };
  const note = (i: number, d: number, m: NoteMark) => {
    (noteMarks[i] ??= {})[d] = m;
  };
  const outline = (us: Iterable<number | undefined>) => {
    for (const u of us) if (u !== undefined) outlined.add(u);
  };
  const lit = (is: Iterable<number>, say = 'green') => {
    for (const i of is) mark(i, 'proof', say);
  };
  const look = (us: readonly number[], from?: number) => {
    for (const [k, unit] of us.entries()) beams.push({ unit, delay: k * 0.1, ...(from === undefined ? {} : { from }) });
  };
  const n = f?.digit ?? x.digit;

  // ------------------------------------------------ the pattern

  const pattern = (move: Move, g: Facts) => {
    switch (move.t) {
      case S.SKYSCRAPER:
        lit(g.sky!.roof, 'roof');
        for (const i of g.sky!.floor) mark(i, 'ring', 'floor');
        lines = g.sky!.ends.map(([a, b]) => [a!, b!]);
        break;
      case S.KITE:
        lit(g.kite!.ends as number[], 'free end');
        for (const i of g.kite!.knot) mark(i!, 'ring', 'knot');
        lines = g.kite!.strings.map(([a, b]) => [a!, b!]);
        break;
      case S.XYWING:
      case S.XYZWING:
        mark(g.pivot!, 'ring', 'pivot');
        lit(g.wings!, 'wing');
        break;
      case S.WWING:
        lit(g.ww!.wings, 'wing');
        for (const i of g.ww!.ends) mark(i, 'ring', 'strong link');
        lines = [[g.ww!.ends[0]!, g.ww!.ends[1]!]];
        tie = true;
        break;
      case S.ER:
        lit(g.er!.box, 'in the box');
        for (const i of g.er!.ends) mark(i, 'ring', 'strong link');
        lines = [[g.er!.ends[0]!, g.er!.ends[1]!]];
        tie = true;
        break;
      case S.COLORING:
        for (const i of g.colour!.cells) {
          if (g.colour!.side.get(i)) mark(i, 'diamond', 'pink diamond');
          else mark(i, 'circle', 'green circle');
        }
        lines = g.colour!.links.map(([a, b]) => [a, b]);
        break;
      default:
        lit(move.key, 'pattern square');
        if (g.shape) outline(g.shape.baseU);
    }
    if (move.t === S.WWING) for (const i of g.ww!.ends) note(i, g.ww!.y, 'seen');
  };
  /** the notes a pattern takes out: struck, and gone once it's right */
  const strike = (cuts: readonly (readonly [number, number])[], gone = false) => {
    for (const [i, d] of cuts) {
      note(i, d, 'cut');
      if (gone) mark(i, 'poof');
      if (!says[i]?.includes('to erase')) says[i] = [says[i], `${String(d)} to erase`].filter(Boolean).join(', ');
    }
  };

  // ------------------------------------------------ what's on the board before you answer

  if (t === S.CORNER) {
    corner = board.map(() => []);
    outline([x.unit]);
    if (kind === 'place') {
      const [at, d] = x.land![0]!;
      board[at] = d;
      given[at] = true;
      lit([at], 'just landed');
    }
    if (kind !== 'find') for (const i of mv!.key) corner[i] = [x.digit];
  } else if (t === S.CENTER) {
    center = board.map(() => []);
    center[x.cell] = kind === 'notes' ? [...q.notes] : [...x.notes!];
    if (kind === 'place')
      for (const [i, d] of x.land!) {
        board[i] = d;
        given[i] = true;
        lit([i], 'just landed');
      }
  }
  const missingAt = (us: readonly number[]) =>
    us.flatMap((u) => units[u]!).filter((i) => !x.b[i] && noted[i]!.includes(n));

  /** the evidence for a Scanning answer: the numbers that cross every other square out */
  const evidence = () => {
    const ev = x.evidence;
    if (!ev) return;
    lit(ev.blockers, 'rules squares out');
    for (const i of ev.blocked) mark(i, 'out', 'ruled out');
    const seen = new Set<string>();
    for (const [from, to] of ev.links) {
      const b = beamTo(from, to);
      const key = `${String(b.unit)}:${String(from)}`;
      if (!seen.has(key)) beams.push({ ...b, delay: seen.size * 0.08 });
      seen.add(key);
    }
  };
  /** the answer to a single: its number, in green, and what it sees */
  const land = (i: number, d: number) => {
    board[i] = d;
    lit([i], 'answer');
    if (corner) corner[i] = [];
    if (center) center[i] = [];
  };

  if (finding && !over) {
    if (t === S.SCAN) {
      for (const i of askCells(q))
        if (ruled.has(i)) mark(i, 'out', 'not this one');
        else mark(i, 'open', 'could be here');
      if (ex === 0) lit(x.evidence?.blockers ?? [], 'rules squares out');
    } else if (t === S.CORNER) {
      if (ex === 0) lit(x.evidence?.blockers ?? [], 'rules squares out');
    } else if (t === S.STRONG) {
      if (!x.anyLink) outline([x.unit]);
      if (ex === 0) for (const i of missingAt([x.unit])) note(i, n, 'seen');
    } else if (ex === 0) {
      if (t === S.HIDDEN_SINGLE) outline([f!.unit]);
      if (t === S.NAKED_SINGLE) outline([f!.focus[0]]);
      if (t === S.POINTING) outline([f!.box]);
      if (t === S.BOXLINE) outline([f!.line]);
      if (f!.shape) outline(f!.shape.baseU);
      if (t === S.SKYSCRAPER) outline(f!.sky!.baseU);
      if (t === S.KITE) outline([f!.kite!.rowU, f!.kite!.colU]);
      if (t === S.ER) outline([f!.er!.boxU]);
      if (t === S.SKYSCRAPER) for (const i of missingAt(f!.sky!.baseU)) note(i, n, 'seen');
      if (t === S.KITE) for (const i of missingAt([f!.kite!.rowU!, f!.kite!.colU])) note(i, n, 'seen');
      if (t === S.ER) for (const i of f!.er!.box) note(i, n, 'seen');
      if (t === S.COLORING) for (const i of f!.colour!.cells) note(i, n, 'seen');
      if (t === S.XYWING || t === S.XYZWING) mark(f!.pivot!, 'ring', 'pivot');
      if (t === S.WWING) for (const i of f!.ww!.wings) mark(i, 'ring', 'wing');
    }
    if ((t === S.NAKED_SUBSET || t === S.HIDDEN_SUBSET) && ex <= 1) outline([f!.unit]);
    if (t !== S.SCAN)
      for (const i of q.sel) {
        mark(i, 'open', 'picked');
        if (corner) corner[i] = [x.digit];
      }
  }
  if (kind === 'cut') {
    if (t === S.ELIM) lit(x.placed !== undefined && x.placed >= 0 ? [x.placed] : [mv!.key[0]!], 'just placed');
    else pattern(mv!, f!);
    if (over) strike(mv!.cut, right);
    else for (const id of q.cuts) strike([id.split(':').map(Number) as [number, number]]);
    if (!over && q.cell >= 0) mark(q.cell, 'open', 'picked');
  }
  if (kind === 'notes') {
    if (over) {
      if (center) center[x.cell] = [...x.notes!];
      else noted[x.cell] = [...x.notes!];
      lit([x.cell], 'answer');
      look(unitsOfCell(x.cell), x.cell);
    } else {
      if (!center) noted[x.cell] = [...q.notes].sort((a, b) => a - b);
      mark(x.cell, 'open', 'the pink square');
      if (ex === 0) outline(unitsOfCell(x.cell));
    }
  }
  if (kind === 'notesMulti') {
    const all = candidates(x.b);
    for (const i of q.cells ?? []) {
      noted[i] = over ? numbersIn(all[i] ?? 0) : [...(q.notesBy?.[i] ?? [])].sort((a, b) => a - b);
      if (over) lit([i], 'answer');
      else if (i === q.cell) mark(i, 'open', 'the one you’re filling');
      else mark(i, 'fill', 'a pink square');
    }
  }
  if (kind === 'place') {
    const [at, d] = mv!.put!;
    if (over) {
      land(at, d);
      if (t === S.CORNER) {
        strike(x.cutAt!.map((i) => [i, d] as const));
        beams.push(...x.cutAt!.map((i) => beamTo(x.land![0]![0], i)));
      } else if (t === S.HIDDEN_SINGLE) look([f!.unit!], at);
      else look(unitsOfCell(at), at);
    } else {
      if (q.cell >= 0) {
        mark(q.cell, 'open', placeGiven(q) ? 'the pink square' : 'picked');
        if (q.digit) {
          board[q.cell] = q.digit;
          if (corner) corner[q.cell] = [];
          if (center) center[q.cell] = [];
        }
      }
    }
  }
  if (kind === 'explain') {
    if (mv?.put && t !== S.CORNER) {
      const [at, d] = mv.put;
      if (t === S.SCAN) outline([x.unit]);
      if (over) {
        land(at, d);
        if (t === S.SCAN) evidence();
        else if (t === S.HIDDEN_SINGLE) look([f!.unit!], at);
        else look(unitsOfCell(at), at);
      } else mark(at, 'open', 'the pink square');
    } else if (t === S.NOTES || t === S.CENTER) {
      if (t === S.NOTES) noted[x.cell] = [...x.notes!];
      if (over) {
        lit([x.cell], 'the square');
        if (t === S.CENTER) look(unitsOfCell(x.cell), x.cell);
        else if (x.askDigit) {
          const from = clashAt(x.b, x.cell, x.askDigit);
          if (from !== undefined) awake.push({ cell: from, at: x.cell });
        }
      } else mark(x.cell, 'open', 'the pink square');
    } else if (t === S.CORNER) {
      lit(mv!.key, 'corner note');
      if (over) evidence();
    } else if (t === S.ELIM) {
      lit(x.placed !== undefined && x.placed >= 0 ? [x.placed] : [mv!.key[0]!], 'just placed');
      strike(mv!.cut);
    } else if (t === S.STRONG) {
      outline([x.unit]);
      lit(mv!.key, 'strong link');
      for (const i of mv!.key) note(i, n, 'seen');
    } else {
      pattern(mv!, f!);
      strike(mv!.cut, right);
    }
  }
  if (isYesNo(q)) {
    if (t === S.STRONG) {
      outline([x.unit]);
      if (over) lit(missingAt([x.unit]), `could be ${String(n)}`);
    } else if (t === S.NOTES) {
      noted[x.cell] = [...(x.shownNotes ?? [])];
      mark(x.cell, 'open', 'the pink square');
      const d = x.wrongNote;
      if (over && d !== undefined && x.kind !== 'none' && !x.shownNotes?.includes(d)) {
        note(x.cell, d, 'missing');
        noted[x.cell] = [...(noted[x.cell] ?? []), d].sort((a, b) => a - b);
      }
    } else if (t === S.ELIM) {
      if (x.placed !== undefined && x.placed >= 0) lit([x.placed], 'just placed');
      if (over && mv && x.kind !== 'none') strike(mv.cut);
    } else if (over) {
      if (x.kind !== 'none' && mv) {
        pattern(mv, f!);
        strike(mv.cut);
      } else if (x.single?.put) lit([x.single.put[0]], 'still a single');
    }
  }
  if (over && (finding || kind === 'order') && mv) {
    if (t === S.SCAN) {
      evidence();
      land(...mv.put!);
    } else if (t === S.CORNER) {
      evidence();
      for (const i of mv.key) corner![i] = [x.digit];
      lit(mv.key, 'answer');
    } else if (mv.put) {
      land(...mv.put);
      if (t === S.HIDDEN_SINGLE) look([f!.unit!], mv.put[0]);
      else look(unitsOfCell(mv.put[0]), mv.put[0]);
    } else if (t === S.STRONG) {
      outline([x.unit]);
      lit(mv.key, 'strong link');
      lines = [[mv.key[0]!, mv.key[1]!]];
    } else if (timed && right && t === S.XWING) {
      // the number in the two corners it goes in on this puzzle, looking at each other along the lines it clears
      const four = [...mv.key].sort((a, b) => a - b);
      const [a, b] = solutions(x.b, 1)[0]?.[four[0]!] === n ? [four[0]!, four[3]!] : [four[1]!, four[2]!];
      for (const [i, j] of [
        [a, b],
        [b, a],
      ] as const) {
        board[i] = n;
        awake.push({ cell: i, at: j });
        says[i] = 'a corner';
      }
      for (const i of four) if (!board[i] && !q.only) note(i, n, 'seen');
      strike(mv.cut, true);
      across = f!.shape!.baseKind === 'row' ? [9 + (a % 9), 9 + (b % 9)] : [Math.floor(a / 9), Math.floor(b / 9)];
      beams.push(...across.map((unit, k) => ({ unit, from: k ? b : a, delay: k * 0.15 })));
    } else {
      pattern(mv, f!);
      strike(mv.cut, timed && right);
    }
  }

  // the answer's row, column or box lights up, where one holds the squares and every note that goes
  if (over && mv && !mv.put && IN_ONE_UNIT.has(t) && !show.outline && (!isYesNo(q) || x.kind !== 'none')) {
    const all = [...mv.key, ...mv.cut.map(([i]) => i)];
    // a hidden pair can sit in a box and a line at once, and hold in only one of them
    const unit = t === S.HIDDEN_SUBSET ? (f?.unit ?? -1) : units.findIndex((u) => all.every((i) => u.includes(i)));
    if (unit >= 0 && !outlined.has(unit)) look([unit]);
  }

  // ------------------------------------------------ hints, while it's still open

  const hints = !over && q.hint > 0 ? hintRungs(q).slice(0, q.hint) : [];
  if (hints.includes('why')) outline(whyFocus(x));
  if (hints.includes('area')) {
    outline(f?.focus ?? []);
    if (kind === 'place' && f?.line !== undefined) outline([f.line]);
    if (kind === 'notesMulti') {
      const i = notesMultiTarget(q);
      if (i >= 0) outline(unitsOfCell(i));
    }
  }
  if (hints.includes('one')) {
    const i = hintCell(q) ?? -1;
    // a square of the pattern is green; one that only loses a note is outlined
    if (i >= 0 && kind === 'cut') mark(i, 'ring', 'marked');
    else if (i >= 0) mark(i, 'proof', 'marked');
  }

  // ------------------------------------------------ what a reason points at

  for (const i of show.wrong ?? []) {
    marks[i] = (marks[i] ?? []).filter((m) => m !== 'open');
    if (t === S.SCAN) mark(i, 'out');
    else if (!board[i]) mark(i, 'no');
    if (board[i] && !given[i]) wrong.add(i);
    says[i] = 'not this one';
  }
  if (show.outline) {
    outlined.clear();
    outline(show.outline);
  }
  // the square being filled has its outline already
  for (const i of show.miss ?? []) if (kind !== 'notesMulti') mark(i, 'ring', 'outlined');
  for (const id of show.badNotes ?? []) {
    const [i, d] = id.split(':').map(Number) as [number, number];
    note(i, d, kind === 'cut' ? 'keep' : 'no');
    says[i] = [says[i]?.replace(new RegExp(`(, )?${String(d)} to erase`), ''), `${String(d)} is wrong`]
      .filter(Boolean)
      .join(', ');
  }
  if (show.clash) {
    const [from, to] = show.clash;
    marks[from] = (marks[from] ?? []).filter((m) => m !== 'proof');
    awake.push({ cell: from, at: to });
    if (board[to] && !given[to]) wrong.add(to);
  }
  awake.sort((a, b) => apart(a.cell, a.at) - apart(b.cell, b.at));
  if (!across) for (const { cell, at } of awake) beams.push(beamTo(cell, at));

  const solo =
    (ONE_NUMBER.has(t) && kind === 'explain') || (t === S.STRONG && isYesNo(q))
      ? (f?.digit ?? x.digit)
      : q.only || undefined;
  if (solo !== undefined || q.mode === 'spot') for (const [i, v] of x.b.entries()) if (v) mark(i, 'quiet');

  return {
    values: board,
    given,
    notes: board.map((v, i) =>
      v || corner || center ? [] : solo === undefined ? (noted[i] ?? []) : (noted[i] ?? []).filter((d) => d === solo),
    ),
    bigNotes: solo !== undefined,
    ...(corner ? { corner } : {}),
    ...(center ? { center } : {}),
    wrong,
    awake,
    marks,
    noteMarks,
    says,
    beams: [...beams, ...[...outlined].map((unit) => ({ unit, outline: true }))],
    lines,
    tie,
  };
}

/** Spot, on to the next speed: the board just solved, with every note in, and the pattern's own notes green. `all` is the
 *  board's full notes, which speed 1 of a skill about one number doesn't show. */
export function speedUpView(q: Question, all: readonly number[]): AskBoard {
  const { b, move, facts: f } = q.x;
  const marks: AskBoard['marks'] = {};
  const noteMarks: AskBoard['noteMarks'] = {};
  const says: AskBoard['says'] = {};
  const notes = b.map((v, i) => (v ? [] : numbersIn(all[i] ?? 0)));
  for (const [i, v] of b.entries()) if (v) marks[i] = ['quiet'];
  const own: readonly number[] = move?.put ? [move.put[1]] : f?.group.length ? f.group : f?.digit ? [f.digit] : [];
  const wing = move && ([S.XYWING, S.XYZWING, S.WWING] as number[]).includes(move.t);
  for (const i of move?.key ?? []) {
    noteMarks[i] = Object.fromEntries((notes[i] ?? []).filter((d) => wing || own.includes(d)).map((d) => [d, 'seen']));
    says[i] = 'pattern square';
  }
  return {
    values: b,
    given: b.map((v) => v > 0),
    notes,
    bigNotes: false,
    wrong: new Set(),
    awake: [],
    marks,
    noteMarks,
    says,
    beams: [],
    lines: [],
    tie: false,
  };
}
