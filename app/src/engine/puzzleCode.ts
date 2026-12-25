// A puzzle in a link: its first numbers and nothing else. 81 numbers fit in 45 characters, and two more catch a link
// that was cut off or changed on the way. Those are always letters or numbers: a phone leaves a mark at the end out of the
// link it makes. Codes are out in the world, and in saves: never change what one means.
// It imports nothing: the save module reads codes too.

const isBoardText = (s: string) => /^[0-9]{81}$/.test(s);
const ABC = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
const SIZE = 45;
// 61 letters and numbers: 61 * 61 checks, so one changed character, or two swapped, never gives the same one
const checkOf = (body: string): string => {
  const n = Array.from(body).reduce((sum, c) => (sum * 67 + ABC.indexOf(c) + 1) % 3721, 0);
  return (ABC[Math.floor(n / 61)] ?? '') + (ABC[n % 61] ?? '');
};

/** 81 characters, 0 for empty, as a code. */
export function puzzleCode(given: string): string {
  if (!isBoardText(given)) throw new RangeError('Expected 81 numbers from 0 to 9');
  let n = BigInt(given.replace(/^0+(?=\d)/, '')),
    out = '';
  for (let i = 0; i < SIZE; i++) {
    out = (ABC[Number(n % 64n)] ?? 'A') + out;
    n /= 64n;
  }
  return out + checkOf(out);
}
/** The first numbers, or null for a code that isn't whole. What they are still has to be checked (oneAnswer). */
export function readPuzzleCode(code: string): string | null {
  if (!/^[\w-]{47}$/.test(code)) return null;
  const body = code.slice(0, SIZE);
  if (checkOf(body) !== code.slice(SIZE)) return null;
  const n = Array.from(body).reduce((sum, c) => sum * 64n + BigInt(ABC.indexOf(c)), 0n);
  const text = n.toString().padStart(81, '0');
  return isBoardText(text) ? text : null;
}
