import { bit, candidates, decodeNotes, digits, movesFor, peers, units, values } from './solver';
import { unitsOfCell } from './words';
import { S } from './curriculum';
import { facts, scanEvidence } from './facts';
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
    // Corner notes: the digit's spots in the box (going by the placed digits), and the digit that lands later and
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
    // Center notes: every digit the square can be, and the digits that land later and leave just one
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
