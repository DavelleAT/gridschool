import { S, SUBSET_SKILLS, logicOrder } from './curriculum';
import type { Technique } from './curriculum';
import type { Board, Notes, Move, CellDigit, NoteDelta } from './types';

export interface ColourChain {
  n: number;
  cells: number[];
  side: Map<number, number>;
  links: [number, number, number][];
  sides: [number[], number[]];
}

// Solving engine: board helpers, techniques (findMoves), and search.
// Indexed accesses follow the 81-cell board and unit contracts.
export const digits = [1, 2, 3, 4, 5, 6, 7, 8, 9],
  cells = Array.from({ length: 81 }, (_, i) => i);
export const row = (i: number) => Math.floor(i / 9),
  col = (i: number) => i % 9,
  box = (i: number) => Math.floor(row(i) / 3) * 3 + Math.floor(col(i) / 3);
export const rows = digits.map((n) => cells.filter((i) => row(i) === n - 1)),
  cols = digits.map((n) => cells.filter((i) => col(i) === n - 1)),
  boxes = digits.map((n) => cells.filter((i) => box(i) === n - 1));
export const units = [...rows, ...cols, ...boxes],
  peers = cells.map((i) =>
    cells.filter((j) => j !== i && (row(i) === row(j) || col(i) === col(j) || box(i) === box(j))),
  );
export const bit = (n: number) => 1 << (n - 1),
  values = (mask: number) => digits.filter((n) => mask & bit(n)),
  size = (mask: number) => values(mask).length;
export const sameSet = <T>(set: ReadonlySet<T>, arr: readonly T[]) =>
  set.size === arr.length && arr.every((v) => set.has(v));
export const maskOf = (ns: readonly number[]) => ns.reduce((m, n) => m | bit(n), 0);
export const label = (i: number) => 'R' + String(row(i) + 1) + 'C' + String(col(i) + 1);
/* eslint-disable @typescript-eslint/no-non-null-assertion, @typescript-eslint/restrict-plus-operands -- Solver loops use validated boards and legacy messages. */
export const candidates = (b: readonly number[]): Notes =>
  b.map((n, i) => (n ? 0 : peers[i]!.reduce((m, j) => (b[j] ? m & ~bit(b[j]) : m), 511)));
