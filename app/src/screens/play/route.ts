// One good route through a puzzle, worked out by the solver exactly as the coach would give it, and what each step on it
// looks like when Solved plays it again. It's a way the puzzle can go, not the way you went. No React here:
// route.test.ts proves every step of every puzzle in the app.
/* eslint-disable @typescript-eslint/no-non-null-assertion -- Steps come from the solver on a checked puzzle; the words join numbers. */
import {
  S,
  apply,
  bit,
  candidates,
  facts,
  lineList,
  lineName,
  logicOrder,
  movesFor,
  peers,
  skillName,
  solutions,
  techRank,
  units,
  values,
  type Facts,
  type Move,
  type Technique,
} from '../../engine';
import { aN, cap, list, numWord, unitName } from '../../engine/words';
import { apart, beamTo, lineOf, sees, unitOf, type Beam, type Seer } from '../../ui/board/boardLogic';
import { proofOf } from './hintView';

/** One step: the move, and the board and its notes just before it. */
export interface Step {
  k: number;
  mv: Move;
  b: number[];
  m: number[];
  f: Facts;
}
/** A skill the puzzle can use, by the name on its tile, and the steps that use it. */
export interface Use {
  name: string;
  t: Technique;
  at: number[];
}
export interface Route {
  given: number[];
  solution: number[];
  steps: Step[];
  /** the hardest first */
  uses: Use[];
}

export const isSingle = (t: Technique) => t === S.NAKED_SINGLE || t === S.HIDDEN_SINGLE;
/** The step puts a number in, instead of ruling notes out. */
export const places = (s: Step) => isSingle(s.mv.t);

/** Patterns about one number. */
const ONE = new Set<Technique>([S.POINTING, S.BOXLINE, S.XWING, S.SWORDFISH, S.SKYSCRAPER, S.KITE, S.ER, S.COLORING]);

/** The engine's short names, in full. */
const LONG: Partial<Record<string, string>> = {
  Coloring: 'Simple Coloring',
  Kite: 'Two-String Kite',
  'Box/line': 'Box/line reduction',
};
/** A step's skill, as its tile says it: "Naked pair", "Pointing triple", "Two-String Kite". */
function nameOf({ t, key }: Move): string {
  if (t === S.POINTING) return cap(skillName(t, 'move', key.length) ?? '');
  const name = skillName(t, 'play', key.length) ?? '';
  return LONG[name] ?? name;
}

/**
 * `order`: the skills to try, the easiest first (a skill's own puzzles try the ones Learn teaches before it first).
 * `solution`: its answer, where it's known: looking for it can take most of a second on a puzzle typed in or sent.
 */
export function routeOf(
  given: readonly number[],
  order: readonly Technique[] = logicOrder,
  solution: number[] = solutions([...given], 1)[0]!,
): Route {
  const b = [...given],
    m = candidates(b),
    steps: Step[] = [];
  while (b.includes(0)) {
    let mv: Move | undefined;
    for (const t of order) if ((mv = movesFor(b, m, t)[0])) break;
    // a puzzle typed in or sent can need more than the coach has: its replays go as far as the coach does
    if (!mv) break;
    // two numbers can point from the same squares, and the coach joins them into one hint: here each has its own replay
    if (ONE.has(mv.t)) {
      const n = mv.cut[0]![1];
      mv = { ...mv, cut: mv.cut.filter((c) => c[1] === n) };
    }
    steps.push({ k: steps.length, mv, b: [...b], m: [...m], f: facts(mv, [...b], [...m]) });
    apply(b, m, mv);
  }
  const by = new Map<string, Use>();
  for (const s of steps) {
    const name = nameOf(s.mv);
    const u = by.get(name) ?? { name, t: s.mv.t, at: [] };
    u.at.push(s.k);
    by.set(name, u);
  }
  return {
    given: [...given],
    solution,
    steps,
    uses: [...by.values()].sort((a, c) => techRank[c.t]! - techRank[a.t]! || a.at[0]! - c.at[0]!),
  };
}

