// Play's Why, when a pattern goes first: "First, a hidden pair in the 7th row rules out 6 from …". The place it names is
// one where the pattern holds and rules those notes out. Read from the words alone, and held to the notes on the board.
import { describe, expect, it } from 'vitest';
import { S, logicOrder, playWhy, startPlay, techLabel, units, values, type PlayGame } from '.';
import { apply, candidates, movesFor } from './solver';
import { unitName } from './words';

const P = { auto: false, marks: false };
const NAMES = units.map((_, u) => unitName(u));
/** The game at a board and its notes, asked why its number is in square i. */
const whyAt = (g: PlayGame, b: readonly number[], m: readonly number[], i: number) => {
  const at = b.map((d, j) => (j === i ? (g.solution[i] ?? 0) : d));
  const removed = candidates(b).map((x, j) => x & ~(m[j] ?? 0));
  return playWhy({ ...g, selected: i, data: { ...g.data, b: at, removed, reasons: {} } }, P)?.text ?? '';
};

/** What's wrong with the place a reason names; '' for nothing. */
function placeFault(text: string, b: readonly number[], m: readonly number[], i: number, n: number): string {
  if (!text.startsWith('First, ')) return '';
  const said =
    /^First, an? (.+?)(?: in (the .+?))? rules out (.+?) (?:in this square|from other squares in (the .+?))\. That leaves/.exec(
      text,
    );
  if (!said) return 'not a reason this test can read';
  const [, name, place, numbers = '', area] = said;
  const from = area ? NAMES.indexOf(area) : -1;
  const at = place ? NAMES.indexOf(place) : from;
  if ((area && from < 0) || (place && at < 0)) return 'no such place';
  const ns = (numbers.match(/\d/g) ?? []).map(Number);
  const inside = (u: number, j: number) => !!units[u]?.includes(j);
  const has = (j: number, d: number) => !b[j] && values(m[j] ?? 0).includes(d);
  const faults = logicOrder.slice(2).flatMap((t) =>
    movesFor(b, m, t).flatMap((mv) => {
      if (techLabel(mv) !== name) return [];
      const lost = mv.cut.filter(([j, d]) => (area ? d === n && inside(from, j) : j === i && ns.includes(d)));
      if (area ? !lost.length : lost.length !== ns.length) return [];
      const shares = units.flatMap((_, u) => (mv.key.every((j) => inside(u, j)) ? [u] : []));
      if (!shares.length) return [place ? 'its squares share no place' : ''];
      if (t !== S.HIDDEN_SUBSET && t !== S.NAKED_SUBSET) return [at < 0 || shares.includes(at) ? '' : 'not there'];
      // no place named, and what it rules out isn't in one place either
      if (at < 0 || (!place && !shares.includes(at)))
        return [shares.some((u) => lost.every(([j]) => inside(u, j))) ? 'its place isn’t named' : ''];
      if (!shares.includes(at)) return ['not there'];
      if (t === S.NAKED_SUBSET) return [lost.every(([j]) => inside(at, j)) ? '' : 'what it rules out is elsewhere'];
      const cut = new Set(mv.cut.map(String));
      const own = [...new Set(mv.key.flatMap((j) => values(m[j] ?? 0).filter((d) => !cut.has(String([j, d])))))];
      const only = own.every((d) => units[at]?.every((j) => !has(j, d) || mv.key.includes(j)));
      return [only ? '' : 'its numbers have other places there'];
    }),
  );
  // two alike on one board: it's about the one it's true of
  return faults.includes('') ? '' : (faults[0] ?? 'no such pattern');
}

describe('the place a reason names', () => {
  it.each([
    // the pair is in the bottom-right box and the 7th row, and only the box has no other place for its numbers
    ['hidden pair', 0, '700000000384120605206000310400870509090060008827090100030010804970004203640532000', 5],
    // the pair is in the top-left box and the top row, and it's the box this square shares with it
    ['naked pair', 0, '002001495010908000936000800000009182200410056109206074000060000320090608568104700', 9],
  ] as const)('%s', async (name, L, text, i) => {
    const b = Array.from(text, Number);
    let g: PlayGame | undefined;
    for (let k = 0; k < 200 && !g; k++) {
      const x = await startPlay(L, k, 'coach', P);
      if (b.every((d, j) => !d || d === x.solution[j])) g = x;
    }
    if (!g) throw new Error('no such puzzle');
    const why = whyAt(g, b, candidates(b), i);
    expect(why).toContain(`First, a ${name}`);
    expect(placeFault(why, b, candidates(b), i, g.solution[i] ?? 0), why).toBe('');
  });

  it.each(['Easy', 'Medium', 'Hard', 'Expert'].map((name, L) => [name, L] as const))(
    'is right in every reason on the way through %s puzzles',
    { timeout: 120_000 },
    async (_, L) => {
      const wrong: string[] = [];
      let first = 0;
      for (const k of [0, 60, 120]) {
        const g = await startPlay(L, k, 'coach', P);
        const b = [...g.given];
        const m = candidates(b);
        for (let step = 0; b.includes(0); step++) {
          if (step % 20 === 0)
            for (let i = 0; i < 81; i++) {
              if (b[i]) continue;
              const why = whyAt(g, b, m, i);
              if (why.startsWith('First, ')) first++;
              const fault = placeFault(why, b, m, i, g.solution[i] ?? 0);
              if (fault) wrong.push(`${b.join('')} square ${String(i)}, ${fault}: ${why}`);
            }
          const mv = logicOrder.map((t) => movesFor(b, m, t)[0]).find(Boolean);
          if (!mv) break;
          apply(b, m, mv);
        }
      }
      expect(first).toBeGreaterThan(10);
      expect(wrong).toEqual([]);
    },
  );
});
