import { box, col, row } from './solver';
/* eslint-disable @typescript-eslint/no-non-null-assertion, @typescript-eslint/restrict-plus-operands -- Catalog invariants and legacy message interpolation. */
// Words, the curriculum (T), where-to-look tips, positions, teaching facts and "Explain it" answer options.
/* ============================================================
   Words: everything the learner reads is built from these helpers.
   No R3C5-style labels anywhere in user-facing text.
   ============================================================ */
export const boxNames = [
  'top-left',
  'top-middle',
  'top-right',
  'middle-left',
  'center',
  'middle-right',
  'bottom-left',
  'bottom-middle',
  'bottom-right',
];
export const ORD = ['1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th', '9th'];
// Rows count from the top and columns from the left; the edges get names ("the top row", "the left column").
export const rowName = (r: number) => (r === 0 ? 'the top row' : r === 8 ? 'the bottom row' : 'the ' + ORD[r] + ' row');
export const colName = (c: number) =>
  c === 0 ? 'the left column' : c === 8 ? 'the right column' : 'the ' + ORD[c] + ' column';
export const unitName = (u: number) =>
  u < 9 ? rowName(u) : u < 18 ? colName(u - 9) : 'the ' + boxNames[u - 18] + ' box';
/** A unit as the lessons name it: "row 3", "column 7", "the top-left box". */
export const unitSay = (u: number) => (u < 9 ? 'row ' + (u + 1) : u < 18 ? 'column ' + (u - 8) : unitName(u));
export const unitKind = (u: number) => (u < 9 ? 'row' : u < 18 ? 'column' : 'box');
// What two squares share: their row, else their column, else their box.
export const sharedKind = (a: number, b: number) => (row(a) === row(b) ? 'row' : col(a) === col(b) ? 'column' : 'box');
export const cellName = (i: number) => 'row ' + (row(i) + 1) + ', column ' + (col(i) + 1);
export const list = (a: readonly (string | number | undefined)[], join = 'and') =>
  a.length < 2 ? String(a[0] ?? '') : a.slice(0, -1).join(', ') + ' ' + join + ' ' + a.at(-1);
export const cap = (s: string) => (s ? s[0]!.toUpperCase() + s.slice(1) : s);
// 'a' or 'an' before a digit or a technique name: an 8, an X-Wing, an XY-Wing, an elimination
export const aN = (x: string | number | undefined) => (/^(8|11|18|[aeiou]|x-|xy)/i.test(String(x)) ? 'an ' : 'a ') + x;
export const groupWord = (k?: number) => ['', '', 'pair', 'triple', 'quad'][k ?? -1] ?? 'group';
export const numWord = (n: number | undefined) =>
  ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'][n ?? -1] ?? String(n);
export const rowOf = (i: number) => row(i),
  colOf = (i: number) => 9 + col(i),
  boxOf = (i: number) => 18 + box(i);
export const unitsOfCell = (i: number) => [rowOf(i), colOf(i), boxOf(i)];
export const plural = (n: number, word: string) => (n === 1 ? word : word + 's');
export const hash = (s: string | number) => {
  let h = 2166136261;
  for (const ch of String(s)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return h >>> 0;
};
export function seededShuffle<T>(a: readonly T[], seed: number) {
  const shuffled = [...a];
  let s = seed || 1;
  for (let i = shuffled.length - 1; i > 0; i--) {
    s = (Math.imul(s ^ (s >>> 15), 2246822507) + i) >>> 0;
    const j = s % (i + 1);
    [shuffled[i], shuffled[j]] = [shuffled[j]!, shuffled[i]!];
  }
  return shuffled;
}

/** Coloring's two sets in a puzzle, as its board draws them: a green circle and a pink diamond. */
export const setWords = (text: string) =>
  text
    .replace(/\bblue square/g, 'green circle')
    .replace(/\borange square/g, 'pink diamond')
    .replace(/\bblue\b/g, 'green')
    .replace(/\borange\b/g, 'pink');
