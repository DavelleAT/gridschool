import { skillName, techLabel } from './lessons';
import {
  bit,
  box,
  candidates,
  cells,
  col,
  colourChains,
  digits,
  findMoves,
  movesFor,
  peers,
  row,
  size,
  units,
  values,
} from './solver';
import {
  aN,
  boxOf,
  cap,
  cellName,
  colOf,
  hash,
  list,
  numWord,
  plural,
  rowOf,
  sharedKind,
  unitKind,
  unitName,
} from './words';
import { FISH_SKILLS, ONE_DIGIT_IDLE_SHAPES, S, SUBSET_SKILLS, logicOrder } from './curriculum';
import { colourName, commonUnits, erShape, kiteShape, lineList, skyShape, wwShape } from './facts';
import { erWide } from './spot-stream';
import { blockersOf } from './position';
import { findAdopt, findTarget, spotTaps } from './prompts';
import { namedDigit } from './hints';
/* eslint-disable @typescript-eslint/no-non-null-assertion, @typescript-eslint/restrict-plus-operands -- Question invariants and legacy message interpolation. */
import type { Technique } from './curriculum';
import type { Position, Question, FeedbackMarks } from './question';
type PositionShape = Pick<Position, 't' | 'b' | 'm'>;
interface LookAlike {
  cap: string;
  empty?: boolean;
  units: number[];
  shade: number[];
  circle: string[];
  only: number;
}
interface FeedbackDetails {
  text?: string | undefined;
  marks: FeedbackMarks;
}

// Answer checking, explanations and feedback.

/* ============================================================
   Checking answers. Every wrong answer gets a specific, highlighted reason.
   ============================================================ */
export const sameSet = <T>(set: ReadonlySet<T>, arr: readonly T[]) =>
  set.size === arr.length && arr.every((v) => set.has(v));
// Real pattern shapes on this board that erase nothing: the learner can tap one of these and be right about the shape.
export function idleShapes(x: PositionShape) {
  if (!skillName(x.t, 'idle') || !x.m) return [];
  const real = new Set(findMoves(x.b, x.m, x.t).map((mv) => mv.key.join(',')));
  const out = new Map<string, number[]>();
  for (const mv of findMoves(x.b, x.m, x.t, true))
    if (!mv.put && !mv.cut.length && !real.has(mv.key.join(','))) out.set(mv.key.join(','), mv.key);
  return [...out.values()];
}
// Look-alikes by size: the most compact shape first, so it's easy to see on the board.
export const spanOf = (k: number[]) =>
  (Math.max(...k.map(row)) - Math.min(...k.map(row)) + 1) * (Math.max(...k.map(col)) - Math.min(...k.map(col)) + 1);
