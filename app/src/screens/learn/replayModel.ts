// Mastered's board replay: each skill plays its own pattern on the real puzzle from its Watch lesson, then stamps
// the answer. Built here as a flat list of steps (pure and testable); MasteredReplay.tsx plays them.
//   outline the units involved > light the deciding numbers > draw the links > cross out or fly off what goes >
//   stamp the answer (the real solution's digit), then a mint wave from the stamp.
// Today's "Next up" picture is built from the same Watch frames (miniModel.ts), and `pattern` below is its own
// pattern-cell set, so the two always show the same squares.
import {
  IDS,
  solutions,
  units,
  values,
  type Technique,
  type WalkthroughFrame,
  type WalkthroughView,
} from '../../engine';
import { patternCells, pickFrame } from '../today/miniModel';

export type Tone = 'key' | 'a' | 'b';
export type ReplayStep =
  /** outline unit u (0-8 rows, 9-17 columns, 18-26 boxes) */
  | { k: 'outline'; u: number }
  /** light squares (a digit or its note), one after the other */
  | { k: 'light'; cells: number[]; tone: Tone }
  /** squares ruled out for the digit: hatched */
  | { k: 'hatch'; cells: number[] }
  /** a line between two squares: a strong link, or a "look" line from a number to what it rules out */
  | { k: 'line'; a: number; b: number; look: boolean }
  /** a note of the target square is crossed out by a digit in its units (naked singles, full notes) */
  | { k: 'strike'; cell: number; digit: number }
  /** notes that go: crossed, then flown off */
  | { k: 'cut'; ids: string[] };

export interface ReplayStamp {
  cell: number;
  /** one digit, or (Full notes) every note that is left */
  digits: number[];
}
export interface ReplayPlan {
  t: Technique;
  /** the board as the replay starts: the stamp's square is empty */
  values: number[];
  /** notes shown, by square */
  notes: Record<number, number[]>;
  /** every square, by `id`, the real solution */
  solution: number[];
  steps: ReplayStep[];
  stamp: ReplayStamp;
  /** the squares the mint wave settles */
  wave: number[];
  /** the squares the pattern touches, the same set Today's mini board marks */
  pattern: number[];
}

const noteId = (id: string): [number, number] => {
  const [i, d] = id.split(':').map(Number);
  return [i ?? 0, d ?? 0];
};
const SWEEP = new Set(['nakedsingle', 'notes']);
const rowOf = (i: number) => Math.floor(i / 9);
const colOf = (i: number) => i % 9;
const boxOf = (i: number) => 18 + Math.floor(rowOf(i) / 3) * 3 + Math.floor(colOf(i) / 3);

function uniq<T>(xs: Iterable<T>): T[] {
  return [...new Set(xs)];
}

