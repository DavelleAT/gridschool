import {
  bit,
  maskOf,
  box,
  boxes,
  candidates,
  choose,
  col,
  colourChains,
  peers,
  row,
  size,
  units,
  values,
} from './solver';
import {
  ORD,
  aN,
  boxOf,
  cap,
  colOf,
  groupWord,
  list,
  numWord,
  rowOf,
  sharedKind,
  unitKind,
  unitName,
  unitsOfCell,
} from './words';
import { T } from './lessons';
import { S } from './curriculum';
/* eslint-disable @typescript-eslint/no-non-null-assertion, @typescript-eslint/restrict-plus-operands -- Catalog invariants and legacy message interpolation. */
import type { Board, CellDigit, Move, Notes } from './types';
import type { Position } from './question';
export interface Facts {
  t: Move['t'];
  title: string;
  focus: number[];
  why: string;
  short: string;
  digit: number | undefined;
  group: number[];
  unit?: number | undefined;
  line?: number;
  box?: number;
  pivot?: number;
  wings?: number[];
  xyz?: number[];
  whyPlace?: string;
  whyDigits?: string;
  shape?: ReturnType<typeof fishShape>;
  kite?: ReturnType<typeof kiteShape>;
  colour?: ReturnType<typeof colourShape>;
  sky?: ReturnType<typeof skyShape>;
  ww?: NonNullable<ReturnType<typeof wwShape>>;
  er?: NonNullable<ReturnType<typeof erShape>>;
}
export function scanEvidence(b: Board, u: number, n: number) {
  const blank = units[u]!.filter((i) => !b[i]);
  const links: CellDigit[] = [];
  for (const i of blank) {
    const bl = peers[i]!.filter((j) => b[j] === n);
    if (!bl.length) continue;
    const pickOne =
      bl.find((j) => row(j) === row(i) && u >= 9) ??
      bl.find((j) => col(j) === col(i) && (u < 9 || u >= 18)) ??
      bl.find((j) => box(j) === box(i) && u < 18) ??
      bl[0];
    links.push([pickOne!, i]);
  }
  return { unit: u, links, blockers: [...new Set(links.map((l) => l[0]))], blocked: links.map((l) => l[1]) };
}

/* ============================================================
   Teaching facts for a move: plain-language "why", where to look, title.
   ============================================================ */
export function commonUnits(cellsList: readonly number[]) {
  return units.map((_, k) => k).filter((k) => cellsList.every((i) => units[k]!.includes(i)));
}
export function fishShape(move: Move) {
  const { key, cut } = move;
  const try_ = (base: (i: number) => number, cross: (i: number) => number) => {
    const bs = [...new Set(key.map(base))],
      cs = [...new Set(key.map(cross))];
    if (bs.length !== cs.length) return null;
    if (!cut.every(([i]) => cs.includes(cross(i)) && !bs.includes(base(i)))) return null;
    return { bases: bs.sort((a, b) => a - b), crosses: cs.sort((a, b) => a - b) };
  };
  const r = try_(row, col);
  if (r)
    return {
      ...r,
      baseKind: 'row',
      crossKind: 'column',
      baseU: r.bases.map((x) => x),
      crossU: r.crosses.map((x) => 9 + x),
    };
  const c = try_(col, row);
  return {
    ...c,
    baseKind: 'column',
    crossKind: 'row',
    baseU: c!.bases.map((x) => 9 + x),
    crossU: c!.crosses.map((x) => x),
  };
}
// Skyscraper parts: the two base lines, the floor (the two ends that share a crossing line) and the roof.
// Kite parts: the row and column (strings), the knot (the two ends in one box), the free ends.
// true when the only erase square is where the kite's row and column cross
export const kiteCrossingCut = (move: Move, f: Facts) =>
  move.cut.length === 1 && row(move.cut[0]![0]) === f.kite!.row && col(move.cut[0]![0]) === f.kite!.col;