/** "a naked pair", "an X-Wing", "pointing pairs". */
export function inWords(u: Use): string {
  const name = /-|^Simple|^Skys|^Sword|^Empty/.test(u.name) ? u.name : u.name.toLowerCase();
  if (u.t === S.COLORING || u.t === S.BOXLINE) return name;
  if (isSingle(u.t)) return name + 's';
  // "Swordfish" is its own plural
  return u.at.length > 1 ? name + (u.t === S.SWORDFISH ? '' : 's') : aN(name);
}

// ------------------------------------------------------------------ what a pattern proves, one way at a time

/** Numbers we pretend are in the pattern's squares: one of the ways it can go. */
export type Way = [cell: number, n: number][];
const seesAny = (w: Way, [c, d]: readonly [number, number]) =>
  w.some(([i, n]) => (n === d && sees(i, c)) || (i === c && n !== d));
const clash = (w: Way) => w.some(([i, n]) => w.some(([j, k]) => n === k && sees(i, j)));

/** Every way a one-number pattern can go: one square in each row, column or box that has no other place for it. */
function oneNumberWays({ mv, m, f }: Step): Way[] {
  const n = f.digit!;
  const stuck = units
    .map((u) => u.filter((i) => m[i]! & bit(n)))
    .filter((u) => u.length && u.every((i) => mv.key.includes(i)));
  let ways: Way[] = [[]];
  for (const u of stuck) {
    ways = ways.flatMap((w) => {
      if (w.some(([i]) => u.includes(i))) return [w];
      return u.map((i): Way => [...w, [i, n]]).filter((x) => !clash(x));
    });
  }
  // less the ones that turned out to fill a row, column or box twice, and copies
  const seen = new Set<string>();
  return ways.filter((w) => {
    const id = w
      .map((x) => x[0])
      .sort((a, c) => a - c)
      .join();
    if (seen.has(id) || stuck.some((u) => w.filter(([i]) => u.includes(i)).length !== 1)) return false;
    seen.add(id);
    return true;
  });
}

/** Every way the pattern can go. The proof is that each of them rules out the same notes. */
export function allWays(s: Step): Way[] {
  const { mv, m, f } = s;
  if (ONE.has(mv.t)) return oneNumberWays(s);
  if (mv.t === S.WWING) {
    const { wings, ends, x, y } = f.ww!;
    return [0, 1].map((k): Way => [
      [ends[k]!, y],
      [wings[k]!, x!],
    ]);
  }
  let ways: Way[] = [[]];
  if (mv.t === S.HIDDEN_SUBSET) {
    // each of the numbers takes one of the squares
    for (const n of new Set(f.group))
      ways = ways.flatMap((w) =>
        mv.key.filter((i) => m[i]! & bit(n) && !w.some(([j]) => j === i)).map((i): Way => [...w, [i, n]]),
      );
    return ways;
  }
  for (const i of mv.key)
    ways = ways.flatMap((w) =>
      values(m[i]!)
        .map((n): Way => [...w, [i, n]])
        .filter((x) => !clash(x)),
    );
  return ways;
}
export function proves(s: Step): boolean {
  const ways = allWays(s);
  return ways.length > 0 && s.mv.cut.every((c) => ways.every((w) => seesAny(w, c)));
}