export function* choose<T>(a: readonly T[], k: number, start = 0, sofar: T[] = []): Generator<T[]> {
  if (!k) {
    yield sofar;
    return;
  }
  for (let i = start; i <= a.length - k; i++) yield* choose(a, k - 1, i + 1, [...sofar, a[i]!]);
}
function* pairsOf<T>(items: readonly T[]): Generator<[T, T]> {
  for (const pair of choose(items, 2)) yield [pair[0]!, pair[1]!];
}
// keepIdle: also return patterns that erase nothing. Off by default, so solving and tests are unchanged.
export function findMoves(b: readonly number[], m: readonly number[], t: Technique, keepIdle = false): Move[] {
  const moves: Move[] = [],
    seen = new Set();
  const has = (i: number, n: number) => Boolean(m[i]! & bit(n));
  const add = (key: number[], reason: string, put: CellDigit | null = null, cut: CellDigit[] = []) => {
    key = [...new Set(key)].sort((a, b) => a - b);
    cut = cut.filter(([i, n]) => has(i, n)).sort(([a, x], [b, y]) => a - b || x - y);
    const id = JSON.stringify([key, put, cut]);
    if ((put || cut.length || keepIdle) && !seen.has(id)) {
      seen.add(id);
      moves.push({ t, key, reason, put, cut });
    }
  };
  if (t === S.SCAN || t === S.HIDDEN_SINGLE) {
    for (const u of units)
      for (const n of digits) {
        const at = u.filter((i) => has(i, n));
        if (at.length !== 1) continue;
        const i = at[0]!;
        if (t === S.HIDDEN_SINGLE && size(m[i]!) < 2) continue;
        const blockers = peers[i]!.filter((j) => b[j] === n);
        const evidence =
          t === S.SCAN
            ? u.filter((j) => j !== i).flatMap((j) => (b[j] ? [j] : peers[j]!.filter((k) => b[k] === n)))
            : [...u.filter((j) => j !== i && !b[j]), ...blockers];
        if (t === S.SCAN && u.some((j) => !b[j] && j !== i && !peers[j]!.some((k) => b[k] === n))) continue;
        add(
          [i],
          n +
            ' has only one available position in the ' +
            (u === rows[row(i)] ? 'row' : u === cols[col(i)] ? 'column' : 'box') +
            ' containing ' +
            label(i) +
            '.',
          [i, n],
        );
        const latest = moves.at(-1);
        if (latest?.put && latest.put[0] === i && latest.put[1] === n && !latest.scope) {
          latest.evidence = [...new Set(evidence)];
          latest.scope = [...u];
          if (t === S.SCAN) {
            const blocked = u.filter((j) => j !== i && !b[j]);
            latest.reason += blocked.length
              ? ' ' +
                blocked
                  .map((j) => label(j) + ' already sees a ' + n + ' at ' + label(peers[j]!.find((k) => b[k] === n)!))
                  .join('. ') +
                '.'
              : ' Every other square in that unit is filled.';
          }
        }
      }
  }
  if (t === S.NAKED_SINGLE)
    for (const i of cells)
      if (size(m[i]!) === 1) {
        const n = values(m[i]!)[0]!;
        add([i], label(i) + ' has just one remaining candidate, ' + n + '.', [i, n]);
      }
  if (t === S.NAKED_SUBSET || t === S.HIDDEN_SUBSET)
    for (const u of units)
      for (const k of [2, 3, 4]) {
        const empty = u.filter((i) => m[i]);
        if (empty.length <= k) continue;
        if (t === S.NAKED_SUBSET)
          for (const group of choose(
            empty.filter((i) => size(m[i]!) >= 2 && size(m[i]!) <= k),
            k,
          )) {
            const ns = values(group.reduce((a, i) => a | m[i]!, 0));
            if (ns.length === k)
              add(
                group,
                'These ' +
                  k +
                  ' cells must use ' +
                  ns.join(', ') +
                  '. Those numbers can be erased from other cells in their shared unit.',
                null,
                empty.filter((i) => !group.includes(i)).flatMap((i) => ns.map<CellDigit>((n) => [i, n])),
              );
          }
        if (t === S.HIDDEN_SUBSET)
          for (const ns of choose(digits, k)) {
            const group = empty.filter((i) => ns.some((n) => has(i, n)));
            if (group.length === k && ns.every((n) => group.filter((i) => has(i, n)).length >= 2))
              add(
                group,
                'Within this unit, ' +
                  ns.join(', ') +
                  ' appear only in these ' +
                  k +
                  ' cells. Erase every other candidate from those cells.',
                null,
                group.flatMap((i) =>
                  values(m[i]!)
                    .filter((n) => !ns.includes(n))
                    .map<CellDigit>((n) => [i, n]),
                ),
              );
          }
      }
  if (t === S.POINTING || t === S.BOXLINE)
    for (const [axis, lines] of [
      [row, rows],
      [col, cols],
    ] as const)
      for (const n of digits) {
        if (t === S.POINTING)
          for (const u of boxes) {
            const at = u.filter((i) => has(i, n));
            if (at.length >= 2 && at.every((i) => axis(i) === axis(at[0]!)))
              add(
                at,
                'Every ' +
                  n +
                  ' in this box lies on one line. That line cannot contain another ' +
                  n +
                  ' outside the box.',
                null,
                lines[axis(at[0]!)]!.filter((i) => box(i) !== box(at[0]!)).map((i) => [i, n]),
              );
          }
        if (t === S.BOXLINE)
          for (const u of lines) {
            const at = u.filter((i) => has(i, n));
            if (at.length >= 2 && at.every((i) => box(i) === box(at[0]!)))
              add(
                at,
                'Every ' + n + ' on this line lies in one box. Erase ' + n + ' from the other cells of that box.',
                null,
                boxes[box(at[0]!)]!.filter((i) => axis(i) !== axis(at[0]!)).map((i) => [i, n]),
              );
          }
      }
  if (t === S.XWING || t === S.SWORDFISH)
    for (const [lines, cross, coord] of [
      [rows, cols, col],
      [cols, rows, row],
    ] as const)
      for (const n of digits) {
        const k = t === S.XWING ? 2 : 3;
        const options = lines.map((u) => u.filter((i) => has(i, n))).filter((a) => a.length >= 2 && a.length <= k);
        for (const group of choose(options, k)) {
          const at = group.flat(),
            covering = [...new Set(at.map(coord))];
          if (covering.length !== k) continue;
          const bases = at.map((i) => (lines === rows ? row(i) : col(i)));
          add(
            at,
            'These ' +
              k +
              ' parallel lines must each place a ' +
              n +
              ' across the same ' +
              k +
              ' crossing lines. Erase ' +
              n +
              ' from the other cells on those crossing lines.',
            null,
            covering
              .flatMap((j) => cross[j]!)
              .filter((i) => !bases.includes(lines === rows ? row(i) : col(i)))
              .map((i) => [i, n]),
          );
        }
      }
  // Skyscraper: two parallel lines where n has exactly two notes each. One end of each shares a crossing line
  // (the floor); the other two ends (the roof) don't. Only one floor square can be n, so a roof square is n,
  // and any square that sees both roof squares can't be n. Both ends lining up would be an X-Wing instead.
  if (t === S.SKYSCRAPER)
    for (const [lines, coord] of [
      [rows, col],
      [cols, row],
    ] as const)
      for (const n of digits) {
        const pairs = lines.map((u) => u.filter((i) => has(i, n))).filter((a): a is [number, number] => a.length === 2);
        for (const [p, q] of pairsOf(pairs))
          for (const [fa, ra] of [
            [p[0], p[1]],
            [p[1], p[0]],
          ])
            for (const [fb, rb] of [
              [q[0], q[1]],
              [q[1], q[0]],
            ]) {
              if (coord(fa!) !== coord(fb!) || coord(ra!) === coord(rb!)) continue;
              add(
                [...p, ...q],
                'Skyscraper on ' + n + ': one of the roof cells must be ' + n + '.',
                null,
                peers[ra!]!.filter((i) => peers[rb!]!.includes(i) && ![fa, fb].includes(i)).map((i) => [i, n]),
              );
            }
      }
  // Two-String Kite: a row and a column where n has exactly two notes each. One end of each sits in the same box
  // (the knot), in different squares. Only one knot square can be n, so a free end is n, and any square that
  // sees both free ends can't be n.
  if (t === S.KITE)
    for (const n of digits) {
      const two = (us: number[][]) =>
        us.map((u) => u.filter((i) => has(i, n))).filter((a): a is [number, number] => a.length === 2);
      for (const R of two(rows))
        for (const C of two(cols))
          for (const [ka, ra] of [
            [R[0], R[1]],
            [R[1], R[0]],
          ])
            for (const [kb, cb] of [
              [C[0], C[1]],
              [C[1], C[0]],
            ]) {
              if (
                R.some((i) => C.includes(i)) ||
                box(ka!) !== box(kb!) ||
                box(ra!) === box(ka!) ||
                box(cb!) === box(kb!)
              )
                continue;
              add(
                [...R, ...C],
                'Two-String Kite on ' + n + ': one of the free ends must be ' + n + '.',
                null,
                peers[ra!]!.filter((i) => peers[cb!]!.includes(i) && ![ka, kb].includes(i)).map((i) => [i, n]),
              );
            }
    }
  // Simple Coloring: for one digit, join its strong links into a chain and color the squares in two alternating
  // colors. One color is the digit, the other isn't. Two squares of one color in the same area: that color is
  // false. A square outside the chain that sees both colors can't be the digit. Chains of 4+ squares only.
  if (t === S.COLORING)
    for (const n of digits)
      for (const ch of colourChains(b, m, n)) {
        const [A, B] = ch.sides;
        for (const side of [A, B])
          if (side.some((i, k) => side.slice(k + 1).some((j) => peers[i]!.includes(j))))
            add(
              ch.cells,
              'Simple Coloring on ' + n + ': two squares of one color share an area, so that color can’t be ' + n + '.',
              null,
              side.map((i) => [i, n]),
            );
        add(
          ch.cells,
          'Simple Coloring on ' + n + ': these squares see both colors, so they can’t be ' + n + '.',
          null,
          cells
            .filter(
              (i) =>
                !ch.cells.includes(i) &&
                has(i, n) &&
                A.some((a) => peers[i]!.includes(a)) &&
                B.some((c) => peers[i]!.includes(c)),
            )
            .map((i) => [i, n]),
        );
      }
  if (t === S.XYWING)
    for (const pivot of cells.filter((i) => size(m[i]!) === 2)) {
      const wings = peers[pivot]!.filter((i) => size(m[i]!) === 2 && size(m[i]! & m[pivot]!) === 1);
      for (const [a, b] of pairsOf(wings)) {
        const shared = m[a]! & m[b]!;
        if ((m[a]! & m[pivot]!) === (m[b]! & m[pivot]!) || size(shared) !== 1 || shared & m[pivot]!) continue;
        const n = values(shared)[0]!;
        add(
          [pivot, a, b],
          'The pivot at ' +
            label(pivot) +
            ' sees both wings. Either pivot value forces ' +
            n +
            ' into one wing, so any cell seeing both wings can erase ' +
            n +
            '.',
          null,
          peers[a]!.filter((i) => peers[b]!.includes(i)).map((i) => [i, n]),
        );
      }
    }
  // XYZ-Wing: a pivot with three notes (x, y, z) and two wings it sees, one with x and z, one with y and z.
  // Whatever the pivot is, z lands in the pivot or a wing, so a square that sees all three can't be z.
  // All three in one area would be a naked triple, so that shape is left to the triple.
  if (t === S.XYZWING)
    for (const pivot of cells.filter((i) => size(m[i]!) === 3)) {
      const wings = peers[pivot]!.filter((i) => size(m[i]!) === 2 && !(m[i]! & ~m[pivot]!));
      for (const [a, c] of pairsOf(wings)) {
        if (m[a] === m[c] || (m[a]! | m[c]!) !== m[pivot]) continue;
        if (units.some((u) => u.includes(pivot) && u.includes(a) && u.includes(c))) continue;
        const z = values(m[a]! & m[c]!)[0]!;
        add(
          [pivot, a, c],
          'XYZ-Wing on ' + z + ': the pivot at ' + label(pivot) + ' or one of its wings must be ' + z + '.',
          null,
          peers[pivot]!.filter((i) => peers[a]!.includes(i) && peers[c]!.includes(i)).map((i) => [i, z]),
        );
      }
    }
  // W-Wing: two squares with the same two notes (x, y) that don't see each other (seeing each other would make a
  // naked pair), and a strong link on y with one end seeing each square. If neither square were x, both would be y,
  // and neither end of the link could be y. So one of them is x, and a square that sees both can't be x.
  if (t === S.WWING) {
    const two = cells.filter((i) => size(m[i]!) === 2);
    for (const [a, c] of pairsOf(two)) {
      if (m[a] !== m[c] || peers[a]!.includes(c)) continue;
      for (const [x, y] of [
        [values(m[a]!)[0]!, values(m[a]!)[1]!],
        [values(m[a]!)[1]!, values(m[a]!)[0]!],
      ] as const)
        for (const u of units) {
          const at = u.filter((i) => has(i, y));
          if (at.length !== 2 || at.includes(a) || at.includes(c)) continue;
          for (const [ea, ec] of [
            [at[0]!, at[1]!],
            [at[1]!, at[0]!],
          ] as const) {
            if (!peers[a]!.includes(ea) || !peers[c]!.includes(ec)) continue;
            add(
              [a, c, ea, ec],
              'W-Wing on ' +
                x +
                ': the squares at ' +
                label(a) +
                ' and ' +
                label(c) +
                ' are linked by a strong link on ' +
                y +
                ', so one of them is ' +
                x +
                '.',
              null,
              peers[a]!.filter((i) => peers[c]!.includes(i)).map((i) => [i, x]),
            );
          }
        }
    }
  }
  // Empty Rectangle: in a box, every note for n sits in one row r plus one column c of the box (with notes off the
  // crossing on both), so the box's n is in r or in c. A strong link on n in a line outside the box, with one end
  // in line with c (or r), puts n at that end or at the far end. The square in r (or c) that the far end sees
  // can't be n: if it were, the far end wouldn't be, the near end would, and the box would have no room for n.
  if (t === S.ER)
    for (const n of digits)
      for (const B of boxes) {
        const at = B.filter((i) => has(i, n)),
          bR = [...new Set(B.map(row))],
          bC = [...new Set(B.map(col))];
        if (at.length < 2) continue;
        for (const r of bR)
          for (const c of bC) {
            if (!at.every((i) => row(i) === r || col(i) === c)) continue;
            if (!at.some((i) => row(i) === r && col(i) !== c) || !at.some((i) => col(i) === c && row(i) !== r))
              continue;
            // a link along a row outside the box's band, near end in column c: erase in row r, under the far end
            // a link down a column outside the box's stack, near end in row r: erase in column c, beside the far end
            for (const [lines, band, near, far, cross, spot] of [
              [rows, bR, (i: number) => col(i) === c, bC, col, (i: number) => r * 9 + col(i)],
              [cols, bC, (i: number) => row(i) === r, bR, row, (i: number) => row(i) * 9 + c],
            ] as const)
              for (const L of lines) {
                if (band.includes(lines === rows ? row(L[0]!) : col(L[0]!))) continue;
                const ends = L.filter((i) => has(i, n));
                if (ends.length !== 2) continue;
                for (const [e1, e2] of [
                  [ends[0]!, ends[1]!],
                  [ends[1]!, ends[0]!],
                ] as const) {
                  if (!near(e1) || far.includes(cross(e2))) continue;
                  add(
                    [...at, e1, e2],
                    'Empty Rectangle on ' +
                      n +
                      ': the box’s ' +
                      n +
                      ' is in row ' +
                      (r + 1) +
                      ' or column ' +
                      (c + 1) +
                      ', and the strong link puts ' +
                      n +
                      ' at ' +
                      label(e1) +
                      ' or ' +
                      label(e2) +
                      '.',
                    null,
                    [[spot(e2), n]],
                  );
                }
              }
          }
      }
  return moves;
}

