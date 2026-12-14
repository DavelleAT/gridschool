// Today's "Next up" picture (the Alive direction, mock fix 3): a small board of the skill's own pattern, drawn from
// the lesson's own Watch example, so every skill gets its own picture without anyone drawing twenty by hand.
// It takes the "What it is" frame that shows the most of the pattern, keeps only the rows and columns the pattern
// touches (at most 5 of each, padded to at least 3), and maps the engine's marks onto them: the answer square sun
// with a "?", key squares pale sun, a technique's two roles blue and orange, ruled-out squares hatched, notes to
// erase struck, strong links as lines. Pure and testable; TodayMini.tsx draws it.
import { values, type WalkthroughFrame, type WalkthroughView } from '../../engine';

export type MiniKind = 'q' | 'key' | 'role-a' | 'role-b' | 'out' | 'cause';
export interface MiniCell {
  /** a placed or given digit */
  digit?: number;
  /** notes to show in an empty square (the pattern's own) */
  notes?: number[];
  /** a note crossed out: it goes */
  gone?: number[];
  kinds: MiniKind[];
  /** part of the pattern (bold), or only context (muted) */
  pattern: boolean;
}
export interface MiniLine {
  from: [number, number];
  to: [number, number];
  kind: 'chain' | 'look';
}
export interface MiniView {
  rows: number;
  cols: number;
  cells: MiniCell[][];
  lines: MiniLine[];
}

// the engine's technique roles, as the lesson board maps them (viewProps ROLE_MARK): blue side, orange side, key
const ROLE: Record<string, MiniKind> = {
  cblue: 'role-a',
  bwing: 'role-a',
  floor: 'role-a',
  corange: 'role-b',
  roof: 'role-b',
  end: 'role-b',
  pivot: 'key',
  knot: 'key',
  link: 'key',
};

const rc = (i: number): [number, number] => [Math.floor(i / 9), i % 9];
const cellOf = (id: string) => Number(id.split(':')[0]);
const digitOf = (id: string) => Number(id.split(':')[1]);

export function patternCells(v: WalkthroughView): number[] {
  const out = new Set<number>();
  for (const i of v.key) out.add(i);
  for (const i of v.answer) out.add(i);
  for (const [i] of v.roles ?? []) out.add(i);
  for (const [a, b] of v.chains ?? []) {
    out.add(a);
    out.add(b);
  }
  for (const id of v.red) out.add(cellOf(id));
  for (const [i] of v.links) out.add(i);
  if (v.ghost) out.add(v.ghost[0]);
  return [...out].filter((i) => Number.isInteger(i) && i >= 0 && i < 81);
}

const score = (v: WalkthroughView) =>
  v.key.length +
  v.answer.length * 2 +
  (v.roles ?? []).length +
  2 * (v.chains ?? []).length +
  v.red.length +
  v.links.length +
  Math.min(v.ruled.length, 4);

/** The frame that shows the pattern best: from "What it is" when it has one, the latest of the fullest. */
export function pickFrame(frames: readonly WalkthroughFrame[]): WalkthroughView | null {
  const what = frames.filter((f) => f.sec === 'what');
  const pool = what.some((f) => score(f.view) > 0) ? what : frames;
  let best: WalkthroughView | null = null;
  let bestScore = 0;
  for (const f of pool) {
    const s = score(f.view);
    if (s >= bestScore && s > 0) {
      best = f.view;
      bestScore = s;
    }
  }
  return best;
}

/** Up to `max` lines (rows or columns) from those used, nearest the pattern's middle, then padded to `min`. */
function pickLines(used: number[], centre: number, min: number, max: number): number[] {
  let keep = [...new Set(used)];
  if (keep.length > max) keep = keep.sort((a, b) => Math.abs(a - centre) - Math.abs(b - centre)).slice(0, max);
  const set = new Set(keep);
  // pad with neighbours, inside the same box first, so a single square reads as a small piece of its box
  for (let d = 1; set.size < min && d < 9; d++)
    for (const x of [...set])
      for (const y of [x - d, x + d])
        if (set.size < min && y >= 0 && y < 9 && Math.floor(y / 3) === Math.floor(x / 3)) set.add(y);
  for (let d = 1; set.size < min && d < 9; d++)
    for (const x of [...set]) for (const y of [x - d, x + d]) if (set.size < min && y >= 0 && y < 9) set.add(y);
  return [...set].sort((a, b) => a - b);
}

