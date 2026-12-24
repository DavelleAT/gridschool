// Mastered's board replay: each skill plays its own pattern on the real puzzle from its Watch lesson, then stamps
// the answer. Built here as a flat list of steps (pure and testable); MasteredReplay.tsx plays them.
//   outline the units involved > light the deciding numbers > draw the links > cross out or fly off what goes >
//   stamp the answer only when the pattern proves one, then a green wave.
// A pattern that only erases notes stops there: the cuts are exactly the lesson's "erase" step (never a note from a
// what-if step), and the squares it changed keep a ring. No number is stamped that the pattern doesn't prove.
// Today's "Next up" picture is built from the same steps (miniModel.ts), and `pattern` below is its own
// pattern-cell set, so the two always show the same squares.
import { IDS, solutions, units, values, type PatternRole, type StepPicture, type Technique } from '../../engine';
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
  | { k: 'line'; a: number; b: number; look: true }
  | { k: 'line'; a: number; b: number; look: false; digit: number }
  /** a note of the target square is crossed out by a digit in its units (naked singles, full notes) */
  | { k: 'strike'; cell: number; digit: number }
  /** notes that go: crossed, then flown off */
  | { k: 'cut'; ids: string[] }
  /** write the corner or center notes */
  | { k: 'mark' }
  /** a number lands on the board (Corner and Center notes: the one that rules a mark out) */
  | { k: 'place'; cell: number; digit: number };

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
  /** the number the pattern proves, or null: it only erases notes (or, Strong links, ties two squares) */
  stamp: ReplayStamp | null;
  /** Corner and Center notes: the small candidates, where the lesson writes them */
  marks: { kind: 'corner' | 'center'; at: Record<number, number[]> } | null;
  /** the squares that keep a ring at the end: where the outcome is */
  outcome: number[];
  /** one sentence for a screen reader: what the replay proved */
  said: string;
  /** the squares the green wave passes over */
  wave: number[];
  /** the squares the pattern touches, the same set Today's mini board marks */
  pattern: number[];
}

const noteId = (id: string): [number, number] => {
  const [i, d] = id.split(':').map(Number);
  return [i ?? 0, d ?? 0];
};
const SWEEP = new Set(['nakedsingle', 'notes']);
/** the two note-taking lessons: their own marks, and the lesson's own order (look, write, a number lands, erase) */
const MARKS: Partial<Record<string, { kind: 'corner' | 'center'; look: string; land: string }>> = {
  corner: { kind: 'corner', look: 'remaining-squares', land: 'digit-lands' },
  center: { kind: 'center', look: 'remaining-digits', land: 'digits-land' },
};
/** the other skills whose pattern proves a number */
const PLACES = new Set(['scan', 'hiddensingle']);
const rowOf = (i: number) => Math.floor(i / 9);
const colOf = (i: number) => i % 9;
const boxOf = (i: number) => 18 + Math.floor(rowOf(i) / 3) * 3 + Math.floor(colOf(i) / 3);

function uniq<T>(xs: Iterable<T>): T[] {
  return [...new Set(xs)];
}

