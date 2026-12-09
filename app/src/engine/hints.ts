import { findInstances, findTarget, spotTaps } from './prompts';
import { FISH_SKILLS, S, SPOT_ONE_DIGIT, SUBSET_SKILLS } from './curriculum';
import { aN, hash, list, numWord, unitName, unitsOfCell } from './words';
import { LOOK, fishLook, techLabel } from './lessons';
import { areaList, lineList } from './facts';
import { candidates, units, values } from './solver';
import { sameSet } from './check';
/* eslint-disable @typescript-eslint/no-non-null-assertion, @typescript-eslint/restrict-plus-operands -- Question invariants and legacy message interpolation. */
import type { Technique } from './curriculum';
import type { Hint, Position, Question } from './question';

// The hint ladder for individual questions.

/* ============================================================
   Tiered hints for questions (warm-up, Practice, Spot practice)
   ============================================================ */
// A question's hint ladder, in order: 'look' (what to look for), 'area' (where: the area outlined), 'one' (one square
// of the pattern marked). A rung that would only repeat the question, or what the board already shows, is left out,
// and the last rung never gives the whole answer: Answer does that, and Check stays until then.
// Yes-or-no questions, and tasks with no move to point at (writing notes in Use it), only get 'look'. A why question
// gets one rung, 'why': a plain Hint that names and outlines the area to look at (it counts as 'area' on the board).
// Its button says Hint, as it's the only one.
export function hintRungs(task: Question): Hint[] {
  const { kind, x, mode } = task,
    t = x.t,
    f = x.facts,
    learn = mode === 'learn';
  // writing every purple square's notes: how to work one out, then the next square to fix (outlined)
  if (kind === 'notesMulti') return ['look', 'area'];
  if (!f || (kind === 'spot' && !spotTaps(t))) return ['look'];
  if (kind === 'place' && (t === S.CORNER || t === S.CENTER)) return ['look', 'area'];
  // a naked single's square is given (outlined): its own notes are the clue, not its box
  if (kind === 'place' && learn && t === S.NAKED_SINGLE) return ['look'];
  if (kind === 'explain') return whyFocus(x).length ? ['why'] : [];
  const finding = kind === 'find' || kind === 'spot',
    ex0 = learn && task.example === 0;
  const out: Hint[] = [];
  // what to look for: not when the pattern or the square is given, nor on the warm-up's first example, whose question
  // already says it (unless there's a way to count it, for one digit)
  const given = kind === 'cut' || (kind === 'place' && learn && t !== S.TOGETHER);
  if (!given && !(ex0 && finding && !LOOK_ONE[t]) && !(ex0 && kind === 'notes')) out.push('look');
  // where to look: not when the board already outlines it (or shades it, on the first notes example). A why question
  // always gets it: it's that question's one hint before the answer, naming the area to look at.
  const shown = initialOutline(task);
  if (f.focus.length && !f.focus.every((u) => shown.includes(u)) && !(ex0 && kind === 'notes')) out.push('area');
  if (hintCell(task)! >= 0) out.push('one');
  // an Erase question whose board already shows everything the rungs above would (the pattern, its area, and erases
  // in one square) still gets one hint: where its erases can be
  if (!out.length && kind === 'cut') out.push('look');
  return out;
}
export const maxHint = (task: Question) => hintRungs(task).length;
// Has the player been given this rung yet (and the question is still open)?
export const hintHas = (task: Question, r: Hint) =>
  task.state === 'open' &&
  hintRungs(task)
    .slice(0, task.hint)
    .some((h) => h === r || (r === 'area' && h === 'why'));
// The areas a why question's hint outlines: the pattern's areas; for a naked single, its row, column and box (the
// reason is all three together).
export const whyFocus = (x: Position) =>
  x.t === S.NAKED_SINGLE && x.move ? unitsOfCell(x.move.put![0]) : (x.facts?.focus ?? []);
