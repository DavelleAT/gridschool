import { ERASE_ZONE_SKILLS, FISH_SKILLS, S, SINGLE_SQUARE_ANSWERS, SUBSET_SKILLS } from './curriculum';
import { bit, cells, units } from './solver';
import { cellUnits, hintCell, hintHas, notesMultiTarget, whyFocus } from './hints';
import { colourName } from './facts';
import { emptyNotes, maskOf } from './position';
import { spotTaps } from './prompts';
import { unitsOfCell } from './words';
/* eslint-disable @typescript-eslint/no-non-null-assertion, @typescript-eslint/restrict-plus-operands -- Marks are present for the applicable question and skill. */
import type { Technique } from './curriculum';
import type { Facts, colourShape, kiteShape, skyShape, wwShape, erShape } from './facts';
import type { Question } from './question';
import type { Board, CellDigit, Notes } from './types';

export interface BoardViewOptions {
  noHints?: boolean;
}
export interface QuestionBoardView {
  b: Board;
  m: Notes;
  given: Board;
  corner: Notes | null;
  center: Notes | null;
  key: Set<number>;
  answer: Set<number>;
  picked: Set<number>;
  outline: number[];
  links: CellDigit[];
  /** A wrong try's conflict: the number it clashes with, joined to the wrong square (red). `links` are the why (purple). */
  clash?: CellDigit[];
  ruled: Set<number>;
  red: Set<string>;
  marked: Set<string>;
  bad: Set<number>;
  miss: Set<number>;
  badNotes: Set<string>;
  ghost: CellDigit | null;
  active: number;
  clickable: Set<number> | null;
  placed: number;
  shade: Set<number>;
  keyLabel?: string | undefined;
  outlineLabel?: string;
  missLabel?: string;
  redLabel?: string;
  markNew?: Set<string>;
  markCut?: Set<string>;
  markBad?: Set<string>;
  hiNotes?: Set<string>;
  chains?: [number, number, number, string?][];
  roles?: Map<number, string>;
  chainLabel?: string;
  ghostMissing?: [number, number | undefined];
  cutDone?: boolean;
  gone?: Set<string>;
  missingNotes?: Set<string>;
}
function blankView(b: Board, m: Notes): QuestionBoardView {
  return {
    b,
    m,
    given: b,
    corner: null,
    center: null,
    key: new Set(),
    answer: new Set(),
    picked: new Set(),
    outline: [],
    links: [],
    ruled: new Set(),
    red: new Set(),
    marked: new Set(),
    bad: new Set(),
    miss: new Set(),
    badNotes: new Set(),
    ghost: null,
    active: -1,
    clickable: null,
    placed: -1,
    shade: new Set(),
  };
}
function hintMark(v: QuestionBoardView, task: Question) {
  if (!hintHas(task, 'one')) return;
  const i = hintCell(task);
  if (task.kind === 'cut' || (v.key.size && !v.key.has(i!)) || v.roles?.size) {
    v.miss.add(i!);
    v.missLabel = 'Look here';
  } else {
    v.key.add(i!);
    v.keyLabel = task.kind === 'place' ? 'This square' : 'One of its squares';
  }
}
function colourRoles(v: QuestionBoardView, c: NonNullable<ReturnType<typeof colourShape>>, n: number) {
  v.roles = new Map(c.cells.map((i) => [i, 'c' + colourName(c.side.get(i))]));
  v.chains = c.links.map(([a, b]) => [a, b, n, 'chain']);
}
function xyzRoles(v: QuestionBoardView, f: Facts) {
  v.roles = new Map([[f.pivot!, 'pivot'], ...f.wings!.map((i): [number, string] => [i, 'bwing'])]);
}
function kiteRoles(v: QuestionBoardView, k: ReturnType<typeof kiteShape>, n: number) {
  v.roles = new Map([
    ...k.knot.map((i): [number, string] => [i!, 'knot']),
    ...k.ends.map((i): [number, string] => [i!, 'end']),
  ]);
  v.chains = k.strings.map(([a, b]) => [a!, b!, n, 'string']);
}
function skyRoles(v: QuestionBoardView, sky: ReturnType<typeof skyShape>, n: number) {
  v.roles = new Map([
    ...sky.floor.map((i): [number, string] => [i, 'floor']),
    ...sky.roof.map((i): [number, string] => [i, 'roof']),
  ]);
  v.chains = sky.ends.map(([a, b]) => [a!, b!, n, 'wall']);
}
function wwRoles(v: QuestionBoardView, w: NonNullable<ReturnType<typeof wwShape>>) {
  v.roles = new Map([
    ...w.wings.map((i): [number, string] => [i, 'bwing']),
    ...w.ends.map((i): [number, string] => [i, 'link']),
  ]);
  v.chains = [[w.ends[0]!, w.ends[1]!, w.y, 'chain']];
  v.chainLabel = 'Strong link';
}
function erRoles(v: QuestionBoardView, e: NonNullable<ReturnType<typeof erShape>>, n: number) {
  v.roles = new Map([
    ...e.box.map((i): [number, string] => [i, 'boxn']),
    ...e.ends.map((i): [number, string] => [i, 'link']),
  ]);
  v.chains = [[e.ends[0]!, e.ends[1]!, n, 'chain']];
  v.chainLabel = 'Strong link';
}
// Board views for warm-up, Practice and Spot tasks.

