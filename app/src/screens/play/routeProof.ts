// The proof behind Solved's replays (tests only): it goes through every step of a puzzle's route and says what's wrong.
import { S, solutions } from '../../engine';
import { sees } from '../../ui/board/boardLogic';
import { allWays, lookers, opens, places, proves, waysToShow, why, type Route } from './route';

/** Everything wrong with a puzzle's replays; nothing when each one holds. */
export function faults(id: string, r: Route): string[] {
  const out: string[] = [];
  if (solutions([...r.given], 2).length !== 1) out.push(`${id}: not one solution`);
  for (const s of r.steps) {
    const { mv, m, f } = s;
    const bad = (what: string) => out.push(`${id} step ${String(s.k)} (skill ${String(mv.t)}): ${what}`);
    if (mv.put && r.solution[mv.put[0]] !== mv.put[1]) bad('puts in a wrong number');
    if (mv.cut.some(([i, n]) => r.solution[i] === n)) bad('strikes a right answer');
    if (!mv.put && !mv.cut.length) bad('does nothing');
    const words = `${why(s)} ${opens(r, s)}`;
    if (/undefined|NaN|null|\[object/.test(words) || !why(s)) bad(`words: ${words}`);
    if (places(s)) continue;
    // Coloring that also strikes squares outside the chain says so, and each of them sees the color that's right
    if (f.colour?.clash) {
      const { side, clash, outside } = f.colour;
      const right = mv.key.filter((i) => side.get(i) !== clash.side);
      if (outside.some((c) => !right.some((i) => sees(i, c)))) bad('a square outside sees no right one');
      if (!!outside.length !== /, and the pink squares? sees? one\.$/.test(why(s))) bad(`words: ${why(s)}`);
    }
    if (!proves(s)) bad(`a way it can go doesn’t rule the notes out: ${JSON.stringify(allWays(s).slice(0, 3))}`);
    const shown = waysToShow(s);
    if (!shown.length) bad('no way to show');
    // no way pretends a number that isn't one of its square's notes
    if (shown.some((w) => w.some(([i, n]) => !((m[i] ?? 0) & (1 << (n - 1)))))) bad('pretends a number with no note');
    // a hidden pair fills its squares, and Coloring's clash is between its own: nobody looks at a struck note there
    if (mv.t === S.HIDDEN_SUBSET || (mv.t === S.COLORING && f.colour?.rule === 'wrap')) continue;
    if (shown.some((w) => !lookers(s, w).length)) bad('nobody looks at the note that goes');
    // about one number: in every way shown, every struck note is seen (a naked triple's may take turns)
    if (f.digit && mv.cut.some(([c, d]) => shown.some((w) => !w.some(([i, n]) => n === d && sees(i, c)))))
      bad('a way shown misses a struck note');
  }
  return out;
}