export const compactFirst = (a: number[], b: number[]) => a.length - b.length || spanOf(a) - spanOf(b);
// The look-alike a walkthrough shows after its erase: one that shares no square with the real pattern or the
// notes it erases, so the two never get mixed up (none if every look-alike overlaps).
export function alikeShape(x: Position) {
  const mv = x.move,
    skip = new Set([...mv!.key, ...mv!.cut.map(([i]) => i)]);
  const ok = idleShapes(x).filter((k) => k.every((i) => !skip.has(i)) && alikeParts(x, k) && alikeHolds(x, k));
  // ones with squares to look at in the would-be erase area come first
  return (
    ok.sort((a, b) => Number(alikeParts(x, a)?.empty) - Number(alikeParts(x, b)?.empty) || compactFirst(a, b))[0] ??
    null
  );
}
// A look-alike's erase zone (the rest of the line or box, the other squares of its areas, the squares it shades, or
// for a hidden group its own squares) with every candidate the placed digits allow written in: still nothing to erase.
function alikeHolds(x: Position, k: number[]) {
  const t = x.t,
    a = alikeParts(x, k)!,
    inU = (u: number) => (i: number) => units[u]!.includes(i),
    c = candidates(x.b),
    m = [...x.m!];
  const z =
    t === S.HIDDEN_SUBSET
      ? k
      : t === S.POINTING
        ? units[a.units[1]!]!.filter((i) => !inU(a.units[0]!)(i))
        : t === S.BOXLINE
          ? units[a.units[0]!]!.filter((i) => !inU(a.units[1]!)(i))
          : t === S.NAKED_SUBSET || FISH_SKILLS.has(t)
            ? cells.filter((i) => a.units.some((u) => inU(u)(i)) && !k.includes(i))
            : a.shade;
  for (const i of z) if (!x.b[i]) m[i] = m[i]! | c[i]!;
  return !findMoves(x.b, m, t).some((mv) => mv.cut.length && mv.key.join(',') === k.join(','));
}
// What a look-alike is made of and where it would erase: its caption, the areas to outline, the squares to
// shade (for shapes that erase from squares seeing several others), the notes to circle, the one digit to show.
export function alikeParts(x: PositionShape, k: number[]): LookAlike | null {
  const t = x.t,
    m = x.m,
    d = idleDigit(x, k),
    has = (i: number, n: number) => !!(m![i]! & bit(n)),
    name = 'Careful: these squares make ' + aN(skillName(t, 'shape', k.length));
  const circle = (D: number[]) => k.flatMap((i) => D.filter((n) => has(i, n)).map((n) => i + ':' + n));
  const seeAll = (cs: number[]) =>
    cells.filter((i) => !x.b[i] && !k.includes(i) && cs.every((c) => peers[c]!.includes(i)));
  // shapes that erase from squares seeing two or three of their squares: shade those squares
  const seeing = (
    cap: string,
    what: string,
    sh: number[],
    n: number,
    units: number[],
    end = ', so it erases nothing',
  ) => ({
    cap:
      cap +
      ', but ' +
      (sh.length
        ? 'squares that see ' + what + ' (shaded) have no ' + n + 's.'
        : 'no empty square sees ' + what + end + '.'),
    empty: !sh.length,
    units,
    shade: sh,
    circle: circle([n]),
    only: d,
  });
  if (t === S.NAKED_SUBSET) {
    const D = values(k.reduce((a, i) => a | m![i]!, 0)),
      us = commonUnits(k);
    return {
      cap:
        name +
        ' on ' +
        list(D) +
        ' in ' +
        list(us.map(unitName)) +
        ' too, but no other square there has ' +
        list(D, 'or') +
        ' notes to erase.',
      units: us,
      shade: [],
      circle: circle(D),
      only: 0,
    };
  }
  if (t === S.HIDDEN_SUBSET) {
    for (const u of commonUnits(k)) {
      const D = digits.filter((n) => k.some((i) => has(i, n)) && units[u]!.every((i) => k.includes(i) || !has(i, n)));
      if (D.length === k.length)
        return {
          cap: name + ' on ' + list(D) + ' in ' + unitName(u) + ' too, but they have no other notes to erase.',
          units: [u],
          shade: [],
          circle: circle(D),
          only: 0,
        };
    }
    return null;
  }
  if (t === S.XYWING || t === S.XYZWING)
    for (const P of k) {
      const W = k.filter((i) => i !== P),
        z = digits.find((n) => W.every((i) => has(i, n)) && has(P, n) === (t === S.XYZWING));
      if (!z || size(m![P]!) !== (t === S.XYZWING ? 3 : 2)) continue;
      const pd = values(m![P]!).filter((n) => n !== z);
      return {
        ...seeing(
          name +
            ' too (pivot ' +
            list((t === S.XYZWING ? [...pd, z] : pd).sort((a, b) => a - b)) +
            ', wings share ' +
            z +
            ')',
          t === S.XYZWING ? 'all three' : 'both wings',
          seeAll(t === S.XYZWING ? k : W),
          z,
          [],
          '',
        ),
        only: 0,
        circle: circle(values(k.reduce((a, i) => a | m![i]!, 0))),
      };
    }
  if (t === S.WWING) {
    const w = wwShape({ key: k }, m!);
    if (!w) return null;
    return {
      ...seeing(name + ' too', 'both wings', seeAll(w.wings), w.x!, [w.linkU]),
      only: 0,
      circle: [
        ...circle(w.pair).filter((id) => w.wings.includes(+id.split(':')[0]!)),
        ...w.ends.map((i) => i + ':' + w.y),
      ],
    };
  }
  if (!d) return null;
  const on = name + ' on ' + d;
  if (t === S.POINTING || t === S.BOXLINE) {
    const line = k.every((i) => row(i) === row(k[0]!)) ? rowOf(k[0]!) : colOf(k[0]!),
      bx = boxOf(k[0]!);
    return {
      cap: on + ' too, but the rest of ' + unitName(t === S.POINTING ? line : bx) + ' has no ' + d + 's to erase.',
      units: [bx, line],
      shade: [],
      circle: circle([d]),
      only: d,
    };
  }
  if (t === S.XWING || t === S.SWORDFISH) {
    const fish = (
      [
        [row, col, 'column', (c: number) => 9 + c],
        [col, row, 'row', (r: number) => r],
      ] as const
    ).find(([B]) => {
      const bs = new Set(k.map(B));
      return cells.every((i) => !bs.has(B(i)) || !has(i, d) || k.includes(i));
    });
    if (!fish) return null;
    const [, C, ck, U] = fish,
      cs = [...new Set(k.map(C))].sort((a, b) => a - b);
    return {
      cap: on + ' too, but ' + lineList(ck, cs) + ' have no other ' + d + 's to erase.',
      units: cs.map(U),
      shade: [],
      circle: circle([d]),
      only: d,
    };
  }
  if (t === S.SKYSCRAPER) {
    const sk = skyShape({ key: k });
    return seeing(on + ' too', 'both its roof squares', seeAll(sk.roof), d, [...sk.baseU]);
  }
  if (t === S.KITE) {
    const kt = kiteShape({ key: k });
    return seeing(on + ' too', 'both its free ends', seeAll(kt.ends.map((i) => i!)), d, [kt.rowU!, kt.colU]);
  }
  if (t === S.ER) {
    const e = erShape({ key: k }, m!, d);
    if (!e || !erWide({ key: k })) return null;
    const target = e.target;
    return {
      cap:
        on +
        ' too, but the square it would erase from (shaded) ' +
        (x.b[target] ? 'is already filled.' : 'has no ' + d + '.'),
      empty: !!x.b[target],
      units: [e.boxU, e.linkU],
      shade: [target],
      circle: circle([d]),
      only: d,
    };
  }
  if (t === S.COLORING) {
    const ch = colourChains(x.b, m!, d).find((c) => c.cells.length === k.length && c.cells.every((i) => k.includes(i)));
    if (!ch) return null;
    const sh = cells.filter(
      (i) => !x.b[i] && !k.includes(i) && ch.sides.every((s) => s.some((c) => peers[c]!.includes(i))),
    );
    return seeing(on + ' too', 'both of its colors', sh, d, []);
  }
  return null;
}
// The digit a single-digit look-alike is made of (0 for shapes made of several digits).
export function idleDigit(x: PositionShape, key: number[]) {
  if (!ONE_DIGIT_IDLE_SHAPES.has(x.t)) return 0;
  const k = key.join(',');
  return (
    digits.find(
      (d) =>
        key.every((i) => x.m![i]! & bit(d)) &&
        findMoves(
          x.b,
          x.m!.map((v) => v & bit(d)),
          x.t,
          true,
        ).some((mv) => mv.key.join(',') === k),
    ) ?? 0
  );
}
export const idleText = (t: Technique, key: number[], whole: boolean) =>
  (whole ? 'Those squares do make ' : 'That square is part of ') +
  aN(skillName(t, 'shape', key.length)) +
  ', but it doesn’t erase anything here.' +
  (whole ? ' Find one that does.' : '');