/* ---------------- what the board shows for a task ---------------- */
// Corner and center marks lessons: the board shows marks (v.corner, v.center), never notes.
function marksView(task: Question, o: BoardViewOptions = {}): QuestionBoardView {
  const { kind, x, mode, state } = task,
    t = x.t,
    f = x.facts,
    mv = x.move,
    learn = mode === 'learn',
    done = state !== 'open',
    ex = learn ? task.example : 3,
    place = kind === 'place';
  const v = blankView([...x.b], emptyNotes());
  v.given = x.b;
  Object.assign(v, {
    corner: emptyNotes(),
    center: emptyNotes(),
    markNew: new Set(),
    markCut: new Set(),
    markBad: new Set(),
  });
  if (t === S.CORNER) {
    const n = x.digit;
    v.outline.push(x.unit);
    v.outlineLabel = 'The box';
    v.keyLabel = 'Blocking numbers';
    // a why question starts with just the marks and the box: the blockers are its hint, and part of the answer
    if (
      (kind === 'find' && (ex === 0 || done)) ||
      (kind === 'explain' && (done || (!o.noHints && hintHas(task, 'area'))))
    ) {
      const ev = x.evidence;
      ev!.blockers.forEach((i) => v.key.add(i));
      ev!.blocked.forEach((i) => v.ruled.add(i));
      v.links = [...ev!.links];
    }
    if (kind === 'explain' || place)
      mv!.key.forEach((i) => {
        v.corner![i]! |= bit(n);
        if (kind === 'explain') v.markNew!.add(i + ':' + n);
      });
    if (kind === 'find' || kind === 'spot') {
      task.sel.forEach((i) => v.picked.add(i));
      if (done && mv) {
        mv.key.forEach((i) => {
          v.answer.add(i);
          v.corner![i]! |= bit(n);
          v.markNew!.add(i + ':' + n);
        });
        v.picked.clear();
      }
    }
    if (place) {
      const i = x.land![0]![0];
      v.b[i] = n;
      v.given = [...x.b];
      v.given[i] = n;
      v.key.add(i);
      v.keyLabel = 'Just landed';
      v.active = done ? -1 : task.cell;
      if (task.cell >= 0 && task.digit && !done) {
        v.b[task.cell] = task.digit;
        v.corner![task.cell] = 0;
      }
      if (done && mv) {
        const r = mv.put![0];
        x.cutAt!.forEach((c) => v.markCut!.add(c + ':' + n));
        v.b[r] = n;
        v.corner![r] = 0;
        v.answer.add(r);
        v.placed = state === 'right' ? r : -1;
      }
    }
  }
  if (t === S.CENTER) {
    const i = x.cell;
    v.key.add(i);
    v.keyLabel = 'This square';
    v.center![i] = maskOf(x.notes!);
    if (kind === 'explain') x.notes!.forEach((d) => v.markNew!.add(i + ':' + d));
    if (kind === 'notes') {
      if (learn && ex === 0)
        unitsOfCell(i).forEach((u) => {
          units[u]!.forEach((j) => j !== i && v.shade.add(j));
        });
      v.center![i] = maskOf(done ? x.notes! : [...task.notes]);
      if (done) x.notes!.forEach((d) => v.markNew!.add(i + ':' + d));
      v.active = done ? -1 : i;
    }
    if (place) {
      v.key.delete(i);
      v.given = [...x.b];
      x.land!.forEach(([j, d]) => {
        v.b[j] = v.given[j] = d;
        v.key.add(j);
      });
      v.keyLabel = 'Just landed';
      if (learn && !done) v.miss.add(i);
      v.active = done ? -1 : i;
      if (task.digit && !done) {
        v.b[i] = task.digit;
        v.center![i] = 0;
      }
      if (done && mv) {
        v.b[i] = mv.put![1];
        v.center![i] = 0;
        v.answer.add(i);
        v.placed = state === 'right' ? i : -1;
      }
    }
  }
  // hints, then the feedback's marks
  if (!o.noHints && hintHas(task, 'area') && f)
    v.outline.push(...f.focus, ...(place && f.line != null ? [f.line] : []));
  if (!o.noHints) hintMark(v, task);
  const M = task.fb?.marks;
  if (M) {
    (M.bad || []).forEach((i) => v.bad.add(i));
    (M.miss || []).forEach((i) => v.miss.add(i));
    (M.key || []).forEach((i) => v.key.add(i!));
    (M.outline || []).forEach((u) => v.outline.push(u));
    (M.ruled || []).forEach((i) => v.ruled.add(i));
    (M.markBad || []).forEach((id) => v.markBad!.add(id));
    if (M.links) v.clash = [...M.links];
    // a wrong square shows red, not as the selection
    if (M.bad?.includes(v.active)) v.active = -1;
  }
  // what can be tapped: any empty square for Find and the corner Place, the marked square for the center Place
  v.clickable = done
    ? new Set()
    : kind === 'find' || kind === 'spot'
      ? new Set(cells.filter((i) => !x.b[i]))
      : place
        ? new Set(t === S.CENTER ? [x.cell] : cells.filter((i) => !v.b[i] || i === task.cell))
        : new Set();
  return v;
}
export function boardView(task: Question, o: BoardViewOptions = {}): QuestionBoardView {
  if (task.x.t === S.CORNER || task.x.t === S.CENTER) return marksView(task, o);
  const { kind, x, mode, state } = task,
    t = x.t,
    f = x.facts,
    mv = x.move,
    learn = mode === 'learn';
  const done = state !== 'open';
  const why = kind === 'explain',
    whyMarks = why && (done || (!o.noHints && hintHas(task, 'area')));
  const showPattern = kind === 'cut' || whyMarks;
  const v = blankView([...x.b], x.m ? [...x.m] : emptyNotes());
  v.given = x.b;
  const ex = learn ? task.example : 3;
  // scaffolding
  if (t === S.SCAN && (kind === 'find' || kind === 'spot' || kind === 'explain')) v.outline.push(x.unit);
  // a why question starts with the digit and its area: the blockers (the reason) come with its hint, and the answer
  if (
    t === S.SCAN &&
    ((kind === 'find' && ex === 0) || (done && mv) || (kind === 'explain' && !o.noHints && hintHas(task, 'area')))
  ) {
    const ev = x.evidence;
    ev!.blockers.forEach((i) => v.key.add(i));
    ev!.blocked.forEach((i) => v.ruled.add(i));
    v.links = ev!.links;
  }
  if (t === S.SCAN && kind === 'spot' && done) {
    const ev = x.evidence;
    ev!.blockers.forEach((i) => v.key.add(i));
    ev!.blocked.forEach((i) => v.ruled.add(i));
    v.links = ev!.links;
  }
  if (t === S.NOTES || kind === 'notesMulti') {
    if (kind === 'notesMulti') {
      for (const i of task.cells!) {
        v.key.add(i);
        v.m[i] = maskOf([...task.notesBy![i]!]);
      }
    } else {
      v.key.add(x.cell);
      if (kind === 'notes') v.m[x.cell] = maskOf(done ? x.notes! : [...task.notes]);
      else if (kind === 'spot') {
        v.m[x.cell] = maskOf(x.shownNotes!);
      } else v.m[x.cell] = maskOf(x.notes!);
      if (learn && ex === 0 && !why)
        unitsOfCell(x.cell).forEach((u) => {
          units[u]!.forEach((i) => i !== x.cell && v.shade.add(i));
        });
    }
  }
  if (t === S.HIDDEN_SINGLE && kind === 'find' && ex === 0) v.outline.push(f!.unit!);
  if (t === S.STRONG) {
    if (!x.anyLink || done) v.outline.push(x.unit);
    v.outlineLabel = 'The area';
    v.keyLabel = 'The two ends';
    if ((kind === 'find' && ex === 0) || whyMarks || done)
      v.hiNotes = new Set(
        units[x.unit]!.filter((i) => !x.b[i] && x.m![i]! & bit(x.digit)).map((i) => i + ':' + x.digit),
      );
    if (why && mv) mv.key.forEach((i) => v.key.add(i));
    if ((showPattern || done) && mv) v.chains = [[mv.key[0]!, mv.key[1]!, x.digit]];
  }
  if (t === S.NAKED_SINGLE && kind === 'find' && ex === 0) v.outline.push(f!.focus[0]!);
  if (t === S.ELIM && x.placed! >= 0 && (!why || whyMarks)) v.key.add(x.placed!);
  if (t === S.ELIM) v.placed = -1;
  if (SUBSET_SKILLS.has(t) && kind === 'find' && ex <= 1) v.outline.push(f!.unit!);
  if (t === S.POINTING && kind === 'find' && ex === 0) v.outline.push(f!.box!);
  if (t === S.BOXLINE && kind === 'find' && ex === 0) v.outline.push(f!.line!);
  if (FISH_SKILLS.has(t) && kind === 'find' && ex === 0) v.outline.push(...f!.shape!.baseU);
  if (FISH_SKILLS.has(t) && f) {
    v.keyLabel = t === S.XWING ? 'Corners' : 'Pattern squares';
    v.outlineLabel = 'Base ' + f.shape!.baseKind + 's';
  }
  // named roles in the legend
  if (f && ERASE_ZONE_SKILLS.has(t)) {
    v.redLabel = 'Erase zone';
    v.keyLabel ??= (
      {
        [S.NAKED_SUBSET]: 'The group',
        [S.HIDDEN_SUBSET]: 'The group',
        [S.POINTING]: 'The pattern squares',
        [S.BOXLINE]: 'The pattern squares',
        [S.XYWING]: 'Pivot and wings',
        [S.XYZWING]: 'Pivot and wings',
        [S.WWING]: 'Wings and link',
        [S.ER]: 'Box and link',
      } as Partial<Record<Technique, string>>
    )[t];
  }
  if ((t === S.XYWING || t === S.XYZWING) && kind === 'find' && ex === 0) v.miss.add(f!.pivot!);
  if (t === S.WWING && kind === 'find' && ex === 0) f!.ww!.wings.forEach((i) => v.miss.add(i));
  if (t === S.ER && kind === 'find' && ex === 0) {
    v.outline.push(f!.er!.boxU);
    v.outlineLabel = 'The box';
    v.hiNotes = new Set(f!.er!.box.map((i) => i + ':' + f!.digit));
  }
  if (t === S.COLORING && kind === 'find' && ex === 0)
    v.hiNotes = new Set(f!.colour!.cells.map((i) => i + ':' + f!.digit));
  if (t === S.KITE && kind === 'find' && ex === 0) {
    const k = f!.kite!;
    v.outline.push(k.rowU!, k.colU);
    v.hiNotes = new Set(
      [k.rowU, k.colU]
        .flatMap((u) => units[u!]!)
        .filter((i) => !x.b[i] && x.m![i]! & bit(f!.digit!))
        .map((i) => i + ':' + f!.digit),
    );
  }
  if (t === S.SKYSCRAPER && kind === 'find' && ex === 0) {
    v.outline.push(...f!.sky!.baseU);
    v.hiNotes = new Set(
      f!
        .sky!.baseU.flatMap((u) => units[u]!)
        .filter((i) => !x.b[i] && x.m![i]! & bit(f!.digit!))
        .map((i) => i + ':' + f!.digit),
    );
  }
  // Why starts with the prompt's targets. Hint and Answer add the pattern that explains them.
  if (showPattern && mv && t !== S.ELIM && t !== S.SCAN && t !== S.NOTES) mv.key.forEach((i) => v.key.add(i));
  // Strong links: the question is about the link, so its two squares and the line between them stay on the board.
  if (why && t === S.STRONG && mv) {
    mv.key.forEach((i) => v.key.add(i));
    v.chains = [[mv.key[0]!, mv.key[1]!, x.digit]];
  }
  if (kind === 'cut' && learn && task.example === 0 && f?.focus)
    v.outline.push(...f.focus.filter((u) => mv!.cut.some(([i]) => units[u]!.includes(i))));
  if (kind === 'explain') {
    if (mv?.put && (t === S.NAKED_SINGLE || t === S.HIDDEN_SINGLE) && !done) {
      v.key.add(mv.put[0]);
      v.hiNotes = new Set([mv.put.join(':')]);
      v.keyLabel = 'This square';
    } else if (mv?.put) {
      v.ghost = mv.put;
    } else if (t === S.NOTES) {
      v.ghostMissing = [x.cell, task.opts && x.askDigit];
    } else if (mv) mv.cut.forEach((c) => v.red.add(c.join(':')));
  }
  // user input
  if (['find', 'spot'].includes(kind)) task.sel.forEach((i) => v.picked.add(i));
  if (kind === 'cut') {
    task.cuts.forEach((id) => v.marked.add(id));
    v.active = task.cell;
  }
  if (kind === 'place') {
    v.active = task.cell;
    if (task.cell >= 0 && task.digit && !done) {
      v.b[task.cell] = task.digit;
      v.m[task.cell] = 0;
    }
    if (learn && t !== S.TOGETHER && !done) v.miss.add(mv!.put![0]);
  }
  if (kind === 'notes') v.active = x.cell;
  if (kind === 'notesMulti') v.active = task.cell;
  // hints
  if (!o.noHints && hintHas(task, 'area') && f) v.outline.push(...(kind === 'explain' ? whyFocus(x) : f.focus));
  if (!o.noHints && kind === 'notesMulti' && hintHas(task, 'area')) {
    const i = notesMultiTarget(task);
    if (i >= 0) v.outline.push(...cellUnits(i));
  }
  if (!o.noHints) hintMark(v, task);
  // results
  if (done && mv) {
    if (kind === 'find' || (kind === 'spot' && x.kind !== 'none' && t !== S.NOTES)) {
      if (mv.put && SINGLE_SQUARE_ANSWERS.has(t)) {
        v.answer.add(mv.put[0]);
      } else mv.key.forEach((i) => v.answer.add(i));
      v.picked.clear();
      if (t === S.SCAN && mv.put) v.ghost = mv.put;
    }
    if (kind === 'cut') {
      mv.cut.forEach((c) => v.red.add(c.join(':')));
      v.marked.clear();
      if (state === 'right') {
        v.cutDone = true;
        v.gone = new Set(v.red);
      }
    }
    if (kind === 'place') {
      v.b[mv.put![0]] = mv.put![1];
      v.m[mv.put![0]] = 0;
      v.answer.add(mv.put![0]);
      v.placed = state === 'right' ? mv.put![0] : -1;
    }
    if (kind === 'explain' && mv.put) {
      v.ghost = null;
      v.b[mv.put[0]] = mv.put[1];
      v.answer.add(mv.put[0]);
    }
    if (kind === 'order') {
      mv.key.forEach((i) => v.key.add(i));
      mv.cut.forEach((c) => v.red.add(c.join(':')));
      if (mv.put) v.answer.add(mv.put[0]);
    }
  }
  if (done && kind === 'spot' && x.kind === 'none' && t === S.TOGETHER && x.single) {
    v.answer.add(x.single.put![0]);
  }
  // Simple Coloring: show both colors and outline the conflict when one color clashes.
  if (t === S.COLORING && f && (showPattern || (done && mv))) {
    colourRoles(v, f.colour!, f.digit!);
    mv!.key.forEach((i) => {
      v.key.delete(i);
      v.answer.delete(i);
    });
    if (f.colour!.rule === 'wrap') v.outline.push(f.colour!.clash!.u);
  }
  if ((t === S.XYWING || t === S.XYZWING) && f && (showPattern || (done && mv))) {
    xyzRoles(v, f);
    mv!.key.forEach((i) => {
      v.key.delete(i);
      v.answer.delete(i);
    });
  }
  if (t === S.WWING && f && (showPattern || (done && mv))) {
    wwRoles(v, f.ww!);
    mv!.key.forEach((i) => {
      v.key.delete(i);
      v.answer.delete(i);
    });
  }
  if (t === S.ER && f && (showPattern || (done && mv))) {
    erRoles(v, f.er!, f.digit!);
    mv!.key.forEach((i) => {
      v.key.delete(i);
      v.answer.delete(i);
    });
  }
  if (t === S.KITE && f && (showPattern || (done && mv))) {
    kiteRoles(v, f.kite!, f.digit!);
    mv!.key.forEach((i) => {
      v.key.delete(i);
      v.answer.delete(i);
    });
  }
  if (t === S.SKYSCRAPER && f && (showPattern || (done && mv))) {
    skyRoles(v, f.sky!, f.digit!);
    f.sky!.floor.concat(f.sky!.roof).forEach((i) => {
      v.key.delete(i);
      v.answer.delete(i);
    });
  }
  // feedback marks
  const fb = task.fb;
  if (fb?.marks) {
    const M = fb.marks;
    (M.bad || []).forEach((i) => v.bad.add(i));
    (M.miss || []).forEach((i) => v.miss.add(i));
    (M.key || []).forEach((i) => v.key.add(i!));
    (M.badNotes || []).forEach((id) => v.badNotes.add(id));
    (M.missNotes || []).forEach((id) => v.red.add(id));
    (M.outline || []).forEach((u) => v.outline.push(u));
    (M.ruled || []).forEach((i) => v.ruled.add(i));
    v.missingNotes = new Set(M.missingNotes || []);
    if (M.links) v.clash = [...M.links];
  }
  // clickable cells
  if (state !== 'open') v.clickable = new Set();
  else if (kind === 'find' || (kind === 'spot' && spotTaps(t)))
    v.clickable = new Set(cells.filter((i) => !x.b[i] || t === S.ELIM));
  else if (kind === 'cut') v.clickable = new Set(cells.filter((i) => !v.b[i] && v.m[i]));
  else if (kind === 'place' && !(learn && t !== S.TOGETHER)) v.clickable = new Set(cells.filter((i) => !x.b[i]));
  else if (kind === 'notesMulti') v.clickable = new Set(task.cells);
  else v.clickable = new Set();
  if (t === S.SCAN && kind !== 'explain') v.m = emptyNotes();
  return v;
}
