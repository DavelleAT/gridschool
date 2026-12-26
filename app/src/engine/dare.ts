// A dare: the piece a link can have after its puzzle's code, #/from/<code>/<dare>. One solve is a dare, two are the reply
// to one, and none is only who sent it. An older version of the app reads the code and leaves this piece alone.
// Anyone can write a link, so everything read from one is checked, and one that isn't whole is as if it weren't there.
// Like puzzleCode.ts it imports nothing (the save module reads these too), and links are out in the world: never change
// what one means. A new kind gets a new first letter.

/** Somebody's time on a puzzle. */
export interface Solve {
  /** which solve it is, so the phone it was made on knows it as its own */
  id: number;
  /** whole seconds, as Solved shows them */
  secs: number;
  /** hints had; any other help is one */
  hints: number;
  /** '' for none */
  name: string;
  /** how far into the solve each square was filled, 0 to 63 for each empty one in order; null when that wasn't kept */
  at: string | null;
}
export interface Dare {
  /** 'YYYY-MM-DD' for a day's puzzle */
  day: string | null;
  /** who sent it, when there's no time */
  by: string;
  solves: readonly [] | readonly [Solve] | readonly [Solve, Solve];
}

const ABC = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
const FIRST = 'd';
export const NAME_MOST = 12;
const NAME_BYTES = 60;
/** 99:59:59: a longer time can't be sent, and one in a link isn't read. */
export const SECS_MOST = 359_999;
export const HINTS_MOST = 63;
/** A little over the longest there is: looked at before anything reads a link. */
export const DARE_LONGEST = 400;

// ---------------------------------------------------------------- names

const letters = (s: string): string[] =>
  typeof Intl.Segmenter === 'function'
    ? Array.from(new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(s), (x) => x.segment)
    : Array.from(s);