/** The two or three ways worth showing: in each, different numbers look at the square that loses its note. */
export function waysToShow(s: Step): Way[] {
  const all = allWays(s),
    { mv, f } = s;
  if (mv.t === S.XYWING || mv.t === S.XYZWING) {
    // the end that has the number, and what the square in the middle is then
    const n = f.digit!,
      p = f.pivot!,
      count = (w: Way) => w.filter((x) => x[1] === n).length;
    const out = f.wings!.flatMap((wing): Way[] => {
      const way = all.filter((w) => w.some(([i, d]) => i === wing && d === n)).sort((a, c) => count(a) - count(c))[0];
      return way ? [way.filter(([i]) => i === wing || i === p)] : [];
    });
    return mv.t === S.XYZWING ? [...out, [[p, n]]] : out;
  }
  const who = (w: Way) =>
    w.filter(([i, n]) => mv.cut.some(([c, d]) => n === d && sees(i, c))).map(([i, n]) => `${i}.${n}`);
  const out: Way[] = [],
    used = new Set<string>(),
    most = f.group.length > 2 && !f.digit ? 3 : 2;
  for (const w of [...all].sort((a, c) => who(a).length - who(c).length)) {
    const l = who(w);
    if (out.length && mv.t !== S.HIDDEN_SUBSET && l.every((x) => used.has(x))) continue;
    out.push(w);
    l.forEach((x) => used.add(x));
    if (out.length === most) break;
  }
  return out;
}
/** In one way, the numbers that look at a square losing its note, each at the nearest one. */
export function lookers(s: Step, w: Way): Seer[] {
  return w.flatMap(([cell, n]) => {
    const at = s.mv.cut
      .filter(([c, d]) => d === n && sees(cell, c))
      .map((c) => c[0])
      .sort((a, c) => apart(a, cell) - apart(c, cell))[0];
    return at === undefined ? [] : [{ cell, at }];
  });
}

/** The shape the skill makes, as lines between squares: the same shape as its picture. */
export function shapeOf({ mv, f }: Step): [number, number][] {
  const line = (e: readonly number[]): [number, number] => [e[0]!, e[1]!];
  switch (mv.t) {
    case S.XWING: {
      const [a, b, c, d] = [...mv.key].sort((x, y) => x - y);
      return [
        [a!, d!],
        [b!, c!],
      ];
    }
    case S.SKYSCRAPER:
      return [...f.sky!.ends.map(line), line(f.sky!.floor)];
    case S.KITE:
      return f.kite!.strings.map(line);
    case S.XYWING:
    case S.XYZWING:
      return f.wings!.map((w) => [f.pivot!, w]);
    case S.WWING: {
      const { wings, ends } = f.ww!;
      return [
        [wings[0]!, ends[0]!],
        [ends[0]!, ends[1]!],
        [ends[1]!, wings[1]!],
      ];
    }
    case S.ER:
      return [line(f.er!.ends)];
    case S.COLORING:
      return f.colour!.links.map(line);
    default:
      return [];
  }
}
/** The number a one-number pattern is about: the only note on the board then, and large. 0 for the others. */
export const oneNumber = (s: Step) => (ONE.has(s.mv.t) ? s.f.digit! : 0);

/** The numbers that prove a number goes in, and what they look along. */
export function singleView(s: Step): { awake: Seer[]; beams: Beam[] } {
  const awake = proofOf(s.b, s.mv, s.f.focus[0]);
  const drawn = new Set<number>();
  const beams = awake.flatMap(({ cell, at }, k) => {
    const u = unitOf(cell, lineOf(cell, at));
    if (drawn.has(u)) return [];
    drawn.add(u);
    return [beamTo(cell, at, k * 0.12)];
  });
  return { awake, beams };
}

// ------------------------------------------------------------------ words

const pink = (s: Step) =>
  new Set(s.mv.cut.map((c) => c[0])).size > 1 ? ['the pink squares', 'see'] : ['the pink square', 'sees'];

