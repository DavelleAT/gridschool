/* eslint-disable @typescript-eslint/no-non-null-assertion -- a missing board should fail the test */
import { describe, expect, it } from 'vitest';
import { S, bit, buildDrillTask, col, peers, pool, row, box, solutions, units, type Question } from './index';

// Codex R7b #2: where a pattern's numbers go can be told from either side ("the two rows put their 5s in these
// columns", "the two columns put theirs in these rows"), and both are true, so a player who picked the second was
// marked wrong for a valid reason. Here every option is read back as a claim and checked against the board itself, its
// notes, its placed numbers and, for where a number ends up, its solution: every wrong one false, every right one true.
type Claim = (m: RegExpMatchArray, q: Question) => boolean;

const digitOf = (q: Question) => q.x.facts!.digit!;
const key = (q: Question) => q.x.move!.key;
const cuts = (q: Question) => q.x.move!.cut.map(([j]) => j);
const kindIndex = (kind: string, i: number) => (kind === 'row' ? row(i) : kind === 'column' ? col(i) : box(i));
/** The squares that still have the pattern's number as a note. */
const noted = (q: Question) => q.x.b.flatMap((v, i) => (!v && q.x.m![i]! & bit(digitOf(q)) ? [i] : []));
/** The areas of one kind that hold the pattern. */
const lines = (q: Question, kind: string) => [...new Set(key(q).map((i) => kindIndex(kind, i)))];
const inLines = (q: Question, kind: string) => (i: number) => lines(q, kind).includes(kindIndex(kind, i));
/** Where the pattern's number really goes in its areas of one kind. */
const lands = (q: Question, kind: string) =>
  solutions(q.x.b)[0]!.flatMap((v, i) => (v === digitOf(q) && inLines(q, kind)(i) ? [i] : []));
/** Every number in the pattern's `from` areas lands in its `to` areas, one in each. */
const putsIn: (from: string, to: string, q: Question) => boolean = (from, to, q) => {
  const at = lands(q, from);
  return at.every(inLines(q, to)) && new Set(at.map((i) => kindIndex(to, i))).size === at.length;
};
/** Every note in the pattern's `from` areas is in its `to` areas. */
const confined = (from: string, to: string, q: Question) => noted(q).filter(inLines(q, from)).every(inLines(q, to));
const placed = (kind: string, q: Question) => q.x.b.some((v, i) => v === digitOf(q) && inLines(q, kind)(i));

const CLAIMS: [RegExp, Claim][] = [
  // Pointing and Box/Line
  [/^Every \d(?: note)? in the (row|column|box) is in one (row|column|box)\./, (m, q) => confined(m[1]!, m[2]!, q)],
  [
    /^The (row|column|box)’s \d (?:goes|has to go) in the (row|column|box), so it’s the \2’s \d too\.$/,
    (m, q) => putsIn(m[1]!, m[2]!, q),
  ],
  [
    /^(?:Seeing one pattern square is enough to lose an? \d|Any square that sees one pattern square loses its \d)\.$/,
    (_, q) =>
      noted(q)
        .filter((i) => !key(q).includes(i) && key(q).some((k) => peers[i]!.includes(k)))
        .every((i) => cuts(q).includes(i)),
  ],
  [/^The (row|column|box) already has its \d/, (m, q) => placed(m[1]!, q)],
  [/^They’re in the same (row|column|box) as the pattern squares\.$/, (m, q) => cuts(q).every(inLines(q, m[1]!))],
  // X-Wing and Swordfish
  [
    /^The (?:two|three) (row|column)s put their \ds in these (row|column)s, one in each\.$/,
    (m, q) => putsIn(m[1]!, m[2]!, q),
  ],
  [
    /^Each of these (row|column)s gets its \d from (?:one of )?the (?:two|three) (row|column)s\.$/,
    (m, q) => putsIn(m[1]!, m[2]!, q),
  ],
  [
    /^These (row|column)s have no \d notes outside the (?:two|three) (row|column)s\.$/,
    (m, q) => confined(m[1]!, m[2]!, q),
  ],
  [
    /^They’re all inside the (?:rectangle|grid) the pattern squares make\.$/,
    (_, q) =>
      cuts(q).every((i) =>
        [row, col].every((of) => {
          const at = key(q).map(of);
          return of(i) >= Math.min(...at) && of(i) <= Math.max(...at);
        }),
      ),
  ],
  [/^The (?:two|three) (row|column)s already have their \ds\.$/, (m, q) => placed(m[1]!, q)],
  [
    /^Each one shares a box with a pattern square\.$/,
    (_, q) => cuts(q).every((i) => key(q).some((k) => box(k) === box(i))),
  ],
];

describe('a wrong why option is false on the board shown, and the right one true (Codex R7b #2)', () => {
  it('reads a board the way the claims do', () => {
    expect(units[0]).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8]);
    expect(solutions(buildDrillTask(S.XWING, 'explain', 'drill', 0).x.b)).toHaveLength(1);
  });
  for (const name of ['POINTING', 'BOXLINE', 'XWING', 'SWORDFISH'] as const)
    it(name, () => {
      const t = S[name];
      let asked = 0;
      for (const kind of ['drill', 'ex'] as const)
        for (let i = 0; i < pool(t, kind).length; i++) {
          const q = buildDrillTask(t, 'explain', kind, i);
          expect(q.opts!.all, `${kind} ${String(i)}`).toHaveLength(4);
          expect(q.opts!.all.filter((o) => o.right)).toHaveLength(1);
          for (const o of q.opts!.all) {
            const read = CLAIMS.flatMap(([re, claim]) => {
              const m = o.text.match(re);
              return m ? [claim(m, q)] : [];
            });
            expect(read, `${kind} ${String(i)}: "${o.text}" is a ${o.right ? 'right' : 'wrong'} option`).toEqual([
              !!o.right,
            ]);
            asked++;
          }
        }
      expect(asked).toBeGreaterThanOrEqual(4 * 14);
    });
});
