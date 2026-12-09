/* eslint-disable @typescript-eslint/no-non-null-assertion, @typescript-eslint/restrict-plus-operands -- Board indices and legacy message interpolation follow the engine contracts. */
import { S, logicOrder, SPOT_ONE_DIGIT } from './curriculum';
import type { Technique } from './curriculum';
import { bit, candidates, cells, col, decodeNotes, digits, movesFor, peers, row, solutions, values } from './solver';
import type { Board, Catalog, Move, Notes, PoolKind, SpotLevel } from './types';

export interface Symmetry {
  rows: number[];
  cols: number[];
  flip: boolean;
  digit: number[];
  cell: number[];
}

export interface SpotPosition {
  key: string;
  b: Board;
  m: Notes;
  e: number;
  move: Move | undefined;
}
// Board symmetries and the Spot practice stream.
/* ---------- Spot practice: an endless stream of boards made from the catalog's own ones ----------
   A board is a catalog (or mid-Apply) position made new-looking by sudoku symmetries: relabeled digits,
   rows swapped within their band, bands swapped, columns within their stack, stacks swapped, and maybe a
   transpose. The same change goes to the givens, the notes and the move, so the logic is untouched. */
// Skills with spot practice: naked and hidden singles plus every pattern skill (the solving techniques).
export const SPOT_SKILLS = logicOrder;
// Skills whose pattern is about one digit: level 1 shows only that digit's notes.
export const spotOneDigit = (t: Technique) => SPOT_ONE_DIGIT.has(t);
export function spotRand(seed: number) {
  let s = seed >>> 0 || 1;
  return (n: number) => {
    s ^= s << 13;
    s >>>= 0;
    s ^= s >>> 17;
    s ^= s << 5;
    s >>>= 0;
    return s % n;
  };
}
export const spotSeed = (...xs: number[]) => xs.reduce((h, x) => Math.imul(h ^ (x >>> 0), 16777619) >>> 0, 2166136261);
export function symmetry(seed: number): Symmetry {
  const r = spotRand(seed),
    shuf = (a: number[]) => {
      a = [...a];
      for (let i = a.length - 1; i > 0; i--) {
        const j = r(i + 1);
        [a[i], a[j]] = [a[j]!, a[i]!];
      }
      return a;
    };
  // where each row (or column) goes: its band moves as a whole, and it can move within the band
  const lines = () => {
    const band = shuf([0, 1, 2]),
      inBand = [0, 1, 2].map(() => shuf([0, 1, 2]));
    return digits.map((_, k) => 3 * band[Math.floor(k / 3)]! + inBand[Math.floor(k / 3)]![k % 3]!);
  };
  const R = lines(),
    C = lines(),
    flip = r(2) === 1,
    D = [0, ...shuf(digits)];
  return {
    rows: R,
    cols: C,
    flip,
    digit: D,
    cell: cells.map((i) => (flip ? C[col(i)]! * 9 + R[row(i)]! : R[row(i)]! * 9 + C[col(i)]!)),
  };
}
export const symMask = (S: Symmetry, mask: number) => values(mask).reduce((a, n) => a | bit(S.digit[n]!), 0);
export function symBoard(S: Symmetry, b: Board, m: Notes) {
  const b2 = Array.from({ length: 81 }, () => 0),
    m2 = Array.from({ length: 81 }, () => 0);
  for (const i of cells) {
    const j = S.cell[i];
    b2[j!] = b[i] ? (S.digit[b[i]] ?? 0) : 0;
    m2[j!] = symMask(S, m[i] || 0);
  }
  return { b: b2, m: m2 };
}
export const symMove = (S: Symmetry, mv: Move): Move => ({
  ...mv,
  key: mv.key.map((i) => S.cell[i]!),
  put: mv.put ? [S.cell[mv.put[0]]!, S.digit[mv.put[1]]!] : null,
  cut: mv.cut.map(([i, n]) => [S.cell[i]!, S.digit[n]!]),
});
export const spotEmpty = (b: Board) => b.filter((x) => !x).length;
export const spotSingles = (b: Board, m: Notes) =>
  movesFor(b, m, S.NAKED_SINGLE).length + movesFor(b, m, S.HIDDEN_SINGLE).length;