export function kiteShape(move: Pick<Move, 'key'>) {
  const { key } = move;
  const r = [...new Set(key.map(row))].find(
    (x) =>
      key.filter((i) => row(i) === x).length === 2 &&
      key.filter((i) => row(i) === x).every((i) => key.filter((j) => col(j) === col(i)).length === 1),
  );
  const R = key.filter((i) => row(i) === r),
    C = key.filter((i) => !R.includes(i));
  const ka = R.find((i) => C.some((j) => box(j) === box(i))),
    kb = C.find((j) => box(j) === box(ka!));
  return {
    row: r,
    col: col(C[0]!),
    rowU: r,
    colU: 9 + col(C[0]!),
    knotBox: 18 + box(ka!),
    knot: [ka, kb],
    ends: [R.find((i) => i !== ka), C.find((i) => i !== kb)],
    strings: [R, C],
  };
}
// Simple Coloring parts: the chain (cells, two sides, links in coloring order), which rule fires, and for the
// same-color rule the two clashing squares and the area they share.
export function colourShape(move: Move, b: Board, m: Notes, n: number) {
  const ch = colourChains(b, m, n).find(
    (c) => c.cells.length === move.key.length && c.cells.every((i) => move.key.includes(i)),
  );
  const inC = move.cut.filter(([i]) => ch!.cells.includes(i)),
    rule = inC.length ? 'wrap' : 'trap';
  let clash: { cells: number[]; u: number; side: number } | null = null;
  if (rule === 'wrap') {
    const sd = ch!.side.get(inC[0]![0]),
      side = ch!.sides[sd!];
    for (const a of side!)
      for (const c of side!)
        if (!clash && a < c && peers[a]!.includes(c))
          clash = { cells: [a, c], u: commonUnits([a, c]).sort((x, y) => y - x)[0]!, side: sd! };
  }
  const painted = new Set([ch!.links[0]![0]]),
    tree = [],
    extra = [];
  for (const [a, c, u] of ch!.links) {
    if (painted.has(a) && painted.has(c)) {
      extra.push([a, c, u]);
      continue;
    }
    const [p, q] = painted.has(a) ? [a, c] : [c, a];
    tree.push([p, q, u]);
    painted.add(q);
  }
  // the same chain can also rule out squares outside it, and one hint strikes both
  const outside = [...new Set(move.cut.map(([i]) => i))].filter((i) => !ch!.cells.includes(i));
  return { ...ch!, rule, clash, outside, tree, extra, start: ch!.links[0]![0] };
}
/** Coloring's two sets by the colors the board shows: green circles and pink diamonds. */
export const setName = (sd: number | undefined) => (sd ? 'pink' : 'green');
/** The live app's names for them, which Spot practice still says. */
export const colourName = (sd: number | undefined) => (sd ? 'orange' : 'blue');
// W-Wing parts: the two wings (same two notes), the strong link's ends (ends[k] sees wings[k]) and its area, the
// digit erased (x) and the link's digit (y). Idle shapes (no erase) take the first way the squares fit.
export function wwShape(move: Pick<Move, 'key'> & Partial<Pick<Move, 'cut'>>, m: Notes) {
  const { key } = move,
    x0 = move.cut?.[0]?.[1];
  for (const pair of choose(key, 2)) {
    const [a, c] = pair as CellDigit;
    if (m[a] !== m[c] || size(m[a]!) !== 2 || peers[a]!.includes(c)) continue;
    const [p, q] = key.filter((i) => i !== a && i !== c) as CellDigit;
    for (const y of values(m[a]!)) {
      const x = values(m[a]!).find((d) => d !== y);
      if (x0 && x !== x0) continue;
      const u = commonUnits([p, q]).find(
        (u) => units[u]!.filter((i) => m[i]! & bit(y)).length === 2 && m[p]! & bit(y) && m[q]! & bit(y),
      );
      if (u === undefined) continue;
      for (const [ea, ec] of [
        [p, q],
        [q, p],
      ] as const)
        if (peers[a]!.includes(ea) && peers[c]!.includes(ec))
          return { wings: [a, c], ends: [ea, ec], x, y, linkU: u, pair: values(m[a]!) };
    }
  }
  return null;
}
// Empty Rectangle parts: the box and its notes for n (all in one row r and one column c of the box), the strong
// link (ends: near end in line with one box line, far end), its area, the box line the near end lines up with
// (nearU) and the other one (farU), the erase square (where farU meets the far end's crossing line, crossU).
export function erShape(move: Pick<Move, 'key'> & Partial<Pick<Move, 'cut'>>, m: Notes, n: number) {
  const { key } = move,
    t0 = move.cut?.[0]?.[0];
  for (const bx of [...new Set(key.map(box))]) {
    const B = boxes[bx],
      at = B!.filter((i) => m[i]! & bit(n)),
      ends = key.filter((i) => box(i) !== bx);
    if (ends.length !== 2 || !at.every((i) => key.includes(i)) || at.length + 2 !== key.length) continue;
    const bR = [...new Set(B!.map(row))],
      bC = [...new Set(B!.map(col))];
    for (const r of bR)
      for (const c of bC) {
        if (
          !at.every((i) => row(i) === r || col(i) === c) ||
          !at.some((i) => row(i) === r && col(i) !== c) ||
          !at.some((i) => col(i) === c && row(i) !== r)
        )
          continue;
        for (const [e1, e2] of [
          [ends[0]!, ends[1]!],
          [ends[1]!, ends[0]!],
        ] as const) {
          const byRow = row(e1) === row(e2) && !bR.includes(row(e1)) && col(e1) === c && !bC.includes(col(e2));
          const byCol = col(e1) === col(e2) && !bC.includes(col(e1)) && row(e1) === r && !bR.includes(row(e2));
          if (!byRow && !byCol) continue;
          const target = byRow ? r * 9 + col(e2) : row(e2) * 9 + c;
          if (t0 !== undefined && target !== t0) continue;
          return {
            box: at,
            boxU: 18 + bx,
            r,
            c,
            rowU: r,
            colU: 9 + c,
            ends: [e1, e2],
            linkU: byRow ? row(e1) : 9 + col(e1),
            linkKind: byRow ? 'row' : 'column',
            nearU: byRow ? 9 + c : r,
            farU: byRow ? r : 9 + c,
            crossU: byRow ? 9 + col(e2) : row(e2),
            target,
            rect: B!.filter((i) => row(i) !== r && col(i) !== c),
          };
        }
      }
  }
  return null;
}
export function skyShape(move: Pick<Move, 'key'>) {
  const { key } = move;
  const byRow = new Set(key.map(row)).size === 2 && new Set(key.map(col)).size === 3;
  const [base, cross, kind, crossKind] = byRow
    ? ([row, col, 'row', 'column'] as const)
    : ([col, row, 'column', 'row'] as const);
  const bases = [...new Set(key.map(base))].sort((a, b) => a - b);
  const fc = key.map(cross).find((c, _, a) => a.filter((x) => x === c).length === 2);
  const floor = key.filter((i) => cross(i) === fc),
    roof = key.filter((i) => cross(i) !== fc);
  const ends = bases.map((b) => key.filter((i) => base(i) === b));
  return {
    baseKind: kind,
    crossKind,
    bases,
    baseU: bases.map((x) => (byRow ? x : 9 + x)),
    floor,
    roof,
    floorU: byRow ? 9 + fc! : fc,
    ends,
  };
}
// Scanning: what can block a square of area u (the area itself can't: it has no copy of the digit yet)
export const scanVia = (u: number) => (u < 9 ? 'column or box' : u < 18 ? 'row or box' : 'row or column');
export const lineList = (kind: string, ids: number[]) => 'the ' + list(ids.map((x) => ORD[x])) + ' ' + kind + 's';
// One row or column by number ("the 9th column"), as lineList names them, for patterns named with lineList.
export const lineName = (u: number) => 'the ' + ORD[u % 9] + ' ' + unitKind(u);
// Areas to look in: two or more rows (or two or more columns) by number, "the 3rd, 5th and 9th columns", as the
// patterns built on them name them; anything else one by one.
export const areaList = (us: number[]) =>
  us.length > 1 && us.every((u) => u < 9)
    ? lineList(
        'row',
        [...us].sort((a, b) => a - b),
      )
    : us.length > 1 && us.every((u) => u >= 9 && u < 18)
      ? lineList(
          'column',
          us.map((u) => u - 9).sort((a, b) => a - b),
        )
      : list(us.map(unitName));
