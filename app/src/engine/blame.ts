// Why one square doesn't belong in the pattern you picked, when it's the only one that doesn't. Every sentence is a fact
// about that square and the ones you picked with it, read off the board's notes. None says what to tap instead, and the
// pattern's number is said only where the question names it, or where it's the one number the other squares all share.
import { S, SPOT_ONE_DIGIT, type Technique } from './curriculum';
import type { Position } from './question';
import { bit, box, col, peers, row, size, units, values } from './solver';
import { numWord } from './words';
/* eslint-disable @typescript-eslint/no-non-null-assertion -- the question invariants check.ts relies on too */

const nth = (k: number) => (k === 3 ? 'third' : 'fourth');
const notesSay = (k: number) => `It has ${numWord(k)} ${k === 1 ? 'note' : 'notes'}.`;

const SAY = {
  lacks: (d: number) => `It has no ${String(d)} note.`,
  unshared: () => 'The others all have a number this one doesn’t.',
  box: () => 'It’s in a different box. They all have to be in one.',
  offLine: () => 'It isn’t in line with the others.',
  line: (kind: string, max: number) =>
    `It makes a ${nth(max + 1)} ${kind}. ${max === 2 ? 'An X-Wing' : 'A Swordfish'} has just ${numWord(max)}.`,
  lines: (max: number) =>
    `It makes a ${nth(max + 1)} row and a ${nth(max + 1)} column. ${max === 2 ? 'An X-Wing' : 'A Swordfish'} has just ${numWord(max)} of each.`,
  places: (d: number, of: string) => `Neither its row nor its column has just ${of} places for ${String(d)}.`,
  tower: () => 'The four squares sit in just two rows or two columns. With this one, they don’t.',
  strings: () => 'Two squares share a row, and the other two share a column. With this one, they don’t.',
  unlinked: (d: number) =>
    `It has no strong link: its row, column and box each have more than two places for ${String(d)}.`,
  otherChain: () => 'It has a strong link, but not one that joins the chain.',
  offBox: (d: number) => `It isn’t in the box with the others, and it has no strong link on ${String(d)}.`,
  xySize: (k: number) => `${notesSay(k)} Every square in an XY-Wing has two.`,
  xyzSize: (k: number) => `${notesSay(k)} The pivot has three, and each wing has two.`,
  xyzPivots: () => 'It has three notes, and so does another one. Only the pivot has three.',
  xyzNoPivot: () => 'It has two notes, like the others. One of them, the pivot, has to have three.',
  twins: () => 'It has the same two notes as another one. Here they all have to be different.',
  numbers: (k: number) => `The three squares hold just three numbers. With this one, there are ${numWord(k)}.`,
  alone: () => 'It doesn’t see either of the others.',
  noPivot: () => 'One of the three, the pivot, has to see the other two. With this one, none does.',
  wNotes: () => 'The two wings have the same two notes. This square’s notes don’t match any of the others.',
  wLink: () => 'The two squares that aren’t wings have to be a strong link. With this one, they aren’t.',
  wSee: () => 'It sees the other wing. The two wings can’t share a row, column or box.',
  wEnds: () => 'It has a wing’s notes, but it doesn’t see either end of the strong link.',
};

const places = (x: Position, u: number, d: number) => units[u]!.filter((j) => !x.b[j] && x.m![j]! & bit(d));
const count = (x: Position, u: number, d: number) => places(x, u, d).length;
const common = (x: Position, at: readonly number[]) => at.reduce((m, j) => m & x.m![j]!, 0x1ff);
const linked = (x: Position, a: number, c: number, d: number) =>
  units.some((u, k) => u.includes(a) && u.includes(c) && count(x, k, d) === 2 && !!(x.m![a]! & x.m![c]! & bit(d)));
const spread = (at: readonly number[], of: (i: number) => number) => new Set(at.map(of)).size;

/** `i` is the one square that isn't in the pattern, `others` the ones picked with it (they are), `named` the number the
 *  question names, or 0. Nothing where no fact here says why. */
export function blame(x: Position, i: number, others: readonly number[], named: number): string | undefined {
  const { t } = x;
  if (!x.m || x.b[i]) return undefined;
  return SPOT_ONE_DIGIT.has(t) ? oneNumber(x, i, others, named) : wings(x, i, others);
}