export function replayOf(t: Technique, frames: readonly WalkthroughFrame[]): ReplayPlan {
  const id = IDS[t] ?? '';
  const base: WalkthroughView | null = pickFrame(frames);
  const fin = (frames.find((f) => f.short) ?? frames.at(-1))?.view;
  if (!fin) throw new Error(`no frames for ${id}`);
  const views = base ? [base, fin] : [fin];
  const given = [...fin.given];
  const solution = solutions(given, 1)[0] ?? [...fin.b];
  const m = fin.m;

  // the notes that go: every frame's, the last word is the final frame's (it holds all of them)
  const cutIds = uniq(frames.flatMap((f) => [...f.view.red, ...f.view.gone]));
  const hiIds = uniq(views.flatMap((v) => v.hiNotes ?? []));
  const chainFrame = frames.reduce<WalkthroughView>(
    (best, f) => ((f.view.chains?.length ?? 0) > (best.chains?.length ?? 0) ? f.view : best),
    fin,
  );
  const chains = (chainFrame.chains ?? []).map(([a, b]) => [a, b] as const);
  const roles = new Map<number, string>(views.flatMap((v) => v.roles ?? []));
  const outline = uniq(views.flatMap((v) => v.outline));
  const key = uniq(views.flatMap((v) => v.key));

  const pattern = base ? patternCells(base) : [];
  const lit = uniq([...key, ...roles.keys(), ...hiIds.map((x) => noteId(x)[0]), ...chains.flat()]);

  // the digits the pattern is about, so only their notes show
  const D = new Set<number>([
    ...cutIds.map((x) => noteId(x)[1]),
    ...hiIds.map((x) => noteId(x)[1]),
    ...chains.map(([a, b]) => chainDigit(chainFrame, a, b)).filter((d) => d > 0),
    ...(fin.only ? [fin.only] : []),
    ...(base?.only ? [base.only] : []),
  ]);

  // ---- the stamp: the ghost digit when the lesson places one, else a pattern square whose real digit is one
  // the pattern is about (a corner of the X-Wing, a wing, a roof)
  let stampCell: number;
  if (fin.ghost) stampCell = fin.ghost[0];
  else if (SWEEP.has(id)) stampCell = fin.key[0] ?? key[0] ?? 0;
  else {
    const cutDigits = new Set(cutIds.map((x) => noteId(x)[1]));
    const hit = (pool: number[]) => pool.find((i) => cutDigits.has(solution[i] ?? 0));
    stampCell = hit(lit) ?? lit.find((i) => D.has(solution[i] ?? 0)) ?? lit[0] ?? fin.answer[0] ?? 0;
  }
  const stampDigits =
    SWEEP.has(id) && id === 'notes' ? values(candidatesOf(fin.b, stampCell)) : [solution[stampCell] ?? 0];

  // ---- the board as shown: the stamp's square empty; notes for the digits it is about
  const shown = [...fin.b];
  shown[stampCell] = 0;
  const notes: Record<number, number[]> = {};
  if (SWEEP.has(id)) notes[stampCell] = [1, 2, 3, 4, 5, 6, 7, 8, 9];
  else {
    for (let i = 0; i < 81; i++) {
      if (shown[i]) continue;
      const ds = values(m[i] ?? 0).filter((d) => D.has(d));
      if (ds.length) notes[i] = ds;
    }
    const mine = (notes[stampCell] ??= []);
    const d = solution[stampCell] ?? 0;
    if (D.has(d) || !fin.ghost) {
      if (d && !mine.includes(d)) mine.push(d);
      mine.sort((x, y) => x - y);
    } else notes[stampCell] = [];
    for (const x of cutIds) {
      const [i, d2] = noteId(x);
      if (!shown[i] && !(notes[i] ?? []).includes(d2)) (notes[i] ??= []).push(d2);
    }
    for (const k of Object.keys(notes)) notes[Number(k)]?.sort((x, y) => x - y);
  }

  // ---- the steps
  const steps: ReplayStep[] = [];
  if (SWEEP.has(id)) {
    const target = stampCell;
    const left = new Set([1, 2, 3, 4, 5, 6, 7, 8, 9]);
    for (const u of [rowOf(target), 9 + colOf(target), boxOf(target)]) {
      steps.push({ k: 'outline', u });
      const hits = (units[u] ?? []).filter((i) => i !== target && (fin.b[i] ?? 0) > 0 && left.has(fin.b[i] ?? 0));
      steps.push({ k: 'light', cells: hits, tone: 'key' });
      for (const i of hits) {
        const d = fin.b[i] ?? 0;
        left.delete(d);
        steps.push({ k: 'strike', cell: target, digit: d });
      }
    }
  } else {
    for (const u of outline) steps.push({ k: 'outline', u });
    if (lit.length) steps.push({ k: 'light', cells: lit.filter((i) => !roles.has(i)), tone: 'key' });
    const a = [...roles].filter(([, r]) => ROLE_A.has(r)).map(([i]) => i);
    const b = [...roles].filter(([, r]) => ROLE_B.has(r)).map(([i]) => i);
    for (const [x, y] of chains) {
      steps.push({ k: 'line', a: x, b: y, look: false });
      const c = [x, y].filter((i) => roles.has(i));
      const ca = c.filter((i) => a.includes(i));
      const cb = c.filter((i) => b.includes(i));
      if (ca.length) steps.push({ k: 'light', cells: ca, tone: 'a' });
      if (cb.length) steps.push({ k: 'light', cells: cb, tone: 'b' });
    }
    if (!chains.length) {
      if (a.length) steps.push({ k: 'light', cells: a, tone: 'a' });
      if (b.length) steps.push({ k: 'light', cells: b, tone: 'b' });
    }
    const ruled = uniq(views.flatMap((v) => v.ruled));
    if (ruled.length) steps.push({ k: 'hatch', cells: ruled });
    for (const [from, to] of uniq(views.flatMap((v) => v.links.map(([x, y]) => `${String(x)},${String(y)}`))).map(
      (s) => s.split(',').map(Number) as [number, number],
    ))
      steps.push({ k: 'line', a: from, b: to, look: true });
    const marks = uniq(frames.flatMap((f) => f.view.markCut ?? []));
    if (cutIds.length || marks.length) steps.push({ k: 'cut', ids: uniq([...cutIds, ...marks]) });
  }

  // ---- the mint wave: what the stamp settles
  const wave = uniq([...outline.flatMap((u) => units[u] ?? []), ...lit, stampCell]);
  return {
    t,
    values: shown,
    notes,
    solution,
    steps,
    stamp: { cell: stampCell, digits: stampDigits },
    wave: wave.length > 1 ? wave : (units[boxOf(stampCell)] ?? []),
    pattern,
  };
}

const ROLE_A = new Set(['cblue', 'bwing', 'floor']);
const ROLE_B = new Set(['corange', 'roof', 'end']);

function chainDigit(v: WalkthroughView, a: number, b: number): number {
  const c = (v.chains ?? []).find((x) => x[0] === a && x[1] === b);
  return c?.[2] ?? 0;
}

/** The notes a square has with no notes shown: the digits no peer holds. */
function candidatesOf(b: readonly number[], i: number): number {
  let mask = 511;
  const r = rowOf(i);
  const c = colOf(i);
  for (let j = 0; j < 81; j++) {
    const same = rowOf(j) === r || colOf(j) === c || boxOf(j) === boxOf(i);
    if (j !== i && same && (b[j] ?? 0) > 0) mask &= ~(1 << ((b[j] ?? 1) - 1));
  }
  return mask;
}

/** How many steps and how long each takes, in ms, before scaling. */
export const STEP_MS: Record<ReplayStep['k'], number> = {
  outline: 380,
  light: 320,
  hatch: 260,
  line: 300,
  strike: 140,
  cut: 800,
};