export function apply(b: Board, m: Notes, move: Move) {
  if (move.put) {
    const [i, n] = move.put;
    b[i] = n;
    m[i] = 0;
    for (const j of peers[i]!) m[j]! &= ~bit(n);
  }
  for (const [i, n] of move.cut) m[i]! &= ~bit(n);
}
export function trace(
  start: readonly number[],
  ban: Technique | -1 = -1,
  order = logicOrder,
  initial: readonly number[] | null = null,
) {
  const b = [...start],
    m = initial ? [...initial] : candidates(b),
    steps = [];
  while (b.includes(0)) {
    let move;
    for (const t of order) {
      if (t === ban) continue;
      move = findMoves(b, m, t)[0];
      if (move) break;
    }
    if (!move) break;
    steps.push(move);
    apply(b, m, move);
  }
  return { b, m, steps, done: !b.includes(0) };
}
// Merge engine moves that describe the same pattern (same cells, same placement) into one teaching move. A pattern
// about one number stays one number: two can use the same cells, and the words name only one. A subset's numbers are
// its squares', so its moves in two areas are still one.
export function movesFor(b: readonly number[], m: readonly number[], t: Technique) {
  const map = new Map<string, Move>();
  for (const mv of findMoves(b, m, t)) {
    const k = JSON.stringify([mv.key, mv.put, SUBSET_SKILLS.has(t) ? null : mv.cut[0]?.[1]]),
      e = map.get(k);
    if (e) {
      for (const c of mv.cut) if (!e.cut.some((x) => x[0] === c[0] && x[1] === c[1])) e.cut.push(c);
      e.cut.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    } else map.set(k, { ...mv, cut: [...mv.cut] });
  }
  return [...map.values()];
}
// Look for a move on these notes that erases this candidate.
export function canProveErase(
  b: readonly number[],
  m: readonly number[],
  i: number,
  d: number,
  onProof?: (move: Move) => void,
) {
  for (const t of logicOrder)
    for (const mv of movesFor(b, m, t)) {
      if (mv.cut.some(([j, n]) => j === i && n === d)) {
        onProof?.(mv);
        return true;
      }
    }
  return false;
}