function oneNumber(x: Position, i: number, others: readonly number[], named: number): string | undefined {
  const { t } = x;
  const m = x.m!;
  const shared = others.length > 1 ? common(x, others) : 0;
  const d = named || (size(shared) === 1 ? values(shared)[0]! : 0);
  if (d && !(m[i]! & bit(d))) return SAY.lacks(d);
  if (!d && shared && !(m[i]! & shared)) return SAY.unshared();
  const all = [...others, i];
  const row2 = d ? count(x, row(i), d) : 0;
  const col2 = d ? count(x, 9 + col(i), d) : 0;
  const box2 = d ? count(x, 18 + box(i), d) : 0;
  switch (t) {
    case S.POINTING:
    case S.BOXLINE:
      if (others.length && box(others[0]!) !== box(i)) return SAY.box();
      return others.length > 1 && spread(all, row) > 1 && spread(all, col) > 1 ? SAY.offLine() : undefined;
    case S.XWING:
    case S.SWORDFISH: {
      const max = t === S.XWING ? 2 : 3;
      const over = [spread(all, row) > max && 'row', spread(all, col) > max && 'column'].filter((k) => k !== false);
      if (over.length) return over.length > 1 ? SAY.lines(max) : SAY.line(over[0]!, max);
      const fits = (k: number) => k >= 2 && k <= max;
      return d && !fits(row2) && !fits(col2) ? SAY.places(d, max === 2 ? 'two' : 'two or three') : undefined;
    }
    case S.SKYSCRAPER:
      if (spread(all, row) > 2 && spread(all, col) > 2) return SAY.tower();
      return d && row2 !== 2 && col2 !== 2 ? SAY.places(d, 'two') : undefined;
    case S.KITE: {
      if (d && row2 !== 2 && col2 !== 2) return SAY.places(d, 'two');
      const strings = all.some((a) =>
        all.some((c) => {
          const rest = all.filter((k) => k !== a && k !== c);
          return a !== c && row(a) === row(c) && spread(rest, col) === 1;
        }),
      );
      return all.length === 4 && !strings ? SAY.strings() : undefined;
    }
    case S.COLORING:
      if (!d) return undefined;
      if (row2 > 2 && col2 > 2 && box2 > 2) return SAY.unlinked(d);
      return [row2, col2, box2].includes(2) ? SAY.otherChain() : undefined;
    case S.ER: {
      const home = others.find((a) => others.some((c) => c !== a && box(c) === box(a)));
      return d && home !== undefined && box(home) !== box(i) && ![row2, col2, box2].includes(2)
        ? SAY.offBox(d)
        : undefined;
    }
    default:
      return undefined;
  }
}

function wings(x: Position, i: number, others: readonly number[]): string | undefined {
  const { t } = x;
  const m = x.m!;
  const k = size(m[i]!);
  const sees = (a: number, c: number) => peers[a]!.includes(c);
  if (t === S.WWING) {
    if (others.length !== 3) return undefined;
    const two = x.facts!.ww!.wings;
    if (two.every((a) => others.includes(a))) {
      // both wings are in: it's the link that isn't one
      const end = others.find((a) => !two.includes(a))!;
      return values(m[two[0]!]!).some((d) => linked(x, i, end, d)) ? undefined : SAY.wLink();
    }
    if (others.every((a) => m[a] !== m[i])) return SAY.wNotes();
    const wing = others.find((a) => two.includes(a))!;
    if (m[i] !== m[wing]) return undefined;
    if (sees(i, wing)) return SAY.wSee();
    return others.some((a) => a !== wing && sees(i, a)) ? undefined : SAY.wEnds();
  }
  if (t === S.XYWING && k !== 2) return SAY.xySize(k);
  if (t === S.XYZWING) {
    if (k !== 2 && k !== 3) return SAY.xyzSize(k);
    if (k === 3 && others.some((a) => size(m[a]!) === 3)) return SAY.xyzPivots();
    if (k === 2 && others.length === 2 && others.every((a) => size(m[a]!) === 2)) return SAY.xyzNoPivot();
  }
  if (t !== S.XYWING && t !== S.XYZWING) return undefined;
  if (others.some((a) => m[a] === m[i])) return SAY.twins();
  const all = [...others, i];
  const held = size(all.reduce((a, c) => a | m[c]!, 0));
  if (others.length && held > 3) return SAY.numbers(held);
  if (others.length !== 2) return undefined;
  if (others.every((a) => !sees(a, i))) return SAY.alone();
  return all.some((a) => all.every((c) => c === a || sees(a, c))) ? undefined : SAY.noPivot();
}

const thirdSay = (d: number) =>
  `The outlined square could be ${String(d)} too. An X-Wing needs two lines with just two places each.`;

/** A box of four squares on one number that isn't an X-Wing: a square that number could also go in, in one of their
 *  lines. Never one of the answer's own. */
export function thirdPlace(x: Position, picked: readonly number[], d: number): { cell: number; line: string } | null {
  const lines = [...new Set([...picked.map(row), ...picked.map((i) => 9 + col(i))])];
  for (const u of lines) {
    const at = places(x, u, d);
    const cell = at.find((i) => !picked.includes(i) && !x.move!.key.includes(i));
    if (at.length > 2 && cell !== undefined)
      return {
        cell,
        line: thirdSay(d),
      };
  }
  return null;
}

/** Every sentence `blame` can say of a skill's pattern, for the size of the words. */
export function blameSays(t: Technique): string[] {
  const near = [SAY.lacks(8), SAY.unshared()];
  switch (t) {
    case S.POINTING:
    case S.BOXLINE:
      return [...near, SAY.box(), SAY.offLine()];
    case S.XWING:
      return [...near, SAY.line('column', 2), SAY.lines(2), SAY.places(8, 'two'), thirdSay(8)];
    case S.SWORDFISH:
      return [...near, SAY.line('column', 3), SAY.lines(3), SAY.places(8, 'two or three')];
    case S.SKYSCRAPER:
      return [...near, SAY.tower(), SAY.places(8, 'two')];
    case S.KITE:
      return [...near, SAY.strings(), SAY.places(8, 'two')];
    case S.COLORING:
      return [...near, SAY.unlinked(8), SAY.otherChain()];
    case S.ER:
      return [...near, SAY.offBox(8)];
    case S.XYWING:
      return [SAY.xySize(3), SAY.twins(), SAY.numbers(5), SAY.alone(), SAY.noPivot()];
    case S.XYZWING:
      return [
        SAY.xyzSize(4),
        SAY.xyzPivots(),
        SAY.xyzNoPivot(),
        SAY.twins(),
        SAY.numbers(5),
        SAY.alone(),
        SAY.noPivot(),
      ];
    case S.WWING:
      return [SAY.wNotes(), SAY.wLink(), SAY.wSee(), SAY.wEnds()];
    default:
      return [];
  }
}
