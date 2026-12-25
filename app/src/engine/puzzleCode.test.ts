// @vitest-environment node
import { expect, it } from 'vitest';
import { playPuzzle } from './play';
import { puzzleCode, readPuzzleCode } from './puzzleCode';

const texts = async () =>
  (await Promise.all([0, 1, 2, 3].flatMap((L) => Array.from({ length: 40 }, (_, n) => playPuzzle(L, n))))).map((p) =>
    p.given.join(''),
  );

it('every puzzle comes back from its code, also one that starts with empty squares or 9s', async () => {
  for (const t of [...(await texts()), '0'.repeat(81), '9'.repeat(81), '0'.repeat(80) + '1']) {
    const code = puzzleCode(t);
    expect(code).toMatch(/^[\w-]{45}[A-Za-z0-9]{2}$/);
    expect(readPuzzleCode(code)).toBe(t);
  }
});
it('the code of a puzzle never changes: links are out there', () => {
  expect(
    puzzleCode('007300450905028713010000092190806040000410079720000006630700004570030800400169500'),
  ).toMatchInlineSnapshot(`"APwxEyG09lDoEBXHnpOQyYV8dSNunJ-obspJkKSEp8jocEs"`);
});
it('anything else is not a code', async () => {
  const code = puzzleCode((await texts())[0] ?? '');
  const changed = Array.from(code).map((c, i) => code.slice(0, i) + (c === 'A' ? 'B' : 'A') + code.slice(i + 1));
  for (const bad of ['', code.slice(0, -1), code + 'A', code.slice(1), `${code} `, '_'.repeat(47), '%', ...changed])
    expect(readPuzzleCode(bad), bad).toBeNull();
});
it('81 numbers and nothing else make one', () => {
  for (const bad of ['', '1'.repeat(80), 'x'.repeat(81)]) expect(() => puzzleCode(bad)).toThrow();
});
