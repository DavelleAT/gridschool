// @vitest-environment node
import { describe, expect, it } from 'vitest';
import {
  bestOf,
  canSend,
  cleanName,
  fillOrder,
  fillText,
  firstThere,
  inOurFonts,
  outcome,
  readDare,
  typedName,
  writeDare,
  DARE_LONGEST,
  type Dare,
  type Solve,
} from './dare';
import { playEnter, playHint, playHistory, playPuzzle, savePlay, startExtraPlay, type PlayGame } from './play';
import { puzzleCode } from './puzzleCode';
import { solutions } from './solver';

const PREFS = { auto: false, marks: false };
const { given } = await playPuzzle(0, 23);
const code = puzzleCode(given.join(''));
const empty = given.filter((n) => !n).length;
const at = 'Az09-_'.repeat(20).slice(0, empty);
const mine: Solve = { id: 123_456_789, secs: 252, hints: 0, name: 'Davelle', at };
const theirs: Solve = { id: 1, secs: 238, hints: 2, name: 'José Ünal', at: null };
const DARES: Dare[] = [
  { day: null, by: '', solves: [mine] },
  { day: null, by: '', solves: [mine, theirs] },
  { day: '2026-12-25', by: '', solves: [{ ...theirs, name: '' }] },
  { day: '2026-12-25', by: '', solves: [] },
  { day: null, by: 'Зоя', solves: [] },
];

describe('the piece of a link', () => {
  it('comes back as it was, is safe in an address, and never ends in a mark', () => {
    for (const dare of DARES) {
      const piece = writeDare(code, dare);
      expect(piece).toMatch(/^d[\w-]+[A-Za-z0-9]{2}$/);
      expect(readDare(code, piece, empty)).toEqual(dare);
      expect(readDare(code, piece + ').', empty)).toEqual(dare);
    }
    expect(writeDare(code, { day: null, by: ' ', solves: [] })).toBe('');
  });
  it('never changes: links are out there', () => {
    expect(writeDare(code, DARES[1] as Dare)).toMatchInlineSnapshot(
      `"dCHW80VAAD8AHRGF2ZWxsZQAABAz09-_Az09-_Az09-_Az09-_Az09-_Az09-_Az09-_AzAAAABAADuCLSm9zw6kgw5xuYWwAAsG"`,
    );
    expect(writeDare(code, DARES[3] as Dare)).toMatchInlineSnapshot(`"dEARBAdz"`);
  });
  it('cut off, changed, moved to another puzzle or far too long, it is not there', () => {
    const piece = writeDare(code, DARES[1] as Dare);
    for (let i = 0; i < piece.length; i++) {
      expect(readDare(code, piece.slice(0, i), empty)).toBeNull();
      const c = piece[i] === 'A' ? 'B' : 'A';
      expect(readDare(code, piece.slice(0, i) + c + piece.slice(i + 1), empty)).toBeNull();
    }
    expect(readDare(puzzleCode('0'.repeat(81)), piece, empty)).toBeNull();
    expect(readDare(code, piece, empty - 1)).toBeNull();
    expect(readDare(code, piece + 'A'.repeat(DARE_LONGEST), empty)).toBeNull();
    for (const bad of ['', 'd', '%', 'by.Davelle', 'dAAA', '../..', '<b>'])
      expect(readDare(code, bad, empty)).toBeNull();
  });
  it('the longest there can be is still read', () => {
    const long: Solve = { id: 2 ** 30 - 1, secs: 359_999, hints: 63, name: '數'.repeat(12), at: 'A'.repeat(64) };
    const piece = writeDare(code, { day: '2099-12-31', by: '', solves: [long, long] });
    expect(piece.length).toBeLessThan(DARE_LONGEST);
    expect(readDare(code, piece, 64)?.solves).toEqual([long, long]);
  });
  it('a time of none, or of days, is not one', () => {
    for (const secs of [0, 360_000, 5_000_000])
      expect(readDare(code, writeDare(code, { day: null, by: '', solves: [{ ...mine, secs }] }), empty)).toBeNull();
    expect([0, 1, 1.5, 359_999, 360_000, NaN].map(canSend)).toEqual([false, true, false, true, false, false]);
  });
});

describe('names', () => {
  it('12 letters, no symbols, and nothing but a name', () => {
    expect(cleanName('  Davelle  ')).toBe('Davelle');
    expect(cleanName('Bartholomew the Third')).toBe('Bartholomew');
    expect(cleanName('<b>Zed</b> http://x.y')).toBe('bZedb httpxy');
    expect(cleanName('Mary-Jo O’Neil')).toBe('Mary-Jo O’Ne');
    expect(cleanName('🙂')).toBe('');
    expect(cleanName(" -' ")).toBe('');
    expect(cleanName('\u202Eevil\u200B')).toBe('evil');
  });
  it('accents stay, written either way, and can’t be piled up', () => {
    expect(cleanName('Jose\u0301')).toBe('José');
    expect(cleanName('Zoë Ångström')).toBe('Zoë Ångström');
    expect(cleanName('z' + '\u0310'.repeat(50)).length).toBe(3);
  });
  it('a space can be typed in the middle of one', () => {
    expect(typedName('Mary ')).toBe('Mary ');
    expect(typedName('   ')).toBe('');
  });
  it('one letter the fonts lack, and the whole name is in the other font', () => {
    expect(['Davelle', 'O’Neil', "D'Arcy 2"].map(inOurFonts)).toEqual([true, true, true]);
    expect(['José', 'Зоя', '數'].map(inOurFonts)).toEqual([false, false, false]);
  });
});