/** Why it works. It stays put while the board plays it. */
export function why(s: Step): string {
  const { mv, f, m, b } = s,
    n = f.digit!,
    [sq, see] = pink(s),
    squares = numWord(mv.key.length);
  switch (mv.t) {
    case S.NAKED_SINGLE: {
      const [i, d] = mv.put!,
        seen = values(candidates(b)[i]!);
      if (seen.length === 1) return `This square sees every number but ${d}.`;
      return `This square sees every number but ${list(seen)}. An earlier step ruled out the ${list(seen.filter((x) => x !== d))}.`;
    }
    case S.HIDDEN_SINGLE: {
      const u = f.focus[0]!,
        [i, d] = mv.put!;
      const left = units[u]!.some((j) => !b[j] && j !== i && !peers[j]!.some((x) => b[x] === d));
      return `${d} has one square left in ${unitName(u)}.` + (left ? ' An earlier step ruled out another.' : '');
    }
    case S.POINTING:
      return `In ${unitName(f.box ?? f.focus[0]!)}, ${n} only fits in ${unitName(f.focus[1] ?? f.line!)}. Wherever it goes there, ${sq} ${see} it.`;
    case S.BOXLINE:
      return `${cap(unitName(f.line ?? f.focus[0]!))} needs its ${n} inside ${unitName(f.box ?? f.focus[1]!)}. Wherever it goes there, ${sq} ${see} it.`;
    case S.NAKED_SUBSET:
      return `These ${squares} squares hold only ${list(f.group)}. However they go, ${sq} ${see} ${['both', 'all three', 'all four'][f.group.length - 2]}.`;
    case S.HIDDEN_SUBSET:
      return `In ${unitName(f.unit ?? f.focus[0]!)}, ${list(f.group)} only fit in these ${squares} squares. However they go, nothing else fits there.`;
    case S.XWING:
      return `In ${lineList(f.shape!.baseKind, f.shape!.bases!)}, ${n} has two places each. Either way, ${sq} ${see} ${aN(n)}.`;
    case S.SWORDFISH:
      return `In ${lineList(f.shape!.baseKind, f.shape!.bases!)}, ${n} only fits in the same three ${f.shape!.crossKind}s. However they go, ${sq} ${see} ${aN(n)}.`;
    case S.SKYSCRAPER:
      return `The ${n}s in ${lineList(f.sky!.baseKind, f.sky!.bases)} can’t both go in ${lineName(f.sky!.floorU!)}. Either way, ${sq} ${see} ${aN(n)}.`;
    case S.KITE:
      return `The ${n}s in ${lineName(f.kite!.rowU!)} and ${lineName(f.kite!.colU)} can’t both go in ${unitName(f.kite!.knotBox)}. Either way, ${sq} ${see} ${aN(n)}.`;
    case S.ER:
      return `In ${unitName(f.er!.boxU)}, ${n} goes in ${lineName(f.er!.rowU)} or ${lineName(f.er!.colU)}. Either way, ${sq} ${see} ${aN(n)}.`;
    case S.COLORING: {
      const { rule, clash: two, outside } = f.colour!;
      if (rule !== 'wrap') return `The circles are all ${n}, or the diamonds are. Either way, ${sq} ${see} ${aN(n)}.`;
      const [out, left] = two!.side ? ['diamonds', 'circles'] : ['circles', 'diamonds'];
      return `The circles are all ${n}, or the diamonds are. Two ${out} share ${unitName(two!.u)}, so it’s the ${left}${
        !outside.length ? '' : `, and the pink ${outside.length > 1 ? 'squares see' : 'square sees'} one`
      }.`;
    }
    case S.XYWING:
      return `The lines meet in a square that’s ${values(m[f.pivot!]!).join(' or ')}. Either way, one end is ${n}, and ${sq} ${see} it.`;
    case S.XYZWING:
      return `The lines meet in a square that’s ${list(values(m[f.pivot!]!), 'or')}. Whichever it is, one of the three is ${n}, and ${sq} ${see} it.`;
    case S.WWING:
      return `One of the linked squares is ${f.ww!.y}, so one of the outer two is ${f.ww!.x}. Either way, ${sq} ${see} it.`;
    default:
      return f.why;
  }
}
/** What it leads to, once the notes are gone; '' when the next step is another pattern. */
export function opens(r: Route, s: Step): string {
  const next = r.steps[s.k + 1];
  if (!next?.mv.put) return '';
  const n = next.mv.put[1];
  return next.mv.t === S.NAKED_SINGLE
    ? `That leaves only ${n} in this square.`
    : `That leaves ${n} one square in ${unitName(next.f.focus[0]!)}.`;
}
