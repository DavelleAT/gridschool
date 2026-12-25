// @vitest-environment node
// The puzzle of the day is the same for everyone on a date, today and in every later version.
import { createHash } from 'node:crypto';
import { expect, it } from 'vitest';
import { levelOfPuzzle, puzzleCode, readExtraGiven } from '.';
import { dayPlace, dayPuzzle } from './day-puzzle';
import { EASY_DAYS, MEDIUM_DAYS } from './day-puzzles';

const days = (from: string, count: number) =>
  Array.from({ length: count }, (_, k) => new Date(Date.parse(from) + k * 86_400_000).toISOString().slice(0, 10));
const year = days('2027-01-01', 365);

it('a year of dates never changes', async () => {
  const codes = await Promise.all(year.map(async (d) => `${d} ${puzzleCode((await dayPuzzle(d)).join(''))}`));
  // if this fails, people on different versions get different puzzles on the same day: put the old puzzles back
  expect(codes.slice(0, 4)).toMatchInlineSnapshot(`
    [
      "2027-01-01 KJolqc0BtpzDUCC0BTLwtky-T5nnP2uBW8-er20gLoodbaS",
      "2027-01-02 AABKT7ywhz8R68V42SnQR0ggtIYgPhjW3mOb_UpwxWc3QPU",
      "2027-01-03 AAAA74nfc9pgyEV64A50TZJSNM3Tbwsx6i1pq_az8f1vxg8",
      "2027-01-04 R6dxniFc-EIaTfOrNwYkPxWUw8Y5ikRKyC7852c8xZW3oDV",
    ]
  `);
  expect(createHash('sha256').update(codes.join('\n')).digest('hex')).toMatchInlineSnapshot(
    `"b6e5511b65ab5d4f8b0cf0ea9e2ef12e16d518ca6c8bdc2fb89c153751ddca5f"`,
  );
});

it('Easy from Monday to Friday, Medium on Saturday and Sunday, each with one answer', async () => {
  for (const d of year) {
    const given = await dayPuzzle(d);
    expect(readExtraGiven(given.join('')), d).not.toBeNull();
    const weekday = new Date(d + 'T12:00:00Z').getUTCDay();
    expect(levelOfPuzzle(given), d).toBe(weekday === 0 || weekday === 6 ? 1 : 0);
  }
});

it('no puzzle comes back until all of its kind have been, and then it looks new', async () => {
  for (const weekend of [false, true]) {
    const places = days('2026-12-25', 800)
      .map(dayPlace)
      .filter((p) => p.weekend === weekend)
      .map((p) => p.n);
    expect(places).toEqual(places.map((_, k) => (places[0] ?? 0) + k));
  }
  expect([new Set(EASY_DAYS).size, new Set(MEDIUM_DAYS).size]).toEqual([40, 40]);
  const all = await Promise.all(days('2026-12-25', 1500).map(async (d) => (await dayPuzzle(d)).join('')));
  expect(new Set(all).size).toBe(all.length);
});

it('a phone with a wrong date still gets a puzzle', async () => {
  for (const d of ['1970-01-01', '2023-12-31', '2099-02-28']) expect((await dayPuzzle(d)).length).toBe(81);
});