export function facts(move: Move, b: Board, m: Notes | null, x: Partial<Position> = {}): Facts {
  const { t, key, put, cut } = move;
  const f: Facts = { t, title: T[t]?.name ?? '', focus: [], why: '', short: '', digit: 0, group: [] };
  const n = put ? put[1] : cut[0]?.[1];
  f.digit = n;
  if (t === S.SCAN) {
    const u = x.unit! >= 0 ? x.unit : units.findIndex((u) => units[Number(u)]?.includes(put![0]));
    f.title = 'Scanning';
    f.focus = [u!];
    f.why =
      'Every other empty square in ' +
      unitName(u!) +
      ' already sees ' +
      aN(n) +
      ' in its ' +
      scanVia(u!) +
      '. That leaves just this one square for the ' +
      n +
      '.';
  }
  if (t === S.STRONG) {
    const U = unitName(x.unit!),
      n = (f.digit = x.digit);
    f.title = 'Strong link';
    f.focus = [x.unit!];
    f.unit = x.unit;
    f.why =
      'The ' + n + ' has only two places in ' + U + ': these two squares. If it isn’t in one, it must be in the other.';
  }
  if (t === S.CORNER) {
    const u = x.unit,
      U = unitName(u!),
      k = key.length;
    f.title = 'Corner notes';
    f.focus = [u!];
    f.unit = u;
    f.why =
      'Every other empty square in ' +
      U +
      ' already sees ' +
      aN(n) +
      '. That leaves ' +
      numWord(k) +
      ' places, so ' +
      aN(n) +
      ' goes small in the corner of each.';
    if (x.land) {
      const i = x.land[0]![0],
        line = sharedKind(i, x.cutAt![0]!) === 'row' ? rowOf(i) : colOf(i),
        more = x.cutAt!.length > 1;
      f.line = line;
      f.whyPlace =
        'The new ' +
        n +
        ' sees the corner ' +
        n +
        (more ? 's' : '') +
        ' in ' +
        unitName(line) +
        '. That leaves one place in ' +
        U +
        ', so the ' +
        n +
        ' goes there.';
    }
  }
  if (t === S.CENTER) {
    const i = key[0],
      ns = x.notes;
    f.title = 'Center notes';
    f.focus = unitsOfCell(i!);
    f.why =
      'Every other number is already in this square’s row, column or box. So ' + list(ns!) + ' are its center notes.';
    if (x.land) {
      const ds = x.land.map((l) => l[1]);
      f.whyPlace =
        (ds.length === 1
          ? 'This square sees the new ' + ds[0] + ', so its center ' + ds[0] + ' goes'
          : 'This square sees the new ' + list(ds) + ', so those center notes go') +
        '. That leaves just the ' +
        n +
        ', so it goes in.';
    }
  }
  if (t === S.NOTES) {
    f.title = 'Full notes';
    f.focus = unitsOfCell(key[0]!);
    const ns = values(candidates(b)[key[0]!]!);
    f.why =
      'The notes are ' +
      list(ns) +
      '. Every other number is already placed somewhere in this square’s row, column or box.';
  }
  if (t === S.NAKED_SINGLE) {
    const i = put![0];
    f.title = 'Naked single';
    f.focus = [boxOf(i)];
    f.why =
      'This square’s row, column and box already use every number except ' +
      n +
      '. With only one note left, ' +
      n +
      ' is the only thing that fits.';
    // in a puzzle, earlier moves may have ruled out digits its row, column and box still allow: say so
    const raw = values(candidates(b)[i]!),
      gone = raw.filter((d) => d !== n);
    if (m && gone.length) {
      const by =
          gone.length === 1
            ? 'An earlier move erased its ' + gone[0] + ' note.'
            : 'Earlier moves erased its ' + list(gone) + ' notes.',
        rule = 'This square sees every number except ' + list(raw) + ' in its row, column and box. ' + by;
      f.why = rule + ' With only one note left, ' + n + ' is the only thing that fits.';
      f.whyDigits = rule + ' Only one number fits: ' + n + '.';
    }
  }
  if (t === S.HIDDEN_SINGLE) {
    const i = put![0];
    const us = unitsOfCell(i).filter((u) => units[u]!.filter((j) => m![j]! & bit(n!)).length === 1);
    const u = us.find((u) => u >= 18) ?? us[0];
    f.title = 'Hidden single';
    f.focus = [u!];
    f.unit = u;
    f.why =
      cap(unitName(u!)) +
      ' needs ' +
      aN(n) +
      ', and this is the only square in it with ' +
      aN(n) +
      ' note. It has other notes too, but nowhere else can take the ' +
      n +
      '.';
  }
  if (t === S.ELIM) {
    f.title = 'Elimination';
    f.focus = unitsOfCell(key[0]!);
    f.why =
      cap(aN(n)) +
      ' now sits here, so no other square in its row, column or box can be ' +
      n +
      '. Those ' +
      n +
      ' notes are out of date. Other numbers stay.';
  }
  if (t === S.NAKED_SUBSET) {
    const D = values(key.reduce((a, i) => a | m![i]!, 0)),
      k = key.length;
    const us = commonUnits(key).filter((u) => cut.some(([i]) => units[u]!.includes(i)));
    f.title = 'Naked ' + groupWord(k);
    f.focus = us;
    f.group = D;
    f.unit = us[0];
    const where = list(us.map(unitName), 'and');
    f.why =
      'These ' +
      numWord(k) +
      ' squares in ' +
      where +
      ' can only hold ' +
      list(D) +
      '. ' +
      cap(numWord(k)) +
      ' squares, ' +
      numWord(k) +
      ' numbers: they’ll use them all up between them. So no other square in ' +
      where +
      ' can be ' +
      list(D, 'or') +
      '.';
  }
  if (t === S.HIDDEN_SUBSET) {
    const erased = new Set(cut.map((c) => c.join(':')));
    const D = values(key.reduce((a, i) => a | maskOf(values(m![i]!).filter((d) => !erased.has(i + ':' + d))), 0)),
      k = key.length;
    const u =
      commonUnits(key).find((u) => units[u]!.every((i) => key.includes(i) || !(m![i]! & maskOf(D)))) ??
      commonUnits(key)[0];
    f.title = 'Hidden ' + groupWord(k);
    f.focus = [u!];
    f.group = D;
    f.unit = u;
    f.why =
      'In ' +
      unitName(u!) +
      ', ' +
      list(D) +
      ' can only go in these ' +
      numWord(k) +
      ' squares. So these squares are taken by ' +
      list(D) +
      ', and any other notes in them can be erased.';
  }
  if (t === S.POINTING) {
    const bx = boxOf(key[0]!),
      line = key.every((i) => row(i) === row(key[0]!)) ? rowOf(key[0]!) : colOf(key[0]!);
    f.title = 'Pointing ' + (key.length === 2 ? 'pair' : 'triple');
    f.focus = [bx, line];
    f.box = bx;
    f.line = line;
    f.why =
      'In ' +
      unitName(bx) +
      ', every square that could be ' +
      n +
      ' sits in ' +
      unitName(line) +
      '. So the box’s ' +
      n +
      ' will land on ' +
      unitName(line) +
      ', and the rest of ' +
      unitName(line) +
      ', outside the box, can’t be ' +
      n +
      '.';
  }
  if (t === S.BOXLINE) {
    const bx = boxOf(key[0]!),
      line = key.every((i) => row(i) === row(key[0]!)) ? rowOf(key[0]!) : colOf(key[0]!);
    f.title = 'Box/line reduction';
    f.focus = [line, bx];
    f.box = bx;
    f.line = line;
    f.why =
      'On ' +
      unitName(line) +
      ', every square that could be ' +
      n +
      ' is inside ' +
      unitName(bx) +
      '. So that line’s ' +
      n +
      ' will be in the box, and the box’s other squares can’t be ' +
      n +
      '.';
  }
  if (t === S.XWING || t === S.SWORDFISH) {
    const s = fishShape(move);
    f.title = t === S.XWING ? 'X-Wing' : 'Swordfish';
    f.focus = s.baseU;
    f.shape = s;
    const B = lineList(s.baseKind, s.bases!),
      C = lineList(s.crossKind, s.crosses!);
    f.why =
      'In ' +
      B +
      ', the ' +
      n +
      's can only go in ' +
      C +
      '. Each of those ' +
      s.baseKind +
      's needs ' +
      aN(n) +
      ', and no two can share a ' +
      s.crossKind +
      ', so together they fill ' +
      C +
      ' with one ' +
      n +
      ' each. No other square in ' +
      C +
      ' can be ' +
      n +
      '.';
  }
  if (t === S.KITE) {
    const k = kiteShape(move);
    f.title = 'Two-String Kite';
    f.focus = [k.rowU!, k.colU];
    f.kite = k;
    const R = unitName(k.rowU!),
      C = unitName(k.colU),
      K = unitName(k.knotBox);
    f.why =
      'In ' +
      R +
      ' and ' +
      C +
      ', the ' +
      n +
      ' has only two places each. One end of each sits in ' +
      K +
      ', so only one of them can be ' +
      n +
      '. That means at least one free end is ' +
      n +
      ', so any square that sees both free ends can’t be ' +
      n +
      '.';
  }
  if (t === S.COLORING) {
    const c = colourShape(move, b, m!, n!);
    f.title = 'Simple Coloring';
    f.colour = c;
    f.focus = [...new Set([...(c.clash ? [c.clash.u] : []), ...c.links.map((l) => l[2])])];
    f.why =
      'The ' +
      n +
      's in these ' +
      c.cells.length +
      ' squares are joined by strong links. Color them in two alternating colors: one color is all ' +
      n +
      's, the other has none. ' +
      (c.rule === 'wrap'
        ? 'Two ' +
          colourName(c.clash!.side) +
          ' squares share ' +
          unitName(c.clash!.u) +
          ', so ' +
          colourName(c.clash!.side) +
          ' can’t be ' +
          n +
          '. Erase ' +
          n +
          ' from every ' +
          colourName(c.clash!.side) +
          ' square.' +
          (c.outside.length ? ' Any other square that sees both colors can’t be ' + n + ' either.' : '')
        : 'Any square that sees both colors can’t be ' + n + '.');
  }
  if (t === S.SKYSCRAPER) {
    const sky = skyShape(move);
    f.title = 'Skyscraper';
    f.focus = sky.baseU;
    f.sky = sky;
    const B = lineList(sky.baseKind, sky.bases),
      F = lineName(sky.floorU!);
    f.why =
      'In ' +
      B +
      ', the ' +
      n +
      ' has only two places each. Their floor squares share ' +
      F +
      ', so only one of them can be ' +
      n +
      '. That means at least one roof square is ' +
      n +
      ', so any square that sees both roof squares can’t be ' +
      n +
      '.';
  }
  if (t === S.XYZWING) {
    const pivot = key.find((i) => size(m![i]!) === 3),
      wings = key.filter((i) => i !== pivot);
    const [px, py] = values(m![pivot!]!).filter((d) => d !== n) as CellDigit;
    const w1 = wings.find((w) => m![w]! & bit(px)),
      w2 = wings.find((w) => w !== w1);
    f.title = 'XYZ-Wing';
    f.pivot = pivot!;
    f.wings = [w1!, w2!];
    f.xyz = [px, py, n!];
    f.focus = [...new Set(wings.map((w) => commonUnits([pivot!, w]).sort((a, b) => b - a)[0]!))];
    f.why =
      'The pivot can be ' +
      list(
        [px, py, n].sort((a, b) => a! - b!),
        'or',
      ) +
      '. If it’s ' +
      px +
      ', the wing with ' +
      px +
      ' and ' +
      n +
      ' is ' +
      n +
      '. If it’s ' +
      py +
      ', the other wing is ' +
      n +
      '. If it’s ' +
      n +
      ', the ' +
      n +
      ' is in the pivot. So one of the three is always ' +
      n +
      ', and any square that sees all three can’t be ' +
      n +
      '.';
  }
  if (t === S.WWING) {
    const w = wwShape(move, m!),
      U = unitName(w!.linkU);
    f.title = 'W-Wing';
    f.ww = w!;
    f.focus = [...new Set([w!.linkU, ...w!.wings.map((a, k) => commonUnits([a, w!.ends[k]!])[0]!)])];
    f.why =
      'The two wings can only be ' +
      list(w!.pair, 'or') +
      '. In ' +
      U +
      ', the ' +
      w!.y +
      ' has just two places, one seeing each wing. If neither wing were ' +
      w!.x +
      ', both would be ' +
      w!.y +
      ', and ' +
      U +
      ' would have no room for its ' +
      w!.y +
      '. So one wing is ' +
      w!.x +
      ', and any square that sees both can’t be ' +
      w!.x +
      '.';
  }
  if (t === S.ER) {
    const e = erShape(move, m!, n!),
      BX = unitName(e!.boxU),
      NL = unitName(e!.nearU),
      FL = unitName(e!.farU),
      LU = unitName(e!.linkU);
    f.title = 'Empty Rectangle';
    f.er = e!;
    f.focus = [e!.boxU, e!.linkU];
    f.why =
      'In ' +
      BX +
      ', every ' +
      n +
      ' sits in ' +
      unitName(e!.rowU) +
      ' or ' +
      unitName(e!.colU) +
      '. In ' +
      LU +
      ', the ' +
      n +
      ' has two places, one of them in ' +
      NL +
      '. If the square where ' +
      FL +
      ' meets ' +
      unitName(e!.crossU) +
      ' were ' +
      n +
      ', the link’s ' +
      n +
      ' would be the one in ' +
      NL +
      ', and the box would have no room left for its ' +
      n +
      '. So that square can’t be ' +
      n +
      '.';
  }
  if (t === S.XYWING) {
    const pivot = key.find((i) => !(m![i]! & bit(n!)));
    const wings = key.filter((i) => i !== pivot);
    const [px, py] = values(m![pivot!]!) as CellDigit;
    const w1 = wings.find((w) => m![w]! & bit(px)),
      w2 = wings.find((w) => w !== w1);
    f.title = 'XY-Wing';
    f.focus = [...new Set([boxOf(pivot!), ...wings.map((w) => commonUnits([pivot!, w]).sort((a, b) => b - a)[0]!)])];
    f.pivot = pivot!;
    f.wings = [w1!, w2!];
    f.why =
      'The pivot can only be ' +
      px +
      ' or ' +
      py +
      '. If it’s ' +
      px +
      ', the wing with ' +
      px +
      ' and ' +
      n +
      ' must be ' +
      n +
      '. If it’s ' +
      py +
      ', the other wing must be ' +
      n +
      '. One wing is ' +
      n +
      ' either way, so any square that sees both wings can’t be ' +
      n +
      '.';
    f.xyz = [px, py, n!];
  }
  return f;
}