// The one square the last hint marks: a square of the pattern for Find questions (never when the answer is one
// square, as that would be the answer), a square with a note to erase when the erases span more than one square, a
// square of the pattern on Order questions. Never on Place questions. Picked per board, so it stays put.
export function hintCell(task: Question) {
  const { kind, x, mode } = task,
    t = x.t,
    mv = x.move;
  if (!mv) return -1;
  const pick = (a: number[]) => (a.length ? a[hash(x.id + 'one') % a.length] : -1);
  if (kind === 'find' || (kind === 'spot' && spotTaps(t))) {
    const k = findTarget(t, mv);
    return k.length > 1
      ? pick(
          k.filter(
            (i) =>
              !(
                mode === 'learn' &&
                task.example === 0 &&
                (((t === S.XYWING || t === S.XYZWING) && i === x.facts!.pivot) ||
                  (t === S.WWING && x.facts!.ww?.wings.includes(i)))
              ),
          ),
        )
      : -1;
  }
  // a Place question's square is its answer (a naked single) or the whole find (a hidden single): never marked
  if (kind === 'place') return -1;
  // a square with a note to erase, unless they're all purple already (hidden groups erase inside the group), and never
  // when the erase is in one square: that square would be the answer
  if (kind === 'cut') {
    const sq = [...new Set(mv.cut.map((c) => c[0]))];
    return sq.length > 1 ? pick(sq.filter((i) => !mv.key.includes(i))) : -1;
  }
  if (kind === 'order') return pick(mv.key);
  return -1;
}
// The marked square: purple, or a purple ring where purple already means something else on the board.
// "Where to look" for naked and hidden groups goes by the group's size (pair, triple, quad), as the question does.
// A Find question with several groups on the board asks for any of them, so its hint covers them all (LOOK).
// "Where to look" on a level-1 board that shows one digit's notes: name the digit instead of "pick a digit".
export const LOOK_ONE: Partial<Record<Technique, (d: number, x: Position) => string>> = {
  [S.HIDDEN_SINGLE]: (d) =>
    'Pick a box (or row, or column) and count its ' + d + ' notes. If there is just one, that is your hidden single.',
  [S.POINTING]: (d) =>
    'Go box by box. Check whether all the ' + d + ' notes inside the box sit on one row or one column.',
  [S.BOXLINE]: (d) =>
    'Go row by row (then column by column). Check whether all the ' + d + ' notes on that line sit inside one box.',
  [S.XWING]: (d, x) => fishLook(S.XWING, x.move ? x.facts?.shape?.baseKind : undefined, d),
  [S.SWORDFISH]: (d, x) => fishLook(S.SWORDFISH, x.move ? x.facts?.shape?.baseKind : undefined, d),
  [S.SKYSCRAPER]: (d) =>
    'Find two rows (or columns) where ' +
    d +
    ' has exactly two notes. Check whether one end of each lines up and the other doesn’t.',
  [S.KITE]: (d) =>
    'Find a row and a column with exactly two ' +
    d +
    ' notes each. Check whether one end of each sits in the same box.',
  [S.COLORING]: (d) =>
    'Look for a strong link on ' +
    d +
    '. Find a row, column or box with exactly two ' +
    d +
    ' notes, then follow the links from those squares.',
  [S.ER]: (d) =>
    'Go box by box. Look for a box whose ' +
    d +
    ' notes all sit in one row and one column. Then find a strong link on ' +
    d +
    ' in line with one of them.',
};

export const GROUP_LOOK: Partial<Record<Technique, (k: number) => string>> = {
  [S.NAKED_SUBSET]: (k) =>
    k === 2
      ? 'Look for two squares in the same row, column or box with exactly the same two notes, like 4 7 and 4 7.'
      : 'Look for ' +
        numWord(k) +
        ' squares in the same row, column or box that hold only ' +
        numWord(k) +
        ' digits between them, like ' +
        (k === 3 ? '4 7, 7 9 and 4 7 9' : '1 4, 4 7, 7 9 and 1 9') +
        '. Not every square needs all ' +
        numWord(k) +
        '.',
  [S.HIDDEN_SUBSET]: (k) =>
    'Pick a row, column or box and count where each digit can go. Look for ' +
    numWord(k) +
    ' digits that only fit in the same ' +
    numWord(k) +
    ' squares' +
    (k === 2 ? '.' : '. Each digit doesn’t have to be in all ' + numWord(k) + '.'),
};
export function lookText(task: Question) {
  const x = task.x,
    t = x.t,
    finding = task.kind === 'find' || task.kind === 'spot';
  if ((t === S.XWING || t === S.SWORDFISH) && x.move) return fishLook(t, x.facts!.shape!.baseKind);
  if (x.anyLink) return 'Pick a row, column or box and count its ' + x.digit + ' notes. A strong link has exactly two.';
  return GROUP_LOOK[t] && x.move && !(finding && findInstances(x).length > 1)
    ? GROUP_LOOK[t](x.move.key.length)
    : LOOK[t];
}
// Find names a digit in Simple Coloring, on level-1 Spot boards, and in some warm-up examples.
export const namedDigit = (task: Question) =>
  task.only ||
  (task.kind === 'find' &&
  (task.x.t === S.COLORING || (task.mode === 'learn' && task.example <= 1 && SPOT_ONE_DIGIT.has(task.x.t)))
    ? task.x.facts?.digit
    : 0) ||
  0;