// A wrong or unfinished pick on a naked or hidden group Find question is judged on the squares picked, never
// against the answer (another group may be the one found, and the answer isn't shown yet): it doesn't say which
// picks are right or how big the group is.
export function groupPickText(x: Position, sel: ReadonlySet<number>) {
  const picked = [...sel],
    { b, m } = x,
    k = picked.length,
    yours = 'your ' + numWord(k) + ' squares',
    Yours = cap(yours),
    us = commonUnits(picked);
  if (k < 2) return 'A group needs at least two squares.';
  if (k > 4) return 'A group has at most four squares.';
  if (picked.some((i) => b[i])) return 'One of your squares is already filled.';
  if (!us.length) return Yours + ' aren’t in one row, column or box. A group’s squares all share one.';
  if (x.t === S.NAKED_SUBSET) {
    const D = values(picked.reduce((a, i) => a | m![i]!, 0));
    if (D.length > k)
      return (
        Yours +
        ' hold ' +
        numWord(D.length) +
        ' numbers: ' +
        list(D) +
        '. A naked group has as many numbers as squares.'
      );
    return 'Those squares don’t make a naked group here.';
  }
  // hidden: the digits with no other place than the picked squares, in the area that has the most
  const { u, H } = us
    .map((u) => ({
      u,
      H: digits.filter(
        (d) => picked.some((i) => m![i]! & bit(d)) && units[u]!.every((i) => picked.includes(i) || !(m![i]! & bit(d))),
      ),
    }))
    .sort((a, c) => c.H.length - a.H.length)[0]!;
  if (H.length >= k) return 'Those squares don’t make a hidden group here.';
  return (
    'In ' +
    unitName(u) +
    ', ' +
    (H.length
      ? 'only the ' +
        list(H) +
        ' ' +
        (H.length === 1 ? 'has' : 'have') +
        ' no other place than ' +
        yours +
        '. A hidden group needs ' +
        numWord(k) +
        ' numbers like that.'
      : 'every number in ' +
        yours +
        ' has another place too. A hidden group needs ' +
        numWord(k) +
        ' numbers that fit only in its squares.')
  );
}
// A wrong pick on "Find a strong link on 7" (any area): judged on the squares picked, never against the answer.
export function strongPickText(x: Position, sel: ReadonlySet<number>): { text: string; marks: FeedbackMarks } {
  const n = x.digit,
    picked = [...sel].sort((a, b) => a - b),
    none = picked.filter((i) => x.b[i] || !(x.m![i]! & bit(n)));
  if (none.length)
    return {
      text:
        'The red ' + plural(none.length, 'square') + ' ' + (none.length === 1 ? 'has' : 'have') + ' no ' + n + ' note.',
      marks: { bad: none },
    };
  if (picked.length < 2) return { text: 'A strong link is a pair of squares: tap both.', marks: {} };
  if (picked.length > 2) return { text: 'A strong link is just a pair of squares.', marks: {} };
  const us = commonUnits(picked);
  if (!us.length)
    return { text: 'Your two squares don’t share a row, column or box, so they can’t be a strong link.', marks: {} };
  const u = us[0],
    k = units[u!]!.filter((i) => !x.b[i] && x.m![i]! & bit(n)).length;
  return {
    text:
      cap(unitName(u!)) +
      ' has ' +
      numWord(k) +
      ' ' +
      n +
      ' notes (outlined), not two. A strong link needs exactly two.',
    marks: { outline: [u!] },
  };
}
// d: the digit the question already names (namedDigit), so the advice looks for it rather than "a digit"
export function whyNotCell(
  x: Position,
  i: number,
  sel: ReadonlySet<number> | null = null,
  d = 0,
): { text: string; marks: FeedbackMarks } {
  const { t, b, m, facts: f } = x,
    n = f?.digit;
  if (sel) {
    const idle = idleShapes(x).find((k) => k.includes(i) && k.every((j) => sel.has(j)));
    if (idle) return { text: idleText(t, idle, false), marks: { bad: [i] } };
  }
  if (t === S.SCAN) {
    if (!units[x.unit]!.includes(i))
      return {
        text: 'That square isn’t in ' + unitName(x.unit) + '. Stay inside the outlined ' + unitKind(x.unit) + '.',
        marks: { bad: [i] },
      };
    const bl = peers[i]!.filter((j) => b[j] === n);
    if (bl.length) {
      const k = bl[0];
      const kind = sharedKind(k!, i);
      return {
        text: 'That square can’t be ' + n + ': there’s already ' + aN(n) + ' in its ' + kind + ' (marked).',
        marks: { bad: [i], key: [k], links: [[k!, i]] },
      };
    }
  }
  if (t === S.CORNER) {
    if (!units[x.unit]!.includes(i))
      return {
        text: 'That square isn’t in ' + unitName(x.unit) + '. Stay inside the outlined box.',
        marks: { bad: [i] },
      };
    const k = peers[i]!.find((j) => b[j] === n);
    if (k !== undefined)
      return {
        text:
          'That square can’t be ' +
          n +
          ': ' +
          unitName(sharedKind(k, i) === 'row' ? rowOf(i) : sharedKind(k, i) === 'column' ? colOf(i) : boxOf(i)) +
          ' already has ' +
          aN(n) +
          ' (marked).',
        marks: { bad: [i], key: [k], links: [[k, i]] },
      };
  }
  if (t === S.STRONG) {
    if (!units[x.unit]!.includes(i))
      return {
        text: 'That square isn’t in ' + unitName(x.unit) + '. Stay inside the outlined ' + unitKind(x.unit) + '.',
        marks: { bad: [i] },
      };
    if (!(m![i]! & bit(n!)))
      return { text: 'That square has no ' + n + ' note, so the ' + n + ' can’t go there.', marks: { bad: [i] } };
  }
  if (t === S.NAKED_SINGLE)
    return {
      text:
        'That square has ' +
        numWord(size(m![i]!)) +
        ' notes (' +
        list(values(m![i]!)) +
        '). Look for one with a single note.',
      marks: { bad: [i] },
    };
  if (t === S.HIDDEN_SINGLE) {
    return {
      text:
        'That square isn’t a hidden single. Its ' +
        list(values(m![i]!)) +
        ' could ' +
        (size(m![i]!) > 1 ? 'each ' : '') +
        'still go elsewhere in its row, column and box. ' +
        (d
          ? 'Look for a row, column or box where the ' + d + ' has just one place.'
          : 'Look for a number with only one possible square in a row, column or box.'),
      marks: { bad: [i] },
    };
  }
  if (t === S.HIDDEN_SUBSET)
    return {
      text: 'That square isn’t part of a hidden group. Look for two, three or four numbers that can only go in the same few squares of one row, column or box.',
      marks: { bad: [i] },
    };
  if (t === S.POINTING || t === S.BOXLINE) {
    return {
      text:
        t === S.POINTING
          ? 'That square isn’t part of a pointing group. Look for a box where every ' +
            (d ? d + ' note' : 'note for one number') +
            ' sits in a single row or column.'
          : 'That square isn’t part of a box/line group. Look for a row or column where every ' +
            (d ? d + ' note' : 'note for one number') +
            ' sits inside one box.',
      marks: { bad: [i] },
    };
  }
  if (t === S.XWING || t === S.SWORDFISH) {
    return {
      text:
        'That square isn’t one of the ' +
        (t === S.XWING ? 'corners' : 'pattern squares') +
        '. ' +
        (d
          ? 'Look for ' +
            (t === S.XWING ? 'two' : 'three') +
            ' rows (or columns) where the ' +
            d +
            ' has only ' +
            (t === S.XWING ? 'two' : 'two or three') +
            ' notes, all lining up.'
          : 'Look for a number with only ' +
            (t === S.XWING ? 'two' : 'two or three') +
            ' notes in each of ' +
            (t === S.XWING ? 'two' : 'three') +
            ' rows (or columns), all lining up.'),
      marks: { bad: [i] },
    };
  }
  if (t === S.COLORING)
    return {
      text:
        'That square isn’t in the chain. Start from a square whose ' +
        x.facts!.digit +
        ' has a strong link, and keep following links until they run out.',
      marks: { bad: [i] },
    };
  if (t === S.KITE)
    return {
      text:
        'That square isn’t part of the kite. Look for ' +
        (d
          ? 'a row and a column with exactly two ' + d + ' notes each'
          : 'a number with exactly two notes in a row and two in a column') +
        ', where one end of each sits in the same box.',
      marks: { bad: [i] },
    };
  if (t === S.SKYSCRAPER) {
    return {
      text:
        'That square isn’t part of the Skyscraper. Look for ' +
        (d
          ? 'two rows (or columns) with exactly two ' + d + ' notes each'
          : 'a number with exactly two notes in each of two rows (or columns)') +
        ', where one end of each lines up and the other doesn’t.',
      marks: { bad: [i] },
    };
  }
  if (t === S.WWING)
    return {
      text: 'That square isn’t part of the W-Wing. Look for two squares with the same two notes that don’t see each other, and a strong link on one of those numbers with one end seeing each.',
      marks: { bad: [i] },
    };
  if (t === S.ER)
    return {
      text:
        'That square isn’t part of the Empty Rectangle. Look for a box whose ' +
        (d ? d + ' notes' : 'notes for one number') +
        ' sit in one row and one column, and a strong link on ' +
        (d || 'that number') +
        ' in line with one of them.',
      marks: { bad: [i] },
    };
  if (t === S.XYZWING)
    return {
      text: 'That square isn’t part of this wing. Look for a pivot with three notes, and two squares it sees with two notes each, both made from the pivot’s numbers.',
      marks: { bad: [i] },
    };
  if (t === S.XYWING)
    return {
      text: 'That square isn’t part of this wing. The pivot has two notes, and each wing shares one of them plus the same third number.',
      marks: { bad: [i] },
    };
  return { text: 'That square isn’t part of this move.', marks: { bad: [i] } };
}
export function whyKeepNote(x: Position, i: number, d: number) {
  const { t, move, facts: f } = x,
    first = move!.key[0];
  const need = move!.cut.some((c) => c[1] === d);
  let why = 'this pattern doesn’t rule it out';
  if (t === S.ELIM)
    why = !peers[first!]!.includes(i)
      ? 'that square doesn’t share a row, column or box with the new ' + x.digit
      : 'only ' + x.digit + ' notes go; other numbers stay';
  if (t === S.NAKED_SUBSET)
    why = move!.key.includes(i)
      ? 'that square is part of the group, so it keeps its own numbers'
      : !f!.group.includes(d)
        ? 'the group only uses ' + list(f!.group)
        : 'that square isn’t in the same row, column or box as the group';
  if (t === S.HIDDEN_SUBSET)
    why = move!.key.includes(i)
      ? d + ' is one of the numbers the group needs'
      : 'the erasing happens inside the pattern squares only';
  if (t === S.POINTING)
    why =
      box(i) === box(first!)
        ? 'that square is inside the box, where the ' + d + ' might still go'
        : !need
          ? 'the pattern is about ' + f!.digit + 's'
          : 'that square is off the line';
  if (t === S.BOXLINE)
    why =
      box(i) !== box(first!)
        ? 'that square is outside the box'
        : !need
          ? 'the pattern is about ' + f!.digit + 's'
          : 'that square is on the line, where the ' + d + ' might still go';
  if (t === S.XWING || t === S.SWORDFISH)
    why = move!.key.includes(i)
      ? 'that square is one of the ' +
        (t === S.XWING ? 'corners' : 'pattern squares') +
        ', where the ' +
        d +
        ' might still go'
      : !need
        ? 'the pattern is about ' + f!.digit + 's'
        : 'that square isn’t on one of the ' + f!.shape!.crossKind + 's the pattern covers';
  if (t === S.COLORING) {
    const c = f!.colour;
    why = !need
      ? 'the pattern is about ' + f!.digit + 's'
      : move!.key.includes(i)
        ? c!.rule === 'wrap'
          ? 'that square is ' +
            colourName(c!.side.get(i)) +
            ', and ' +
            colourName(c!.side.get(i)) +
            ' is the color that’s ' +
            f!.digit
          : 'that square is part of the chain itself'
        : 'that square doesn’t see both colors';
  }
  if (t === S.KITE)
    why = move!.key.includes(i)
      ? 'that square is part of the kite itself'
      : !need
        ? 'the pattern is about ' + f!.digit + 's'
        : 'that square doesn’t see both free ends';
  if (t === S.SKYSCRAPER)
    why = move!.key.includes(i)
      ? 'that square is part of the Skyscraper itself'
      : !need
        ? 'the pattern is about ' + f!.digit + 's'
        : 'that square doesn’t see both roof squares';
  if (t === S.XYZWING) {
    const P = f!.pivot;
    why = !need
      ? 'the pattern only erases ' + f!.digit + 's'
      : move!.key.includes(i)
        ? 'that square is part of the wing itself'
        : !peers[i]!.includes(P!)
          ? 'that square doesn’t see the pivot, and the ' + d + ' might be there'
          : 'that square doesn’t see both wings';
  }
  if (t === S.WWING)
    why = !need
      ? 'the pattern only erases ' + f!.digit + 's'
      : move!.key.includes(i)
        ? 'that square is part of the W-Wing itself'
        : 'that square doesn’t see both wings';
  if (t === S.ER) {
    const e = f!.er;
    why = !need
      ? 'the pattern is about ' + f!.digit + 's'
      : move!.key.includes(i)
        ? 'that square is part of the pattern itself'
        : !peers[i]!.includes(e!.ends[1]!)
          ? 'that square doesn’t see the far end of the link'
          : 'that square isn’t in ' + unitName(e!.farU) + ', the box’s other line';
  }
  if (t === S.XYWING)
    why = !need
      ? 'the wings force ' + aN(f!.digit) + ', not ' + aN(d)
      : move!.key.includes(i)
        ? 'that square is part of the wing itself'
        : 'that square doesn’t see both wings';
  return { text: 'Keep the ' + d + ' in the red-outlined square: ' + why + '.', marks: { badNotes: [i + ':' + d] } };
}
// "Do the purple square's notes need fixing?" on a board where they do: the wrong note (red, to erase, with the digit
// that rules it out in purple and its area outlined) or the missing one (dashed).
export function notesFix(x: Position) {
  const d = x.wrongNote,
    i = x.cell;
  if (x.shownNotes!.includes(d!)) {
    const u = blockersOf(x.b, i, d!)[0];
    return {
      text: d + ' shouldn’t be there: ' + unitName(u!) + ' already has ' + aN(d) + ' (marked).',
      marks: { missNotes: [i + ':' + d], key: [units[u!]!.find((j) => x.b[j] === d)], outline: [u!] },
    };
  }
  return {
    text: d + ' is missing (dashed): there’s no ' + d + ' in its row, column or box.',
    marks: { missingNotes: [i + ':' + d] },
  };
}
export function revealTask(task: Question) {
  const x = task.x,
    mv = x.move;
  task.state = 'shown';
  const marks: FeedbackMarks = {};
  // the answer itself is drawn by the board (green squares, red notes), so the marks only add the notes to erase
  if (mv?.cut.length && ['cut', 'explain', 'spot'].includes(task.kind))
    marks.missNotes = mv.cut.map((c) => c.join(':'));
  if (task.kind === 'notes')
    marks.missingNotes = x.notes!.filter((d) => !task.notes.has(d)).map((d) => x.cell + ':' + d);
  const right = task.opts?.all.find((o) => o.right)?.text;
  if (task.kind === 'spot' && x.t === S.NOTES && x.kind !== 'none') {
    const w = notesFix(x);
    task.fb = { ok: false, title: 'Here’s the answer', text: 'They need fixing. ' + w.text, marks: w.marks };
    return;
  }
  const text =
    task.kind === 'spot' && (x.kind === 'none' || !mv)
      ? noMoveText(x)
      : task.kind === 'explain' && right
        ? 'Look for the tick.'
        : task.kind === 'place' && x.facts?.whyPlace
          ? x.facts.whyPlace
          : task.kind === 'notes' && x.t !== S.CENTER
            ? 'The notes are ' + list(x.notes!) + '. ' + (x.facts?.why ?? '')
            : (x.facts?.why ?? '');
  task.fb = { ok: false, title: 'Here’s the answer', text, marks };
}
export function checkTask(task: Question) {
  const { kind, x } = task,
    t = x.t,
    finding = kind === 'find' || (kind === 'spot' && spotTaps(t));
  // a Find question takes any instance of the pattern on the board
  if ((kind === 'spot' && finding) || x.anyLink) findAdopt(x, task.sel);
  const mv = x.move,
    f = x.facts;
  let ok = false,
    fb: FeedbackDetails = { marks: {} };
  if (finding) {
    const extra = [...task.sel].filter((i) => !mv!.key.includes(i)),
      missed = mv!.key.filter((i) => !task.sel.has(i));
    ok = !extra.length && !missed.length;
    const idle = ok || !extra.length ? null : idleShapes(x).find((k) => sameSet(task.sel, k));
    if (idle) {
      if (t === S.NAKED_SUBSET || t === S.HIDDEN_SUBSET)
        fb.text = 'Those squares don’t let you erase any notes. Look for a group that does.';
      else {
        fb.text = idleText(t, idle, true);
        fb.marks = { bad: [...task.sel] };
      }
    } else if (!ok) {
      if (t === S.NAKED_SUBSET || t === S.HIDDEN_SUBSET) {
        fb.text = groupPickText(x, task.sel);
        fb.marks = {};
      } else if (x.anyLink) {
        const w = strongPickText(x, task.sel);
        fb.text = w.text;
        fb.marks = w.marks;
      } else if (extra.length) {
        const first = [...extra].sort((a, b) => a - b)[0],
          w = whyNotCell(x, first!, task.sel, namedDigit(task));
        // "the top one" only when it is the only one that high; level with another red square, its place (C26)
        const at = extra.some((j) => j !== first && rowOf(j) === rowOf(first!)) ? cellName(first!) : '';
        fb.text =
          extra.length > 1
            ? cap(numWord(extra.length)) +
              ' of your squares (red) aren’t part of it. ' +
              w.text
                .replace(/^That square/, at ? 'The square in ' + at : 'The top one')
                .replace(/^That (\d)/, at ? 'The $1 in ' + at : 'The $1 in the top one')
            : w.text.replace(/^That square/, 'The red square').replace(/^That (\d)/, 'The $1 in the red square');
        fb.marks = w.marks;
        extra.forEach((i) => {
          if (!fb.marks.bad!.includes(i)) fb.marks.bad!.push(i);
        });
      }
      // an unfinished pick: neutral, it doesn't confirm the picks or say how many squares the answer has
      else if (t === S.CORNER) {
        fb.text = 'Check ' + unitName(x.unit) + ' again: which squares can still take ' + aN(f!.digit) + '?';
        fb.marks = {};
      } else {
        fb.text =
          mv!.key.length === 1
            ? 'Not quite. Keep looking.'
            : 'Check each square you picked against the pattern, and look for any you left out.';
        fb.marks = {};
      }
    }
  }
  // the plain yes-or-no questions
  if (kind === 'spot' && !finding) {
    const has = x.kind !== 'none' && !!mv;
    ok = (task.yes === 1) === has;
    // the notes question: either way, the board marks the note to fix and the text names it
    if (has && t === S.NOTES) {
      const w = notesFix(x);
      task.fb = {
        ok,
        title: ok ? pickPraise(task) : pickNudge(task),
        text: (ok ? 'Yes. ' : 'They do need fixing. ') + w.text,
        marks: w.marks,
      };
      return ok;
    }
    fb.text = ok
      ? has
        ? (f?.why ?? '')
        : noMoveText(x)
      : has
        ? t === S.TOGETHER
          ? 'There are no singles left, so yes: it’s time for a pattern. Here’s the one that works.'
          : 'Yes, there’s a move here. ' + f!.why
        : noMoveText(x);
  }
  if (kind === 'place' && (t === S.CORNER || t === S.CENTER)) {
    const r = marksCheck(task);
    ok = r.ok;
    fb = r.fb;
  } else if (kind === 'place') {
    const [i, n] = mv!.put!;
    if (task.cell !== i) {
      ok = false;
      const w = whyNotCell(x, task.cell);
      fb.text = w.text;
      fb.marks = w.marks;
    } else if (task.digit !== n) {
      ok = false;
      const bl = blockersOf(x.b, i, task.digit);
      fb.text = bl.length
        ? task.digit +
          ' can’t go there: there’s already ' +
          aN(task.digit) +
          ' in its ' +
          unitKind(bl[0]!) +
          ' (marked).'
        : task.digit + ' is possible there, but it isn’t forced. Which number has no other choice?';
      if (bl.length) fb.marks = { key: [units[bl[0]!]!.find((j) => x.b[j] === task.digit)] };
    } else ok = true;
  }
  if (kind === 'notes' && t === S.CENTER) {
    // a wrong mark says what rules it out; a missing one is only counted, never named
    const extra = [...task.notes].filter((d) => !x.notes!.includes(d)),
      missed = x.notes!.filter((d) => !task.notes.has(d));
    ok = !extra.length && !missed.length;
    if (!ok) {
      const parts = [],
        key = [];
      for (const d of extra) {
        const u = blockersOf(x.b, x.cell, d)[0];
        key.push(units[u!]!.find((j) => x.b[j] === d));
        parts.push(d + ' is out: ' + unitName(u!) + ' already has ' + aN(d) + ' (marked).');
      }
      if (missed.length)
        parts.push(
          (missed.length === 1 ? 'One more number fits' : cap(numWord(missed.length)) + ' more numbers fit') +
            '. Check its row, column and box again.',
        );
      fb.text = parts.join(' ');
      fb.marks = { key, markBad: extra.map((d) => x.cell + ':' + d) };
    }
  } else if (kind === 'notes') {
    const extra = [...task.notes].filter((d) => !x.notes!.includes(d)),
      missed = x.notes!.filter((d) => !task.notes.has(d));
    ok = !extra.length && !missed.length;
    if (!ok) {
      const parts = [],
        key = [];
      for (const d of extra) {
        const u = blockersOf(x.b, x.cell, d)[0];
        key.push(units[u!]!.find((j) => x.b[j] === d));
        parts.push(d + ' is out: there’s already ' + aN(d) + ' in its ' + unitKind(u!) + ' (marked).');
      }
      // a missing note is only counted, never named: naming it would give the answer away
      if (missed.length)
        parts.push(
          (missed.length === 1 ? 'One more number fits' : cap(numWord(missed.length)) + ' more numbers fit') +
            '. Check its row, column and box again.',
        );
      fb.text = parts.join(' ');
      fb.marks = { key };
    }
  }
  if (kind === 'notesMulti') {
    const bad = [];
    for (const i of task.cells!) {
      const want = values(candidates(x.b)[i]!);
      if (!sameSet(task.notesBy![i]!, want)) bad.push(i);
    }
    ok = !bad.length;
    if (!ok) {
      fb.text =
        bad.length === 1
          ? 'One square’s notes aren’t right yet (red). Check its row, column and box again.'
          : numWord(bad.length) + ' squares’ notes aren’t right yet (red). Check each one’s row, column and box.';
      fb.text = cap(fb.text);
      fb.marks = { bad };
    }
  }
  if (kind === 'cut') {
    const want = mv!.cut.map((c) => c.join(':'));
    const extra = [...task.cuts].filter((id) => !want.includes(id)),
      missed = want.filter((id) => !task.cuts.has(id));
    ok = !extra.length && !missed.length;
    if (!ok) {
      if (extra.length) {
        const [i, d] = extra[0]!.split(':').map(Number) as [number, number];
        const w = whyKeepNote(x, i, d);
        // every miss at once (C22): a note to keep, and the notes still to erase (counted, never named)
        fb.text =
          w.text +
          (extra.length > 1 ? ' The other red-outlined ones stay too.' : '') +
          (missed.length === 1
            ? ' And one more note needs to go.'
            : missed.length
              ? ' And ' + numWord(missed.length) + ' more notes need to go.'
              : '');
        fb.marks = { badNotes: extra };
      } else
        fb.text =
          (missed.length === 1
            ? 'One more note needs to go. '
            : 'There are ' + numWord(missed.length) + ' more notes to erase. ') +
          (t === S.ELIM
            ? 'Check every square in the row, column and box of the new ' + x.digit + '.'
            : 'Check every square the pattern reaches, not just the nearest ones.');
    }
  }
  if (kind === 'explain') {
    const o = task.opts!.all[task.choice!];
    ok = !!o?.right;
    if (!ok) {
      if (!task.missed?.includes(task.choice!)) task.missed = [...(task.missed ?? []), task.choice!];
      fb.text = o!.why;
      fb.marks = o!.marks || {};
    }
  }
  if (kind === 'order') {
    const live = logicOrder.filter((k) => movesFor(x.b, x.m!, k).length);
    ok = live.includes(task.pick!);
    if (!ok) fb.text = orderNudge(task.pick!, live);
  }
  if (ok)
    fb = {
      text:
        finding || kind === 'explain' || kind === 'order' || kind === 'place' || kind === 'cut'
          ? (f?.why ?? fb.text)
          : fb.text,
      marks: {},
    };
  if (ok && kind === 'notes') fb.text = f!.why;
  if (ok && kind === 'place' && f?.whyPlace) fb.text = f.whyPlace;
  if (ok && kind === 'notesMulti') fb.text = 'All the notes are right. That’s the groundwork for every other skill.';
  if (ok && kind === 'order')
    fb.text =
      'Yes: ' +
      (x.answer === task.pick ? aN(techLabel(x.move)) + ' is the only thing that works here.' : 'that gives a move.') +
      ' ' +
      f!.why;
  task.fb = { ok, title: ok ? pickPraise(task) : pickNudge(task, nearMiss(task)), ...fb };
  return ok;
}
// "What's next?" choices come in three sections, checked in this order (logicOrder runs easiest first).
export const ORDER_SECTIONS: [string, Technique[]][] = [
  ['Singles', [S.NAKED_SINGLE, S.HIDDEN_SINGLE]],
  ['Intermediate', [S.POINTING, S.BOXLINE, S.NAKED_SUBSET, S.HIDDEN_SUBSET]],
  ['Advanced', [S.XWING, S.SKYSCRAPER, S.KITE, S.ER, S.COLORING, S.SWORDFISH, S.XYWING, S.WWING, S.XYZWING]],
];
export const orderSection = (k: Technique) => ORDER_SECTIONS.findIndex(([, ks]) => ks.includes(k));
// A wrong "What's next?" pick says what to check next, in order, and never names the technique that works: the
// picked one gives nothing; if the one that works comes later, where to go on (the rest of this section, or the next
// section once this one has nothing); if it comes earlier, which section to go back to.
export function orderNudge(p: Technique, live: Technique[]) {
  const at = (k: Technique) => logicOrder.indexOf(k),
    first = [...live].sort((a, b) => at(a) - at(b))[0],
    sp = orderSection(p),
    sf = orderSection(first!);
  // a pattern can be on the board and still erase nothing, so a wrong pick says it gives no move, not that it isn't there
  const name = skillName(p, 'article')!.replace(/^an? /, ''),
    no = sp === 0 ? 'There’s no ' + name + ' here.' : 'No ' + name + ' erases anything here.',
    sec = (k: number) => ORDER_SECTIONS[k]![0];
  if (at(p) < at(first!)) {
    if (sp === sf) return no + ' Keep going down the ' + sec(sp) + ' list.';
    return (
      (sp === 0 ? 'Singles first: none here.' : no + ' Nothing else in ' + sec(sp) + ' works either.') +
      (sp === 0
        ? ' Next try pointing, box/line, then pairs.'
        : ' Next, the ' + sec(sp + 1) + ' patterns, in the order they’re listed.')
    );
  }
  if (sp === sf) return no + ' Something higher up the ' + sec(sp) + ' list works. Go top to bottom.';
  return no + ' Go in order, easiest first: something in ' + sec(sf) + ' works.';
}
// Placing the digit a landing leaves (Corner and Center marks). The digit is named in the corner question, so a wrong
// one is only a nudge; a wrong square says what rules it out. In the center question the square is given.
export function marksCheck(task: Question): { ok: boolean; fb: FeedbackDetails } {
  const { x } = task,
    t = x.t,
    [r, n] = x.move!.put!;
  if (t === S.CORNER) {
    if (task.digit !== n)
      return {
        ok: false,
        fb: { text: 'This question is about the ' + n + '. Tap its square, then ' + n + '.', marks: {} },
      };
    if (task.cell === r) return { ok: true, fb: { marks: {} } };
    const i = task.cell,
      j = x.land![0]![0];
    if (x.cutAt!.includes(i))
      return {
        ok: false,
        fb: {
          text:
            'The red square can’t be ' + n + ' now: the new ' + n + ' (marked) shares its ' + sharedKind(j, i) + '.',
          marks: { bad: [i], key: [j], links: [[j, i]] },
        },
      };
    const w = whyNotCell(x, i);
    return { ok: false, fb: { text: w.text.replace(/^That square/, 'The red square'), marks: w.marks } };
  }
  const d = task.digit,
    i = x.cell;
  if (d === n) return { ok: true, fb: { marks: {} } };
  const L = x.land!.find((l) => l[1] === d);
  if (L) {
    const u = sharedKind(L[0], i) === 'row' ? rowOf(i) : sharedKind(L[0], i) === 'column' ? colOf(i) : boxOf(i);
    return {
      ok: false,
      fb: {
        text: d + ' is out now: ' + unitName(u) + ' has ' + aN(d) + ' (marked).',
        marks: { key: [L[0]], outline: [u] },
      },
    };
  }
  const u = blockersOf(x.b, i, d)[0];
  return {
    ok: false,
    fb: {
      text: d + ' can’t go there: ' + unitName(u!) + ' already has ' + aN(d) + ' (marked).',
      marks: { key: [units[u!]!.find((j) => x.b[j] === d)] },
    },
  };
}
export const praise = ['Yes, exactly.', 'That’s it.', 'Nice work.', 'Spot on.', 'Right.'];
export const pickPraise = (task: Question) => praise[hash(task.x.id + task.kind) % praise.length]!;
// A wrong answer's title: Not quite on the first try, Close when the pick got part of the answer (some of the
// pattern's squares, some of the notes to erase, only right notes), and Let's look again on a later try.
export const pickNudge = (task: Question, close = false) =>
  task.tries === 0 ? 'Not quite.' : close ? 'Close, but not yet.' : 'Let’s look again.';