export function replayOf(t: Technique, frames: readonly StepPicture[]): ReplayPlan {
  const id = IDS[t] ?? '';
  if (MARKS[id]) return marksReplay(t, frames, MARKS[id]);
  const base = pickFrame(frames);
  const fin = frames.at(-1);
  if (!fin) throw new Error(`no steps for ${id}`);
  const views = base ? [base, fin] : [fin];
  const given = [...fin.given];
  const solution = solutions(given, 1)[0] ?? [...fin.b];
  const m = fin.m;

  // the notes that go: exactly what the lesson's proof erases. `red` also marks what-if notes in its contradiction
  // steps (some of them true), and more examples use other boards, so neither counts
  const cutIds = frames.find((f) => f.id === 'erase')?.gone ?? [];
  // the digits the pattern erases on this board (their notes show); once it has, others may go too
  const here = frames.filter((f) => f.given.join() === given.join());
  const erased = here.findIndex((f) => f.id === 'erase');
  const talked = here.slice(0, erased < 0 ? undefined : erased + 1).flatMap((f) => [...f.red, ...f.gone]);
  const hiIds = uniq(views.flatMap((v) => v.hiNotes));
  // Strong links is about one link; the lesson shows two only to say what comes next. Another board's links aren't this
  // pattern's.
  const chainFrame = (id === 'strong' ? [] : here).reduce(
    (best, f) => (f.chains.length > best.chains.length ? f : best),
    fin,
  );
  const { chains } = chainFrame;
  const roles = new Map(views.flatMap((v) => v.roles));
  const outline = uniq(views.flatMap((v) => v.outline));
  const key = uniq(views.flatMap((v) => v.key));

  const pattern = base ? patternCells(base) : [];
  const lit = uniq([...key, ...roles.keys(), ...hiIds.map((x) => noteId(x)[0]), ...chains.flatMap(([a, b]) => [a, b])]);

  // the digits the pattern is about, so only their notes show
  const D = new Set<number>([
    ...talked.map((x) => noteId(x)[1]),
    ...hiIds.map((x) => noteId(x)[1]),
    ...chains.map(([, , d]) => d).filter((d) => d > 0),
    ...(fin.only ? [fin.only] : []),
    ...(base?.only ? [base.only] : []),
  ]);

  // ---- the stamp: only a number the pattern proves (the lesson's ghost digit, or the sweep's one square)
  let stampCell: number | null = null;
  if (SWEEP.has(id)) stampCell = fin.key[0] ?? key[0] ?? 0;
  else if (PLACES.has(id)) stampCell = fin.placed?.[0] ?? null;
  const stamp: ReplayStamp | null =
    stampCell === null
      ? null
      : {
          cell: stampCell,
          digits: id === 'notes' ? values(candidatesOf(fin.b, stampCell)) : [solution[stampCell] ?? 0],
        };

  // ---- the board as shown: the stamp's square empty; notes for the digits it is about
  const shown = [...fin.b];
  if (stampCell !== null) shown[stampCell] = 0;
  const notes: Record<number, number[]> = {};
  if (SWEEP.has(id) && stampCell !== null) notes[stampCell] = [1, 2, 3, 4, 5, 6, 7, 8, 9];
  else {
    for (let i = 0; i < 81; i++) {
      if (shown[i]) continue;
      const ds = values(m[i] ?? 0).filter((d) => D.has(d));
      if (ds.length) notes[i] = ds;
    }
    // the stamp's square keeps the one note it ends with
    if (stampCell !== null) notes[stampCell] = D.has(solution[stampCell] ?? 0) ? [solution[stampCell] ?? 0] : [];
    for (const x of cutIds) {
      const [i, d2] = noteId(x);
      if (!shown[i] && !(notes[i] ?? []).includes(d2)) (notes[i] ??= []).push(d2);
    }
    for (const k of Object.keys(notes)) notes[Number(k)]?.sort((x, y) => x - y);
  }

  // ---- the steps
  const steps: ReplayStep[] = [];
  if (SWEEP.has(id) && stampCell !== null) {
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
    for (const [x, y, digit] of chains) {
      steps.push({ k: 'line', a: x, b: y, look: false, digit });
      const c = [x, y].filter((i) => roles.has(i));
      const ca = c.filter((i) => a.includes(i));
      const cb = c.filter((i) => b.includes(i));
      if (ca.length) steps.push({ k: 'light', cells: ca, tone: 'a' });
      if (cb.length) steps.push({ k: 'light', cells: cb, tone: 'b' });
    }
    // the ones no link has lit: a pattern with none, or a W-Wing's wings
    const linked = new Set(chains.flatMap(([x, y]) => [x, y]));
    for (const [cells, tone] of [
      [a, 'a'],
      [b, 'b'],
    ] as const) {
      const rest = cells.filter((i) => !linked.has(i));
      if (rest.length) steps.push({ k: 'light', cells: rest, tone });
    }
    const ruled = uniq(views.flatMap((v) => v.ruled));
    if (ruled.length) steps.push({ k: 'hatch', cells: ruled });
    for (const [from, to] of uniq(views.flatMap((v) => v.links.map(([x, y]) => `${String(x)},${String(y)}`))).map(
      (s) => s.split(',').map(Number) as [number, number],
    ))
      steps.push({ k: 'line', a: from, b: to, look: true });
    const marks = uniq(frames.flatMap((f) => f.markCut));
    if (cutIds.length || marks.length) steps.push({ k: 'cut', ids: uniq([...cutIds, ...marks]) });
  }

  // ---- where the outcome is, and what a screen reader is told
  const cutCells = uniq(cutIds.map((x) => noteId(x)[0]));
  const ends = id === 'strong' ? uniq(fin.hiNotes.map((x) => noteId(x)[0])) : [];
  const outcome = stampCell !== null ? [stampCell] : cutCells.length ? cutCells : ends;
  const said = sayOf(id, stamp, cutIds, ends, D);
  const wave = uniq([...outline.flatMap((u) => units[u] ?? []), ...lit, ...outcome]);
  return {
    t,
    values: shown,
    notes,
    solution,
    steps,
    stamp,
    marks: null,
    outcome,
    said,
    wave: wave.length > 1 ? wave : (units[boxOf(outcome[0] ?? 0)] ?? []),
    pattern,
  };
}