// The lines that cross an area, where the digits that rule its squares out sit.
export const crossers = (u: number) => (u < 9 ? 'columns and boxes' : u < 18 ? 'rows and boxes' : 'rows and columns');
// The first hint when the question already names the digit, the area or both: it starts from them instead of
// "pick a digit" or "pick a box". Null when the question names neither.
export function namedLook(task: Question) {
  const { x, kind, mode, example: e } = task,
    t = x.t,
    f = x.facts,
    mv = x.move;
  if (!mv || !(kind === 'find' || kind === 'spot')) return null;
  if (t === S.SCAN)
    return (
      'Find the ' +
      x.digit +
      's in the ' +
      crossers(x.unit) +
      ' that cross ' +
      unitName(x.unit) +
      '. Each one rules out squares there. Look for the one square left.'
    );
  if (t === S.CORNER)
    return (
      'Find the ' +
      x.digit +
      's in the rows and columns that cross ' +
      unitName(x.unit) +
      '. Each one rules out squares in the box. Mark the squares left.'
    );
  if (mode !== 'learn' || kind !== 'find') return null;
  const n = f!.digit,
    k = mv.key.length;
  if (e === 0) {
    if (t === S.HIDDEN_SINGLE)
      return 'Look only inside ' + unitName(f!.unit!) + ' (outlined). Which square there still has ' + aN(n) + ' note?';
    if (t === S.POINTING)
      return 'Find the ' + n + ' notes inside ' + unitName(f!.box!) + '. Do they all sit on one row or one column?';
    if (t === S.BOXLINE)
      return 'Find the ' + n + ' notes in ' + unitName(f!.line!) + '. Do they all sit inside one box?';
    if (FISH_SKILLS.has(t))
      return (
        'Find the ' +
        n +
        ' notes in ' +
        lineList(f!.shape!.baseKind, f!.shape!.bases!) +
        '. Each ' +
        f!.shape!.baseKind +
        ' has just ' +
        (t === S.XWING ? 'two' : 'two or three') +
        '.'
      );
    if (t === S.SKYSCRAPER)
      return (
        'Find the ' +
        n +
        ' notes in ' +
        lineList(f!.sky!.baseKind, f!.sky!.bases) +
        '. Each ' +
        f!.sky!.baseKind +
        ' has just two.'
      );
    if (t === S.KITE)
      return (
        'Find the ' +
        n +
        ' notes in ' +
        unitName(f!.kite!.rowU!) +
        ' and ' +
        unitName(f!.kite!.colU) +
        '. Each has just two.'
      );
    if (t === S.ER)
      return (
        'The box’s ' +
        n +
        ' notes sit in one row and one column. Look along both, outside the box, for a line with just two ' +
        n +
        ' notes.'
      );
    if (t === S.COLORING) return 'Every square with a circled ' + n + ' is part of the chain.';
  }
  if (e === 1) {
    if (t === S.HIDDEN_SUBSET)
      return (
        'Count where each digit can go in ' +
        unitName(f!.unit!) +
        '. Look for ' +
        numWord(k) +
        ' digits that only fit in the same ' +
        numWord(k) +
        ' squares.'
      );
    if (t === S.STRONG)
      return 'Count the ' + x.digit + ' notes in ' + unitName(x.unit) + '. A strong link has exactly two.';
  }
  return null;
}
// An Erase question's one hint: where the pattern's erases can be.
export function cutLook(task: Question) {
  const x = task.x,
    t = x.t,
    f = x.facts;
  if (t === S.HIDDEN_SUBSET)
    return 'The purple squares have to hold ' + list(f!.group) + '. Which of their notes are something else?';
  if (t === S.XYZWING)
    return (
      'Only a square that sees the pivot and both wings can lose its ' + f!.digit + '. Which squares see all three?'
    );
  if (t === S.XYWING)
    return 'Only a square that sees both wings can lose its ' + f!.digit + '. Which squares see both?';
  return 'Which notes does the pattern rule out? Check every square it reaches.';
}
// The first purple square whose notes are wrong or missing (in board order), or -1 when they're all right.
export const notesMultiTarget = (task: Question) => {
  const m = candidates(task.x.b);
  return task.cells!.find((i) => !sameSet(task.notesBy![i]!, values(m[i]!))) ?? -1;
};
export const cellUnits = (i: number) => [
  Math.floor(i / 9),
  9 + (i % 9),
  18 + Math.floor(i / 27) * 3 + Math.floor((i % 9) / 3),
];
export function hintText(task: Question) {
  const x = task.x,
    f = x.facts,
    r = hintRungs(task)[Math.min(task.hint, maxHint(task)) - 1];
  if (task.kind === 'notesMulti') {
    if (r === 'look')
      return 'For the purple square, go through 1 to 9 and drop any digit already in its row, column or box.';
    const i = notesMultiTarget(task);
    return i < 0
      ? 'All the notes are right. Check them.'
      : 'Look in ' + list(cellUnits(i).map(unitName)) + ' (outlined).';
  }
  const marks = task.kind === 'place' && (x.t === S.CORNER || x.t === S.CENTER);
  if (r === 'look') {
    // naming the technique is fine once the question is how to use it, never when it asks which one. With one digit
    // in view (a level-1 Spot board, the warm-up's first example) the hint counts that digit.
    if (task.kind === 'place' && task.mode === 'learn' && x.t === S.NAKED_SINGLE)
      return 'Look at the outlined square’s notes. Only one is left.';
    if (task.kind === 'cut') return cutLook(task);
    const named = namedLook(task);
    if (named) return named;
    const one = namedDigit(task);
    if (one && LOOK_ONE[x.t]) return LOOK_ONE[x.t]!(one, x);
    if (marks)
      return x.t === S.CORNER
        ? 'Look at the new ' + x.digit + ' (purple). Which corner marks can it see?'
        : 'Look at the new ' +
            (x.land!.length === 1 ? 'digit' : 'digits') +
            ' (purple). Which center ' +
            (x.land!.length === 1 ? 'mark does it' : 'marks do they') +
            ' rule out?';
    return (
      (x.move && x.t === S.TOGETHER && task.kind === 'place' ? 'Look for ' + aN(techLabel(x.move)) + '. ' : '') +
      lookText(task)
    );
  }
  if (r === 'why') {
    const U = whyFocus(x);
    // the board already outlines the area on these: say what to check in it
    if (x.t === S.SCAN || x.t === S.CORNER)
      return (
        'Check the other empty squares in ' +
        unitName(x.unit) +
        ' one by one. What stops each of them from being ' +
        aN(x.digit) +
        '?'
      );
    if (x.t === S.STRONG) return 'Count the ' + x.digit + ' notes in ' + unitName(x.unit) + ' (outlined).';
    return x.t === S.COLORING
      ? 'Follow the chain’s strong links through the outlined areas.'
      : U.length > 3
        ? 'Look in the outlined areas.'
        : 'Look in ' + list(U.map(unitName)) + ' (outlined).';
  }
  if (r === 'area') {
    if (marks)
      return 'Look in ' + list([...f!.focus, ...(f!.line != null ? [f!.line] : [])].map(unitName)) + ' (outlined).';
    return x.t === S.COLORING
      ? 'Try the ' + f!.digit + 's. Follow their strong links through the outlined areas.'
      : 'Look in ' + areaList(f!.focus) + ' (outlined).';
  }
  if (r === 'one') {
    if (task.kind === 'cut') return 'One square with a note to erase is marked. Find the rest.';
    if (task.kind === 'order') return 'One square of the pattern is marked.';
    return (
      'One of its squares is marked. Find the ' + (findTarget(x.t, x.move!).length === 2 ? 'other one' : 'rest') + '.'
    );
  }
  return '';
}