/** A name while it's being typed: letters, numbers, spaces, - and ' only, 12 at most, and no pile of accents on one. */
export function typedName(s: string): string {
  const plain = s
    .slice(0, 200)
    .normalize('NFC')
    .replace(/[^\p{L}\p{M}\p{N} '’-]/gu, '')
    .replace(/(\p{M}{2})\p{M}+/gu, '$1')
    .replace(/\s+/g, ' ')
    .replace(/^[\s\p{M}]+/u, '');
  let out = '';
  for (const c of letters(plain).slice(0, NAME_MOST)) {
    if (new TextEncoder().encode(out + c).length > NAME_BYTES) break;
    out += c;
  }
  return out;
}
/** A name as it's kept, sent and shown: '' unless there's a letter or a number in it. */
export function cleanName(s: string): string {
  const name = typedName(s).trim();
  return /[\p{L}\p{N}]/u.test(name) ? name : '';
}
/** The app's two fonts have English letters only. A name with any other is shown in the phone's own font, all of it. */
export const inOurFonts = (name: string): boolean => /^[\x20-\x7e’]*$/.test(name);

// ---------------------------------------------------------------- writing one

const num = (n: number, size: number): string => {
  let out = '';
  for (let i = 0; i < size; i++) {
    out = (ABC[n % 64] ?? 'A') + out;
    n = Math.floor(n / 64);
  }
  return out;
};
const text = (s: string): string => {
  const bytes = new TextEncoder().encode(s);
  let out = num(bytes.length, 1);
  for (let i = 0; i < bytes.length; i += 3)
    out += num((bytes[i] ?? 0) * 65536 + (bytes[i + 1] ?? 0) * 256 + (bytes[i + 2] ?? 0), 4);
  return out;
};
// always letters or numbers, as in puzzleCode.ts: a phone leaves a mark at the end out of the link it makes
const checkOf = (body: string): string => {
  const n = Array.from(body).reduce((sum, c) => (sum * 67 + ABC.indexOf(c) + 1) % 3721, 0);
  return (ABC[Math.floor(n / 61)] ?? '') + (ABC[n % 61] ?? '');
};
const DAY_MS = 86_400_000;
const DAY_ONE = Date.UTC(2024, 0, 1);
const dayNumber = (day: string): number => Math.round((Date.parse(day + 'T00:00:00Z') - DAY_ONE) / DAY_MS);

/** Whether a time can go in a link. */
export const canSend = (secs: number): boolean => Number.isInteger(secs) && secs >= 1 && secs <= SECS_MOST;
const solveText = (s: Solve): string =>
  num(s.id, 5) +
  num(s.secs, 4) +
  num(Math.min(s.hints, HINTS_MOST), 1) +
  text(cleanName(s.name)) +
  (s.at === null ? 'A' : 'B' + s.at);
/** `code`: the puzzle's, so this piece can't be moved to another one. '' when there's nothing to say. */
export function writeDare(code: string, { day, by, solves }: Dare): string {
  const name = solves.length ? '' : cleanName(by);
  if (!day && !name && !solves.length) return '';
  const body =
    FIRST +
    num(solves.length + (day ? 4 : 0), 1) +
    (day ? num(dayNumber(day), 3) : '') +
    (solves.length ? solves.map(solveText).join('') : text(name));
  return body + checkOf(code + body);
}

// ---------------------------------------------------------------- reading one

/** `empty`: how many squares the puzzle leaves to fill. Null for a piece that isn't whole, or isn't one. */
export function readDare(code: string, piece: string, empty: number): Dare | null {
  if (piece.length > DARE_LONGEST) return null;
  // the marks a message leaves after a link
  const all = piece.replace(/[^\w-]+$/, '');
  if (!/^d[\w-]{3,}$/.test(all)) return null;
  const body = all.slice(0, -2);
  if (checkOf(code + body) !== all.slice(-2)) return null;
  let i = 1,
    whole = true as boolean;
  const take = (size: number): string => {
    const part = body.slice(i, i + size);
    i += size;
    if (part.length < size) whole = false;
    return part;
  };
  const number = (size: number): number => Array.from(take(size)).reduce((n, c) => n * 64 + ABC.indexOf(c), 0);
  const words = (): string => {
    const size = number(1);
    if (size > NAME_BYTES) whole = false;
    const bytes: number[] = [];
    while (whole && bytes.length < size) {
      const n = number(4);
      bytes.push(Math.floor(n / 65536), Math.floor(n / 256) % 256, n % 256);
    }
    try {
      return cleanName(new TextDecoder('utf-8', { fatal: true }).decode(new Uint8Array(bytes.slice(0, size))));
    } catch {
      return '';
    }
  };
  const kind = number(1);
  const count = kind % 4;
  if (kind > 7 || count > 2) return null;
  let day: string | null = null;
  if (kind >= 4) day = new Date(DAY_ONE + number(3) * DAY_MS).toISOString().slice(0, 10);
  const solve = (): Solve => {
    const id = number(5),
      secs = number(4),
      hints = number(1),
      name = words(),
      has = number(1);
    if (!canSend(secs) || has > 1) whole = false;
    return { id, secs, hints, name, at: has ? take(empty) : null };
  };
  const by = count ? '' : words();
  const solves = Array.from({ length: count }, solve);
  if (!whole || i !== body.length) return null;
  const [a, b] = solves;
  return { day, by, solves: a && b ? [a, b] : a ? [a] : [] };
}

// ---------------------------------------------------------------- the squares, in the order they were filled

/** `fills`: the second each square was filled at, -1 for the puzzle's own (PlayGame.fills). */
export function fillText(given: readonly number[], fills: readonly number[] | undefined, secs: number): string | null {
  if (fills?.length !== 81 || fills.some((t, i) => t < 0 && !given[i])) return null;
  return given
    .flatMap((n, i) => (n ? [] : [num(Math.min(63, Math.round(((fills[i] ?? 0) / Math.max(1, secs)) * 63)), 1)]))
    .join('');
}
export const isFillText = (x: unknown): x is string => typeof x === 'string' && x.length <= 81 && /^[\w-]*$/.test(x);
/** 81 of them, -1 for the puzzle's own; null when they aren't this puzzle's. */
function fillsOf(given: readonly number[], at: string | null): number[] | null {
  if (at?.length !== given.filter((n) => !n).length) return null;
  let k = 0;
  return given.map((n) => (n ? -1 : ABC.indexOf(at[k++] ?? 'A')));
}
/** How late each square was filled, 0 for the first to 1 for the last, in even steps; -1 for the puzzle's own. */
export function fillOrder(given: readonly number[], at: string | null): number[] | null {
  const fills = fillsOf(given, at);
  if (!fills) return null;
  const steps = [...new Set(fills.filter((t) => t >= 0))].sort((a, b) => a - b);
  return fills.map((t) => (t < 0 ? -1 : steps.length < 2 ? 1 : steps.indexOf(t) / (steps.length - 1)));
}
/** Who had been going for less time when they filled each square: 0 or 1, -1 for the puzzle's own. */
export function firstThere(given: readonly number[], a: Solve, b: Solve): number[] | null {
  const x = fillsOf(given, a.at),
    y = fillsOf(given, b.at);
  if (!x || !y) return null;
  return x.map((t, i) => {
    if (t < 0) return -1;
    const mine = t * a.secs,
      theirs = (y[i] ?? 0) * b.secs;
    // the same moment: the quicker of the two, so it's the same on every phone
    return mine < theirs || (mine === theirs && a.secs <= b.secs) ? 0 : 1;
  });
}

// ---------------------------------------------------------------- who won

/** win: the first of the two. A quicker time with a hint doesn't beat one without: then nobody wins. */
export type Outcome = 'win' | 'lose' | 'tie' | 'none';
type Timed = Pick<Solve, 'secs' | 'hints'>;
export function outcome(a: Timed, b: Timed): Outcome {
  if (a.secs === b.secs) return !a.hints === !b.hints ? 'tie' : a.hints ? 'lose' : 'win';
  const [quick, slow, won] = a.secs < b.secs ? ([a, b, 'win'] as const) : ([b, a, 'lose'] as const);
  return quick.hints && !slow.hints ? 'none' : won;
}
/** The one to beat of several: the quickest without a hint, or with none of those, the quickest. */
export const bestOf = <T extends Timed>(all: readonly T[]): T | undefined =>
  [...all].sort((a, b) => Number(!!a.hints) - Number(!!b.hints) || a.secs - b.secs)[0];