/** Corner and Center notes: the real small marks, one erased by a number that lands, then the number left. */
function marksReplay(
  t: Technique,
  frames: readonly StepPicture[],
  how: { kind: 'corner' | 'center'; look: string; land: string },
): ReplayPlan {
  const at = (step: string) => {
    const f = frames.find((x) => x.id === step);
    if (!f) throw new Error(`no ${step} step for ${how.kind}`);
    return f;
  };
  const look = at(how.look);
  const land = at(how.land);
  const erase = at('erase-marks');
  const fin = at('place');
  const [cell, digit] = fin.placed ?? [0, 0];
  const [landed, landedDigit] = land.placed ?? [0, 0];
  const solution = solutions(fin.given, 1)[0] ?? [...fin.b];
  const shown = [...fin.b];
  shown[cell] = 0;
  shown[landed] = 0;
  const written: Record<number, number[]> = {};
  for (const [i, mask] of (at('write-marks')[how.kind] ?? []).entries()) if (mask) written[i] = values(mask);
  const cutIds = [...erase.markCut];

  const steps: ReplayStep[] = [];
  for (const u of look.outline) steps.push({ k: 'outline', u });
  if (look.key.length) steps.push({ k: 'light', cells: [...look.key], tone: 'key' });
  if (look.ruled.length) steps.push({ k: 'hatch', cells: [...look.ruled] });
  for (const [a, b] of look.links) steps.push({ k: 'line', a, b, look: true });
  steps.push({ k: 'mark' });
  steps.push({ k: 'place', cell: landed, digit: landedDigit });
  for (const [a, b] of erase.links) steps.push({ k: 'line', a, b, look: true });
  steps.push({ k: 'cut', ids: cutIds });

  const said =
    how.kind === 'corner'
      ? `One corner note is left, so the ${String(digit)} goes in ${square(cell)}.`
      : `One center note is left in ${square(cell)}, so the ${String(digit)} goes there.`;
  const pick = pickFrame(frames);
  return {
    t,
    values: shown,
    notes: {},
    solution,
    steps,
    stamp: { cell, digits: [digit] },
    marks: { kind: how.kind, at: written },
    outcome: [cell],
    said,
    wave: uniq([...look.outline.flatMap((u) => units[u] ?? []), ...(units[boxOf(cell)] ?? [])]),
    pattern: pick ? patternCells(pick) : [],
  };
}

const square = (i: number) => `row ${String(rowOf(i) + 1)}, column ${String(colOf(i) + 1)}`;
const list = (xs: readonly string[], sep = ', ') =>
  xs.length < 2 ? (xs[0] ?? '') : `${xs.slice(0, -1).join(sep)}${sep === ', ' ? '' : ';'} and ${xs.at(-1) ?? ''}`;

/** One sentence: what the replay proved. */
function sayOf(
  id: string,
  stamp: ReplayStamp | null,
  cutIds: readonly string[],
  ends: readonly number[],
  D: ReadonlySet<number>,
): string {
  if (stamp) {
    const at = square(stamp.cell);
    const d = String(stamp.digits[0]);
    if (id === 'notes') return `The notes for ${at} are ${list(stamp.digits.map(String))}.`;
    if (id === 'nakedsingle') return `One note is left in ${at}, so the ${d} goes there.`;
    return `Only one square can take the ${d}: ${at}.`;
  }
  if (cutIds.length) {
    const by = new Map<number, number[]>();
    for (const x of cutIds) {
      const [i, d] = noteId(x);
      by.set(i, [...(by.get(i) ?? []), d]);
    }
    const digits = (ds: readonly number[]) => list([...ds].sort((a, b) => a - b).map(String));
    const same = new Set([...by.values()].map(digits)).size === 1;
    const body = same
      ? `${digits([...by.values()][0] ?? [])} from ${list([...by.keys()].map(square), '; ')}`
      : list(
          [...by].map(([i, ds]) => `${digits(ds)} from ${square(i)}`),
          '; ',
        );
    return `${cutIds.length === 1 ? 'One note is' : `${String(cutIds.length)} notes are`} erased: ${body}.`;
  }
  return `One of these two squares must be ${[...D].join()}: ${ends.map(square).join(' or ')}.`;
}

const ROLE_A = new Set<PatternRole>(['circle', 'wing']);
const ROLE_B = new Set<PatternRole>(['diamond']);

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
  mark: 420,
  place: 420,
};