describe('who won', () => {
  const t = (secs: number, hints = 0) => ({ secs, hints });
  it('the quicker one; no one when that took a hint and the other didn’t', () => {
    expect(outcome(t(238), t(252))).toBe('win');
    expect(outcome(t(299), t(252))).toBe('lose');
    expect(outcome(t(252), t(252))).toBe('tie');
    expect(outcome(t(238, 1), t(252))).toBe('none');
    expect(outcome(t(252), t(238, 1))).toBe('none');
    expect(outcome(t(252, 1), t(238))).toBe('lose');
    expect(outcome(t(238, 1), t(252, 3))).toBe('win');
    expect(outcome(t(252, 1), t(252))).toBe('lose');
  });
  it('both phones say the same', () => {
    const other = { win: 'lose', lose: 'win', tie: 'tie', none: 'none' };
    for (const a of [t(1), t(2), t(1, 1), t(2, 1)])
      for (const b of [t(1), t(2), t(1, 1), t(2, 1)]) expect(outcome(b, a)).toBe(other[outcome(a, b)]);
  });
  it('the best of several is one without a hint', () => {
    expect(bestOf([t(300), t(200, 1), t(250)])).toEqual(t(250));
    expect(bestOf([t(300, 2), t(200, 1)])).toEqual(t(200, 1));
    expect(bestOf<Solve>([])).toBeUndefined();
  });
});

describe('the order a puzzle was solved in', () => {
  const solution = solutions(given, 1)[0] ?? [];
  const start = () => startExtraPlay('x', { given: [...given], solution: [...solution] });
  const cells = given.flatMap((n, i) => (n ? [] : [i]));
  const enter = (g: PlayGame, cell: number, n: number, sec: number) =>
    playEnter({ ...g, elapsed: sec * 1000, selected: cell }, n, PREFS, 1);
  const right = (cell: number) => solution[cell] ?? 0;

  it('a right number keeps its second; a wrong one, an erased one and an undone one have none', () => {
    const [a = 0, b = 0] = cells;
    let g = enter(start(), a, right(a), 5);
    expect(g.fills?.[a]).toBe(5);
    g = enter(g, b, (right(b) % 9) + 1, 7);
    expect(g.fills?.[b]).toBe(-1);
    g = enter(g, b, right(b), 9);
    expect([g.fills?.[a], g.fills?.[b]]).toEqual([5, 9]);
    g = playHistory({ ...g, elapsed: 11_000 }, 'undo');
    expect([g.fills?.[a], g.fills?.[b]]).toEqual([5, -1]);
    g = playHistory({ ...g, elapsed: 12_000 }, 'redo');
    expect(g.fills?.[b]).toBe(12);
    g = enter(g, a, 0, 13);
    expect(g.fills?.[a]).toBe(-1);
  });
  it('the coach’s number has its second too', () => {
    let g = { ...start(), elapsed: 4000 };
    for (let k = 0; k < 400 && g.data.b.filter(Boolean).length === given.filter(Boolean).length; k++)
      g = playHint(g, PREFS, 1);
    expect(g.fills?.filter((t) => t === 4)).toHaveLength(1);
  });
  it('it goes with the saved game, and a solve writes it for the link', () => {
    let g = start();
    for (const [k, c] of cells.entries()) g = enter(g, c, right(c), k * 2);
    expect(g.data.finished).toBe(1);
    const back = startExtraPlay('x', { given: [...given], solution: [...solution] }, 'coach', PREFS, savePlay(g));
    expect(back.fills).toEqual(g.fills);
    const text = fillText(given, back.fills, cells.length * 2 - 2);
    expect(text).toHaveLength(cells.length);
    const order = fillOrder(given, text) ?? [];
    expect(order[cells[0] ?? 0]).toBe(0);
    expect(order[cells.at(-1) ?? 0]).toBe(1);
    expect(given.every((n, i) => (n ? order[i] === -1 : (order[i] ?? -1) >= 0))).toBe(true);
  });
  it('a game from before this was kept has none, even after more numbers', () => {
    const [a = 0, b = 0] = cells;
    const { fills, ...older } = savePlay(enter(start(), a, right(a), 5));
    expect(fills).toHaveLength(81);
    let g = startExtraPlay('x', { given: [...given], solution: [...solution] }, 'coach', PREFS, older);
    g = enter(g, b, right(b), 9);
    expect(g.fills).toBeUndefined();
    expect(fillText(given, g.fills, 9)).toBeNull();
    expect(fillOrder(given, null)).toBeNull();
  });
  it('whose each square was, the same on both phones', () => {
    const fast: Solve = { ...mine, secs: 100, at: 'f'.repeat(empty) },
      slow: Solve = { ...mine, secs: 200, at: 'A' + 'f'.repeat(empty - 1) };
    const a = firstThere(given, fast, slow) ?? [],
      b = firstThere(given, slow, fast) ?? [];
    expect(cells.map((c) => a[c])).toEqual([1, ...Array<number>(empty - 1).fill(0)]);
    expect(cells.map((c) => b[c])).toEqual(cells.map((c) => 1 - (a[c] ?? 0)));
    expect(firstThere(given, fast, { ...slow, at: null })).toBeNull();
  });
});