// The one digit a level-1 board shows: the pattern's digit.
export const spotDigitOf = (mv: Move) => (mv.put ? mv.put[1] : mv.cut[0]![1]);
// An Empty Rectangle worth teaching: three or more box notes, so the row and column show as an L or a cross
// (its key is the box's notes and the link's two ends).
export const erWide = (mv: Pick<Move, 'key'> | null | undefined) => !!mv && mv.key.length >= 5;
// Is this position a fair spot-practice board for skill t? It has exactly one move of the skill and it erases
// one digit (as the drill boards do); before level 3 it also needs no single first.
export function spotFair(t: Technique, b: Board, m: Notes, early = false) {
  const mv = movesFor(b, m, t);
  if (mv.length !== 1) return false;
  if (t === S.NAKED_SINGLE) return true;
  if (t === S.HIDDEN_SINGLE) return !movesFor(b, m, S.NAKED_SINGLE).length;
  // an Empty Rectangle box with just two notes (one in its row, one in its column) is too thin to read as a shape
  if (t === S.ER && !erWide(mv[0])) return false;
  if (!early && spotSingles(b, m)) return false;
  return t === S.NAKED_SUBSET || t === S.HIDDEN_SUBSET || new Set(mv[0]!.cut.map((c) => c[1])).size === 1;
}
// Moving a board through time. Fill squares f with their answer (later in the game: the digit leaves the notes of
// the squares it sees), or blank solved squares z (earlier in the game: they get plain notes back, and their digit
// returns to the notes of the empty squares they see, where it is still possible). The squares are stored one
// character each (SPOT_SQ) in the catalog's spot lists, made offline by tools/build-spot-boards.mjs.
export const SPOT_SQ = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz!#%&()+,-.:;=>?@^_~';
export function spotShift(b0: Board, m0: Notes, g: Board | null, f: number[] = [], z: number[] = []) {
  const b = [...b0],
    m = [...m0];
  for (const i of f) {
    b[i] = g![i]!;
    m[i] = 0;
  }
  for (const i of f) for (const j of peers[i]!) if (!b[j]) m[j]! &= ~bit(g![i]!);
  for (const i of z) b[i] = 0;
  const cand = candidates(b);
  for (const i of z) m[i] = cand[i]!;
  for (const i of z) for (const j of peers[i]!) if (!b[j] && !z.includes(j)) m[j]! |= cand[j]! & bit(b0[i]!);
  return { b, m };
}
// The source positions for each level of one skill.
//   Every board has the pattern (Spot practice asks you to find it), so the catalog's "no move" boards aren't used.
//   Level 1, skills about one digit (spotOneDigit): the later half of the drill and lesson boards (fewest empty
//   squares), shown with one digit's notes. Other skills show
//   every note at every level, so their level 1 is the same boards fast-forwarded: squares filled in as a game
//   goes on, with the move kept and no single left (catalog spot[1]), about 10 fewer empty squares.
//   Level 2: every drill and lesson board, all notes.
//   Level 3: earlier in the game, about 8 more empty squares than level 2 (catalog spot[3]): the drill and lesson
//   boards rewound (solved squares blanked, their notes back), topped up with other skills' boards rewound and
//   Apply puzzles played forward, where this skill has exactly one move. Singles may still
//   be on a level-3 board (not for the singles skills): the question is only about this skill.
//   spot entries are [board, squares]: board is "kind:k" (this skill's) or "skill/kind:k"; squares one character
//   each (SPOT_SQ), filled for level 1 and Apply boards, blanked otherwise. tools/build-spot-boards.mjs makes them.
export function spotSources(cat: Catalog, t: Technique): Record<SpotLevel, { pos: SpotPosition[] }> {
  const C = cat[t],
    read = (s: string) => Array.from(s, Number);
  const mk = (key: string, b: Board, m: Notes) => ({ key, b, m, e: spotEmpty(b), move: movesFor(b, m, t)[0] });
  const pos = [
    ...C!.drill!.map((p, k) => ['drill:' + k, p] as const),
    ...C!.ex!.map((p, k) => ['ex:' + k, p] as const),
  ].map(([key, p]) => {
    const b = read(p.b);
    return mk(key, b, decodeNotes(b, p.d));
  });
  const byE = (L: SpotPosition[], dir = 1) => [...L].sort((a, b) => dir * (a.e - b.e) || (a.key < b.key ? -1 : 1)),
    half = Math.ceil(pos.length / 2);
  const moved = (lv: 1 | 3) => {
    const out = { pos: [] as SpotPosition[] };
    for (const [key, sq] of C!.spot?.[lv] ?? []) {
      const [u, k] = key.includes('/') ? key.split('/') : [t, key],
        [kind, n] = k.split(':'),
        p = cat[Number(u)]![kind as PoolKind]![Number(n)]!,
        b0 = read(p.b),
        m0 = decodeNotes(b0, p.d);
      const list = Array.from(sq, (c) => SPOT_SQ.indexOf(c)),
        fwd = lv === 1 || kind === 'apply';
      const { b, m } = fwd ? spotShift(b0, m0, solutions(b0, 1)[0]!, list, []) : spotShift(b0, m0, null, [], list);
      // (a board without the move would be from an older build: left out)
      const x = mk((lv === 1 ? 'late:' : 'early:') + key, b, m);
      if (x.move) out.pos.push(x);
    }
    return out;
  };
  // never fewer than 6 boards to pick from
  const fill = (L: SpotPosition[], from: SpotPosition[], n: number) => {
    for (const x of from) if (L.length < n && !L.includes(x)) L.push(x);
    return L;
  };
  const late = spotOneDigit(t) ? { pos: [] } : moved(1),
    early = moved(3);
  const out = {
    1: { pos: spotOneDigit(t) ? byE(pos).slice(0, half) : fill(late.pos, byE(pos), 6) },
    2: { pos },
    3: { pos: fill(early.pos, byE(pos, -1), 6) },
  };
  return out;
}
export function spotLevel(cat: Catalog, t: Technique, level: SpotLevel) {
  return spotSources(cat, t)[level];
}
// Board n of skill t's stream at a level. Reproducible: the same (t, level, n, avoid) gives the same board.
// avoid is the source of the board before, so the same source never comes twice in a row.
// About 1 in 4 boards used to have no pattern. That draw is still made, so every other board is the board it always
// was; wasNone marks the rest, so an answer saved on one of those before is skipped (spot.js).
export function spotBoard(
  cat: Catalog,
  t: Technique,
  level: SpotLevel,
  n: number,
  avoid = '',
  sources = spotLevel(cat, t, level),
) {
  const r = spotRand(spotSeed(t + 1, level, n + 1, 7)),
    P = sources.pos;
  const wasNone = r(4) === 0;
  let k = r(P.length);
  if (P[k]!.key === avoid && P.length > 1) k = (k + 1 + r(P.length - 1)) % P.length;
  const s = P[k],
    S = symmetry(spotSeed(t + 1, level, n + 1, 13)),
    { b, m } = symBoard(S, s!.b, s!.m);
  const only = level === 1 && spotOneDigit(t) ? S.digit[spotDigitOf(s!.move!)]! : 0;
  return { t, level, n, src: s!.key, wasNone, b, m, move: symMove(S, s!.move!), only, sym: S, from: s };
}