export function nearMiss(task: Question) {
  const { kind, x } = task,
    mv = x.move;
  if (!mv) return false;
  if (kind === 'find' || (kind === 'spot' && spotTaps(x.t))) {
    if (SUBSET_SKILLS.has(x.t)) return false;
    const k = findTarget(x.t, mv);
    return k.length > 1 && k.some((i) => task.sel.has(i));
  }
  if (kind === 'cut') return mv.cut.some((c) => task.cuts.has(c.join(':')));
  if (kind === 'notes') return task.notes.size > 0 && [...task.notes].every((d) => x.notes!.includes(d));
  return false;
}
// The answer on a plain yes-or-no question's "no" board.
export function noMoveText(x: Position) {
  const t = x.t;
  if (t === S.NOTES)
    return 'These notes are right: they list exactly the numbers not already in the square’s row, column or box.';
  if (t === S.ELIM)
    return (
      'The notes are already tidy: no square that sees the new ' + x.digit + ' still has ' + aN(x.digit) + ' note.'
    );
  if (t === S.STRONG) {
    const k = units[x.unit]!.filter((i) => !x.b[i] && x.m![i]! & bit(x.digit)).length;
    return (
      'The ' +
      x.digit +
      ' has ' +
      numWord(k) +
      ' places in ' +
      unitName(x.unit) +
      ' (highlighted), so it isn’t a strong link. A strong link has exactly two.'
    );
  }
  return 'There’s still a single here (green). Always take singles first; save patterns for when they run out.';
}