// Strong links: a digit with exactly two notes in a row, column or box. One of the two squares must be that digit.
// Returns [{u,n,cells:[a,b]}] for one digit, or for every digit when n is left out.
export function strongLinks(b: readonly number[], m: readonly number[], n = 0) {
  const out: { u: number; n: number; cells: [number, number] }[] = [];
  for (const d of n ? [n] : digits)
    for (let u = 0; u < 27; u++) {
      if (units[u]!.some((i) => b[i] === d)) continue;
      const cs = units[u]!.filter((i) => !b[i] && m[i]! & bit(d));
      if (cs.length === 2) out.push({ u, n: d, cells: [cs[0]!, cs[1]!] });
    }
  return out;
}
// Chains for Simple Coloring: each group of squares joined by strong links on digit n, colored in two
// alternating sides. links lists [a,b,unit] in the order the coloring reaches them (for the walkthrough).
export function colourChains(b: readonly number[], m: readonly number[], n: number) {
  const L = strongLinks(b, m, n),
    adj = new Map<number, [number, number][]>();
  for (const {
    u,
    cells: [a, c],
  } of L) {
    for (const [x, y] of [
      [a, c],
      [c, a],
    ] as const) {
      if (!adj.has(x)) adj.set(x, []);
      adj.get(x)!.push([y, u]);
    }
  }
  const seen = new Map<number, number>(),
    out: ColourChain[] = [];
  for (const start of [...adj.keys()].sort((x, y) => x - y)) {
    if (seen.has(start)) continue;
    const side = new Map([[start, 0]]),
      links: [number, number, number][] = [],
      q = [start],
      done = new Set();
    let odd = false;
    while (q.length) {
      const x = q.shift();
      for (const [y, u] of adj.get(x!)!) {
        const id = Math.min(x!, y) + '-' + Math.max(x!, y);
        if (!done.has(id)) {
          done.add(id);
          links.push([x!, y, u]);
        }
        if (!side.has(y)) {
          side.set(y, 1 - side.get(x!)!);
          q.push(y);
        } else if (side.get(y) === side.get(x!)) odd = true;
      }
    }
    side.forEach((v, k) => seen.set(k, v));
    const cs = [...side.keys()];
    if (odd || cs.length < 4) continue;
    out.push({ n, cells: cs, side, links, sides: [cs.filter((i) => !side.get(i)), cs.filter((i) => side.get(i))] });
  }
  return out;
}
// Notes are stored as differences from the plain candidates of the board.
export const decodeNotes = (b: readonly number[], d: readonly NoteDelta[] = []) => {
  const m = candidates(b);
  for (const [i, mask] of d) m[i] = mask;
  return m;
};
export const encodeNotes = (b: readonly number[], m: readonly number[]): NoteDelta[] => {
  const c = candidates(b);
  return cells.filter((i) => !b[i] && m[i] !== c[i]).map((i) => [i, m[i]!]);
};
// Search for completed grids to verify uniqueness, check moves in Play and Use it, and deal Spot boards.
export function solutions(
  start: readonly number[],
  limit = 2,
  shuffle: (choices: number[]) => number[] = (a) => a,
): Board[] {
  const b = [...start],
    out: Board[] = [];
  function visit() {
    let best = -1,
      choices: number[] = [];
    for (let i = 0; i < 81; i++)
      if (!b[i]) {
        let mask = 511;
        for (const j of peers[i]!) if (b[j]) mask &= ~bit(b[j]);
        const ns = values(mask);
        if (!ns.length) return;
        if (best < 0 || ns.length < choices.length) {
          best = i;
          choices = ns;
          if (ns.length === 1) break;
        }
      }
    if (best < 0) {
      out.push([...b]);
      return;
    }
    for (const n of shuffle(choices)) {
      b[best] = n;
      visit();
      b[best] = 0;
      if (out.length >= limit) return;
    }
  }
  if (!b.some((n, i) => n && peers[i]!.some((j) => b[j] === n))) visit();
  return out;
}
