import {
  bit,
  candidates,
  cells,
  col,
  decodeNotes,
  digits,
  encodeNotes,
  movesFor,
  peers,
  row,
  units,
  values,
} from './solver';
import { unitsOfCell } from './words';
import { S } from './curriculum';
import { facts, scanEvidence } from './facts';
import { pool } from './catalog';
import type { Board, CellDigit, PoolKind, Puzzle } from './types';
import type { Technique } from './curriculum';
import type { Position } from './question';
export const isBoardText = (s: unknown): s is string => typeof s === 'string' && s.length === 81 && !/[^0-9]/.test(s);
export function readBoard(s: string): Board {
  if (!isBoardText(s)) throw new RangeError('Expected 81 numbers from 0 to 9');
  return Array.from(s, Number);
}
export const emptyNotes = () => Array.from({ length: 81 }, () => 0);
// Which unit kind blocks digit d at cell i (from placed digits)
export const blockersOf = (b: Board, i: number, d: number) =>
  unitsOfCell(i).filter((u) => units[u]?.some((j) => j !== i && b[j] === d));
/* eslint-disable @typescript-eslint/no-non-null-assertion -- Catalog fields depend on the selected technique. */
export function position(t: Technique, p: Puzzle, kind: PoolKind = 'drill'): Position {
  const b = readBoard(p.b);
  const x: Position = {
    t,
    p,
    kind,
    b,
    m: null,
    move: null,
    unit: -1,
    digit: 0,
    cell: -1,
    id: p.b + '|' + String(t) + '|' + kind,
  };
  if (t === S.SCAN) {
    x.unit = p.u!;
    x.digit = p.n!;
    const cand = candidates(b);
    x.open = units[p.u!]!.filter((i) => !b[i] && cand[i]! & bit(p.n!));
    x.move = x.open.length === 1 ? { t: S.SCAN, key: x.open, put: [x.open[0]!, p.n!], cut: [] } : null;
    x.evidence = scanEvidence(b, p.u!, p.n!);
  } else if (t === S.NOTES) {
    x.cell = p.i!;
    x.notes = values(candidates(b)[p.i!]!);
    x.m = emptyNotes();
    // a digit ruled out by exactly one of row / column / box, for "why isn't d a note?"
    x.missing = digits.filter((d) => !x.notes!.includes(d) && blockersOf(b, p.i!, d).length === 1);
    x.move = { t: S.NOTES, key: [p.i!], put: null, cut: [] };
  } else if (t === S.CORNER) {
    // Corner marks: the digit's spots in the box (going by the placed digits), and the digit that lands later and
    // leaves one of them (cutAt: the spots it rules out)
    x.unit = p.u!;
    x.digit = p.n!;
    const cand = candidates(b);
    x.open = units[p.u!]!.filter((i) => !b[i] && cand[i]! & bit(p.n!));
    x.land = [[p.i!, p.n!]];
    x.cutAt = x.open.filter((i) => peers[p.i!]!.includes(i));
    const left = x.open.filter((i) => !x.cutAt!.includes(i));
    x.move = left.length === 1 ? { t: S.CORNER, key: x.open, put: [left[0]!, p.n!], cut: [] } : null;
    x.evidence = scanEvidence(b, p.u!, p.n!);
  } else if (t === S.CENTER) {
    // Center marks: every digit the square can be, and the digits that land later and leave just one
    x.cell = p.i!;
    x.notes = values(candidates(b)[p.i!]!);
    x.land = p.j!;
    const left = x.notes.filter((d) => !p.j!.some(([, e]) => e === d));
    x.move = left.length === 1 ? { t: S.CENTER, key: [p.i!], put: [p.i!, left[0]!], cut: [] } : null;
  } else if (t === S.ELIM) {
    const m = decodeNotes(b, p.d),
      [i, n] = [p.i!, p.n!];
    b[i] = n;
    m[i] = 0;
    if (kind === 'none') for (const j of peers[i]!) m[j]! &= ~bit(n);
    x.m = m;
    x.cell = i;
    x.digit = n;
    x.placed = i;
    const cut = peers[i]!.filter((j) => m[j]! & bit(n)).map<CellDigit>((j) => [j, n]);
    x.move = cut.length ? { t: S.ELIM, key: [i], put: null, cut } : null;
  } else {
    x.m = decodeNotes(b, p.d);
    if (t === S.STRONG) {
      x.unit = p.u!;
      x.digit = p.n!;
      x.open = units[p.u!]!.filter((i) => !b[i] && x.m![i]! & bit(p.n!));
      x.move = x.open.length === 2 ? { t: S.STRONG, key: x.open, put: null, cut: [] } : null;
    } else if (t === S.TOGETHER) {
      x.answer = p.a ?? null;
      x.move = p.a != null ? (movesFor(b, x.m, p.a)[0] ?? null) : null;
      x.single = movesFor(b, x.m, S.NAKED_SINGLE)[0] ?? movesFor(b, x.m, S.HIDDEN_SINGLE)[0] ?? null;
    } else x.move = movesFor(b, x.m, t)[0] ?? null;
  }
  if (x.move) x.facts = facts(x.move, x.b, x.m, x);
  return x;
}
// The Watch board: the last Practice board, which Practice never asks. The Skyscraper is taught upright, so its
// board is turned to match: walls in columns, the floor below the roof. A sudoku stays a sudoku (and the pattern
// the same pattern) when it's mirrored on its diagonal or turned upside down.
export function watchPosition(t: Technique) {
  const P = pool(t, 'drill')[pool(t, 'drill').length - 1],
    x = position(t, P!, 'drill');
  if (t !== S.SKYSCRAPER || !x.move) return x;
  const sky = x.facts!.sky,
    tr = sky!.baseKind === 'row',
    to = (i: number) => (tr ? col(i) * 9 + row(i) : i);
  const fr = row(to(sky!.floor[0]!)),
    flip = fr < row(to(sky!.roof[0]!)),
    at = (i: number) => {
      const j = to(i);
      return flip ? (8 - row(j)) * 9 + col(j) : j;
    };
  const b = Array.from({ length: 81 }, () => 0),
    m = Array.from({ length: 81 }, () => 0);
  cells.forEach((i) => {
    b[at(i)] = x.b[i]!;
    m[at(i)] = x.m![i]!;
  });
  return position(t, { ...P, b: b.join(''), d: encodeNotes(b, m) }, 'drill');
}