// Areas already outlined before applying hints. Keep the feedback marks as the last layer.
export function initialOutline(task: Question): number[] {
  const { kind, x, mode, state } = task;
  const { t, move, facts: f } = x;
  const ex = mode === 'learn' ? task.example : 3;
  const outline: number[] = [];
  if (t === S.CORNER) outline.push(x.unit);
  if (t === S.SCAN && ['find', 'spot', 'explain'].includes(kind)) outline.push(x.unit);
  if (t === S.STRONG && (!x.anyLink || state !== 'open')) outline.push(x.unit);
  if (kind === 'find' && f) {
    if ((t === S.HIDDEN_SINGLE && ex === 0) || (SUBSET_SKILLS.has(t) && ex <= 1)) outline.push(f.unit!);
    if (ex === 0) {
      if (t === S.NAKED_SINGLE) outline.push(f.focus[0]!);
      if (t === S.POINTING) outline.push(f.box!);
      if (t === S.BOXLINE) outline.push(f.line!);
      if (FISH_SKILLS.has(t)) outline.push(...f.shape!.baseU);
      if (t === S.ER) outline.push(f.er!.boxU);
      if (t === S.KITE) outline.push(f.kite!.rowU!, f.kite!.colU);
      if (t === S.SKYSCRAPER) outline.push(...f.sky!.baseU);
    }
  }
  if (kind === 'cut' && ex === 0 && f && move) {
    outline.push(...f.focus.filter((u) => move.cut.some(([i]) => units[u]!.includes(i))));
  }
  if (t === S.COLORING && f?.colour?.rule === 'wrap' && (kind === 'cut' || (state !== 'open' && move))) {
    outline.push(f.colour.clash!.u);
  }
  outline.push(...(task.fb?.marks.outline ?? []));
  return outline;
}