export function miniOf(v: WalkthroughView): MiniView {
  const pat = patternCells(v);
  const focus = [...v.answer, ...v.key];
  const mid = (pick: (i: number) => number, from: number[]) =>
    from.length ? from.reduce((s, i) => s + pick(i), 0) / from.length : 4;
  const base = focus.length ? focus : pat;
  const rows = pickLines(
    pat.map((i) => rc(i)[0]),
    mid((i) => rc(i)[0], base),
    3,
    5,
  );
  const cols = pickLines(
    pat.map((i) => rc(i)[1]),
    mid((i) => rc(i)[1], base),
    3,
    5,
  );
  // square: the shorter side takes neighbours up to the longer one
  const n = Math.max(rows.length, cols.length);
  const R = pickLines(
    rows,
    mid((i) => rc(i)[0], base),
    n,
    n,
  );
  const C = pickLines(
    cols,
    mid((i) => rc(i)[1], base),
    n,
    n,
  );

  const roles = new Map(v.roles ?? []);
  const red = new Map<number, number[]>();
  for (const id of v.red) red.set(cellOf(id), [...(red.get(cellOf(id)) ?? []), digitOf(id)]);
  const patSet = new Set(pat);
  const cells = R.map((r) =>
    C.map((c): MiniCell => {
      const i = r * 9 + c;
      const kinds: MiniKind[] = [];
      const digit = v.b[i] || v.given[i] || 0;
      if (v.answer.includes(i) && !digit) kinds.push('q');
      else if (v.key.includes(i)) kinds.push('key');
      const role = roles.get(i);
      const roleKind = role ? ROLE[role] : undefined;
      if (roleKind === 'key') {
        if (!kinds.includes('key')) kinds.push('key');
      } else if (roleKind) kinds.push(roleKind);
      if (v.ruled.includes(i)) kinds.push('out');
      if (v.links.some(([j]) => j === i)) kinds.push('cause');
      const cell: MiniCell = { kinds, pattern: patSet.has(i) };
      if (digit) cell.digit = digit;
      else if (patSet.has(i) && !kinds.includes('q')) {
        const all = values(v.m[i] ?? 0);
        const only = v.only ? all.filter((d) => d === v.only) : all;
        const goes = red.get(i) ?? [];
        if (only.length) cell.notes = only;
        if (goes.length) cell.gone = goes;
      }
      return cell;
    }),
  );
  const at = (i: number): [number, number] | null => {
    const [r, c] = rc(i);
    const y = R.indexOf(r);
    const x = C.indexOf(c);
    return y < 0 || x < 0 ? null : [y, x];
  };
  const lines: MiniLine[] = [];
  for (const [a, b] of v.chains ?? []) {
    const p = at(a);
    const q = at(b);
    if (p && q) lines.push({ from: p, to: q, kind: 'chain' });
  }
  // a cause digit (Scanning, Hidden singles) rules out its row or column: a dashed ink line to the far edge
  for (const [j] of v.links) {
    const p = at(j);
    if (!p) continue;
    const targets = [...v.ruled, ...v.answer].map(at).filter((x): x is [number, number] => !!x);
    const sameRow = targets.filter((t) => t[0] === p[0] && t[1] !== p[1]);
    const sameCol = targets.filter((t) => t[1] === p[1] && t[0] !== p[0]);
    const far = (ts: [number, number][], k: 0 | 1) =>
      ts.reduce((m, t) => (Math.abs(t[k] - p[k]) > Math.abs(m[k] - p[k]) ? t : m), ts[0] ?? p);
    if (sameRow.length) lines.push({ from: p, to: far(sameRow, 1), kind: 'look' });
    if (sameCol.length) lines.push({ from: p, to: far(sameCol, 0), kind: 'look' });
  }
  const seen = new Set<string>();
  const unique = lines.filter((l) => {
    const k = [...l.from, ...l.to, l.kind].join();
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
  return { rows: R.length, cols: C.length, cells, lines: unique };
}
