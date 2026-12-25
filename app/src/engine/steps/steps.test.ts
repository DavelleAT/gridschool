// @vitest-environment node
// Every lesson, checked step by step against its board: the words, the marks and the sudoku have to
// agree.
import { describe, expect, it, test } from 'vitest';
import {
  ORDER,
  S,
  bit,
  boardOf,
  candidates,
  colourChains,
  findMoves,
  lessonFor,
  movesFor,
  notePairs,
  peers,
  placeInLesson,
  pushed,
  sayings,
  solutions,
  stepLesson,
  units,
  values,
  whatIf,
  wrongTap,
  yourSquares,
  yourStep,
  type Reason,
  type StepLesson,
  type Technique,
  type WatchStep,
} from '../index';

const load = stepLesson;
const nums = (r: object | undefined) => Object.entries(r ?? {}).map(([i, d]) => [Number(i), Number(d)] as const);
const sees = (a: number, b: number) => !!peers[a]?.includes(b);
const plain = (p: string) => p.replace(/\{\w+\|([^}]+)\}/g, '$1').replace(/<\/?b>/g, '');
const COUNT: Record<string, number> = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7 };
/** Every step with everything it can say: "your move" has its question, what a wrong tap says, and its last line. */
const told = (lesson: StepLesson) => lesson.steps.flatMap((s) => sayings(lesson, s));
/** The board with everything a step puts on it. */
function shown(lesson: StepLesson, s: WatchStep) {
  const { g, m, n } = boardOf(lesson, s);
  const push = s.push ? pushed(s.push, s.push.way ?? 1, 0) : null;
  const put = [...nums(s.put), ...nums(s.trial), ...nums(s.bad), ...(push?.now ?? []).map((i) => [i, n] as const)];
  const v = [...g];
  for (const [i, d] of put) v[i] = d;
  const cut = [...notePairs(s.cut, n), ...(push?.out ?? []).map((i) => [i, n] as const)];
  return { g, m, n, v, put, cut, push, open: [...(s.open ?? []), ...(push?.open ?? [])] };
}

describe.each(ORDER)('Lesson %i, written as steps', (t) => {
  test('every board has one answer, and every note could be written there', async () => {
    const lesson = await load(t);
    for (const s of [lesson, ...lesson.steps.filter((x) => x.g)]) {
      const g = s.g ?? [];
      expect(solutions(g, 2)).toHaveLength(1);
      const answer = solutions(g, 1)[0] ?? [];
      const real = candidates(g);
      for (const [i, mask] of (s.m ?? []).entries()) {
        if (g[i]) expect(mask, `notes on a number at ${String(i)}`).toBe(0);
        else if (t === S.NOTES && (mask === 511 || !mask))
          continue; // one square's notes, from all nine down (below)
        else {
          expect(mask & bit(answer[i] ?? 0), `notes at ${String(i)} miss its answer`).toBeTruthy();
          expect(mask & ~(real[i] ?? 0), `a note at ${String(i)} that a number already rules out`).toBe(0);
        }
      }
    }
  });

  test('every erased note is really wrong, and every number it finds is right', async () => {
    const lesson = await load(t);
    for (const s of told(lesson)) {
      const { g, m, n, v, put, cut, open } = shown(lesson, s);
      const answer = solutions(g, 1)[0] ?? [];
      const has = (i: number, d: number) =>
        !g[i] && (!!((m?.[i] ?? 0) & bit(d)) || !!s.corner?.[i]?.includes(d) || !!s.center?.[i]?.includes(d));
      const real = candidates(g);
      for (const [i, ds] of [...Object.entries(s.corner ?? {}), ...Object.entries(s.center ?? {})])
        for (const d of ds ?? [])
          expect((real[Number(i)] ?? 0) & bit(d), `${s.id}: ${String(d)} can't be at ${i}`).toBeTruthy();
      for (const [i, d] of [...cut, ...notePairs(s.gone, n), ...notePairs(s.hi, s.hn ?? n)])
        expect(has(i, d), `${s.id}: no ${String(d)} in the notes at ${String(i)}`).toBe(true);
      for (const [i] of put) expect(g[i], `${s.id}: ${String(i)} already has a number`).toBe(0);
      if (whatIf(lesson, s)) {
        // a strike in a "say this were 1" step has a number on the board that causes it
        for (const [i, d] of cut)
          expect(
            put.some(([j, x]) => x === d && sees(i, j)),
            `${s.id}: ${String(i)}`,
          ).toBe(true);
      } else {
        for (const [i, d] of [...cut, ...notePairs(s.gone, n)])
          expect(answer[i], `${s.id}: erases the answer at ${String(i)}`).not.toBe(d);
        for (const [i, d] of put) expect(d, `${s.id}: ${String(i)}`).toBe(answer[i]);
      }
      // a small x means a number on the board sees that square, or it sees every place its box has left for the number
      // (corner notes), or two squares that need the number and one other between them (the same two center notes)
      const written = Object.entries(s.corner ?? {}).flatMap(([i, ds]) => (ds?.includes(n) ? [Number(i)] : []));
      const inOneBox = units
        .slice(18)
        .some((u) => u.filter((i) => !v[i] && (real[i] ?? 0) & bit(n)).join() === written.join() && written.length > 0);
      const pair = Object.entries(s.center ?? {}).filter(([, ds]) => ds?.length === 2 && ds.includes(n));
      const used = pair.length === 2 && new Set(pair.map(([, ds]) => ds?.join())).size === 1;
      const taken = (i: number) =>
        (inOneBox && written.every((j) => sees(i, j))) || (used && pair.every(([j]) => sees(i, Number(j))));
      for (const i of s.out ?? []) {
        expect(g[i], s.id).toBe(0);
        expect(v.some((d, j) => d === n && sees(i, j)) || taken(i), `${s.id}: nothing rules out ${String(i)}`).toBe(
          true,
        );
      }
      for (const i of [...(s.alone ? open : []), ...(s.tap === undefined ? [] : [s.tap])])
        expect(answer[i], s.id).toBe(n);
      // numbers that break a rule really do: each sees the same number
      const bad = nums(s.bad);
      for (const [i, d] of bad)
        expect(
          bad.some(([j, x]) => x === d && sees(i, j)),
          s.id,
        ).toBe(true);
    }
  });

  test('the words name only the colors, rows, columns and counts that are on the board', async () => {
    const lesson = await load(t);
    for (const s of told(lesson)) {
      const { open, n } = shown(lesson, s);
      const beams = s.beams ?? [];
      const filled = beams.filter(([, line]) => !line.endsWith('rail'));
      const on: Record<string, boolean> = {
        open: open.length + nums(s.trial).length > 0,
        beam: filled.length > 0,
        line: beams.length > filled.length || !!s.ring?.length,
        lit: !!s.lit?.length,
        circle: !!s.markA?.length,
        diamond: !!s.markB?.length,
      };
      const words = [...s.p.matchAll(/\{(\w+)\|([^}]+)\}/g)];
      for (const [, kind = '', word = ''] of words) {
        expect(on[kind], `${s.id}: "${word}" has no ${kind} on the board`).toBe(true);
        if (kind !== 'beam') continue;
        for (const [, u = '', ks = ''] of word.matchAll(/(row|column)s? ([\d, and]+)/g))
          for (const k of ks.match(/\d/g) ?? [])
            expect(
              filled.some(
                ([i, l]) => (u === 'row' ? l === 'row' && Math.floor(i / 9) : l === 'col' && i % 9) === Number(k) - 1,
              ),
              `${s.id}: ${u} ${k} isn't green`,
            ).toBe(true);
      }
      // "five {open|empty squares}", "these four squares the {open|corners}"
      const said = /(?<!\bits )\b(two|three|four|five|six|seven) (?:\{open\||squares the \{open\|)/.exec(s.p)?.[1];
      if (said) expect(open, `${s.id}: ${said}`).toHaveLength(COUNT[said] ?? 0);
      // any row or column said by its number is marked, in or out of a colored word, or a drawn link runs along it
      const inLine = (u: string, i: number) => (u === 'row' ? Math.floor(i / 9) : i % 9);
      for (const [, u = '', k = ''] of plain(s.p).matchAll(/\b(row|column) (\d)\b/g))
        expect(
          beams.some(
            ([i, l]) => (u === 'row' ? /^r(ow|rail)/ : /^c(ol|rail)/).test(l) && inLine(u, i) === Number(k) - 1,
          ) || s.lines?.some((ends) => ends.every((i) => inLine(u, i) === Number(k) - 1)),
          `${s.id}: ${u} ${k} isn't marked`,
        ).toBe(true);
      // a number said out loud is the one the step is about, or one it shows: a green number, a marked note, or a
      // note in a square that's marked
      const { g, m, v, cut } = shown(lesson, s);
      const at = [...open, ...(s.lit ?? []), ...(s.ring ?? []), ...nums(s.put), ...nums(s.trial)].map((x) =>
        typeof x === 'number' ? x : x[0],
      );
      const named = new Set([
        n,
        ...[...(s.lit ?? []), ...at, ...nums(s.eyes).map(([i]) => i)].map((i) => v[i] ?? 0),
        ...[...cut, ...notePairs(s.hi, s.hn ?? n), ...notePairs(s.yours?.find, n)].map(([, d]) => d),
        ...at.flatMap((i) =>
          g[i] ? [] : [...values(m?.[i] ?? candidates(g)[i] ?? 0), ...(s.corner?.[i] ?? []), ...(s.center?.[i] ?? [])],
        ),
      ]);
      for (const d of plain(s.p).match(/\b\d\b/g) ?? [])
        if (!/\b(?:row|column|rows|columns) (?:\d(?:, | and ))*\d/.test(plain(s.p)))
          expect(named, `${s.id}: ${d} isn't on the board`).toContain(Number(d));
    }
  });

  test('eyes: two pairs at most, on numbers, looking at a square they see', async () => {
    const lesson = await load(t);
    for (const s of lesson.steps) {
      const { v } = shown(lesson, s);
      const eyes = Object.entries(s.eyes ?? {});
      expect(eyes.length + (s.push ? 1 : 0), s.id).toBeLessThanOrEqual(2);
      for (const [i, at] of eyes) {
        expect(v[Number(i)], `${s.id}: eyes on an empty square`).toBeTruthy();
        if (at !== 'around') expect(sees(Number(i), Number(at)), `${s.id}: looks past its lines`).toBe(true);
      }
    }
  });

  test('ids, parts and lengths', async () => {
    const lesson = await load(t);
    const { steps } = lesson;
    const ids = steps.flatMap((s) => [s.id, ...(s.was ?? [])]);
    expect(new Set(ids).size, 'ids are used once').toBe(ids.length);
    for (const id of ids) expect(id).toMatch(/^[a-z0-9-]{1,48}$/); // what a save can hold
    const parts = steps.map((s) => s.part).filter((p, k, all) => p !== all[k - 1]);
    expect(new Set(parts).size, 'each part is in one piece').toBe(parts.length);
    expect(parts.at(-1)).toBe('short');
    for (const s of told(lesson)) {
      expect(s.h.length, s.h).toBeLessThanOrEqual(34);
      expect(plain(s.p).length, s.id).toBeLessThanOrEqual(160);
      const said = s.h + ' ' + plain(s.p);
      expect(said, 'one name for each thing').not.toMatch(/\b(candidates?|marks?|digits?|cells?|eliminat\w*)\b/i);
      expect(s.p, 'the title says it already').not.toMatch(/^In short/i);
      expect(said, 'no leftover markup').not.toMatch(/[{}|<>✓✔]/);
    }
  });
});

describe('Scanning', () => {
  it('the box really has five empty squares, and the 3s rule out all but the last', async () => {
    const lesson = await load(S.SCAN);
    for (const [find, left] of [
      ['find-digit', 'only-square'],
      ['turned-board', 'turned-blockers'],
    ]) {
      const all = lesson.steps.find((s) => s.id === find),
        end = lesson.steps.find((s) => s.id === left);
      if (!all || !end) throw new Error('missing step');
      const { g } = boardOf(lesson, all);
      const box = units.slice(18).find((u) => u.includes(all.open?.[0] ?? -1)) ?? [];
      expect(box.filter((i) => !g[i]).sort()).toEqual([...(all.open ?? [])].sort());
      expect([...(end.out ?? []), ...(end.open ?? [])].sort()).toEqual([...(all.open ?? [])].sort());
    }
  });
});

describe('Full notes', () => {
  it('the row, column and box each take out exactly what’s new in them, and the real notes are left', async () => {
    const { g, steps } = await load(S.NOTES);
    const step = (id: string) => steps.find((s) => s.id === id) ?? ({} as Partial<WatchStep>);
    const i = step('check-row').open?.[0] ?? -1;
    const left = new Set([1, 2, 3, 4, 5, 6, 7, 8, 9]);
    const lines = units.filter((u) => u.includes(i));
    for (const [k, id] of ['check-row', 'check-column', 'check-box'].entries()) {
      const taken = (lines[k] ?? []).map((j) => g[j] ?? 0).filter((d) => left.has(d));
      expect(notePairs(step(id).cut, 0).map(([, d]) => d)).toEqual(taken.sort());
      for (const d of taken) left.delete(d);
    }
    expect([...left]).toEqual(values(candidates(g)[i] ?? 0));
    expect(notePairs(step('remaining-notes').hi, 0).map(([, d]) => d)).toEqual([...left]);
  });
  it('the squares shown with notes have all of them, and only them', async () => {
    const { g, steps } = await load(S.NOTES);
    const real = candidates(g);
    expect(steps.find((s) => s.id === 'every-square')?.m).toEqual(real.map((m, i) => (g[i] ? 0 : m)));
    for (const s of steps)
      for (const [i, mask] of (s.m ?? []).entries()) if (mask && mask !== 511) expect(mask, s.id).toBe(real[i]);
  });
});

describe('Elimination', () => {
  it('strikes every old note the new number makes wrong and no other, in its row, its column and its box', async () => {
    const lesson = await load(S.ELIM);
    const { g, m = [], n = 0 } = lesson;
    const step = (id: string) => lesson.steps.find((s) => s.id === id) ?? ({} as Partial<WatchStep>);
    const at = Number(Object.keys(step('digit-lands').put ?? {})[0]);
    const has8 = m.flatMap((mask, i) => (i !== at && mask & bit(n) ? [i] : []));
    const old = has8.filter((i) => sees(i, at));
    expect(notePairs(step('erase').cut, n).map(([i]) => i)).toEqual(old);
    expect(step('stale-notes').open).toEqual(old);
    for (const u of units.filter((u) => u.includes(at)))
      expect(old.filter((i) => u.includes(i)).length).toBeGreaterThan(0);
    expect(notePairs(step('far-notes-stay').hi, n).map(([i]) => i)).toEqual(has8.filter((i) => !sees(i, at)));
    // the notes are all there before, and all right after
    const after = [...g];
    after[at] = n;
    const real = candidates(after);
    expect(m).toEqual(candidates(g).map((x, i) => (g[i] ? 0 : x)));
    expect(m.map((x, i) => (i === at ? 0 : old.includes(i) ? x & ~bit(n) : x))).toEqual(
      real.map((x, i) => (after[i] ? 0 : x)),
    );
    // and one of them is down to its answer
    const left = step('why-tidy').open?.[0] ?? -1;
    expect(values(real[left] ?? 0)).toEqual([solutions(g, 1)[0]?.[left]]);
  });
});

describe('Naked singles', () => {
  it('it’s the only one on the board, each line rules out what the words say, and it leaves a new one', async () => {
    const lesson = await load(S.NAKED_SINGLE);
    const { g, m = [], n = 0 } = lesson;
    const step = (id: string) => lesson.steps.find((s) => s.id === id) ?? ({} as Partial<WatchStep>);
    const at = step('look-in-area').tap ?? -1;
    const real = candidates(g);
    expect(m).toEqual(real.map((x, i) => (g[i] ? 0 : x)));
    expect(m.flatMap((x, i) => (values(x).length === 1 ? [i] : []))).toEqual([at]);
    // "Its row has 1, 2, 4 and 6. Its column adds 3, 7 and 9. Its box adds 5."
    const said = plain(step('blockers').p ?? '')
      .split('. ')
      .slice(0, 3);
    const seen = new Set<number>();
    units
      .filter((u) => u.includes(at))
      .forEach((u, k) => {
        const fresh = [...new Set(u.map((i) => g[i] ?? 0))].filter((d) => d && !seen.has(d)).sort();
        fresh.forEach((d) => seen.add(d));
        expect((said[k]?.replace('Why only 8?', '').match(/\d/g) ?? []).map(Number)).toEqual(fresh);
      });
    expect(seen.size).toBe(8);
    expect(new Set(step('blockers').lit?.map((i) => g[i]))).toEqual(seen);
    // two notes isn't one, before or after the number goes in
    const after = [...g];
    after[at] = n;
    const now = candidates(after);
    expect(values(now[step('look-alike').open?.[0] ?? -1] ?? 0)).toHaveLength(2);
    expect(notePairs(step('place').gone, n).map(([i]) => i)).toEqual(
      m.flatMap((x, i) => (i !== at && x & bit(n) && sees(i, at) ? [i] : [])),
    );
    const next = step('tip').open?.[0] ?? -1;
    expect(values(real[next] ?? 0)).toHaveLength(2);
    expect(values(now[next] ?? 0)).toHaveLength(1);
  });
});

describe('Hidden singles', () => {
  it('each one is the only square in its column or box with the number, among other notes', async () => {
    const lesson = await load(S.HIDDEN_SINGLE);
    const { m = [] } = lesson;
    expect(m).toEqual(candidates(lesson.g).map((x, i) => (lesson.g[i] ? 0 : x)));
    const step = (id: string) => lesson.steps.find((s) => s.id === id) ?? ({} as Partial<WatchStep>);
    const g = [...lesson.g];
    const only = (at: number, n: number, kind: 'column' | 'box') => {
      const u = units.slice(kind === 'column' ? 9 : 18, kind === 'column' ? 18 : 27).find((x) => x.includes(at)) ?? [];
      const real = candidates(g);
      expect(u.filter((i) => !g[i] && (real[i] ?? 0) & bit(n))).toEqual([at]);
      expect(values(real[at] ?? 0).length).toBeGreaterThan(1);
      return u.filter((i) => !g[i]);
    };
    const first = step('only-square').open?.[0] ?? -1;
    const four = only(first, 3, 'column');
    expect(step('find-digit').open).toEqual(four);
    expect([...(step('only-square').out ?? []), first]).toEqual(four);
    const second = step('hidden-single-in-box').tap ?? -1;
    // the box had two places until the first 3 went in
    expect(
      units
        .slice(18)
        .find((x) => x.includes(second))
        ?.filter((i) => (m[i] ?? 0) & bit(3)),
    ).toHaveLength(2);
    g[first] = 3;
    only(second, 3, 'box');
    g[second] = 3;
    const tip = step('tip');
    // every box where the tip's number has one note left is shown, not only one of them
    const alone = notePairs(tip.hi, 0).map(([i]) => i);
    for (const i of alone) only(i, tip.n ?? 0, 'box');
    const lone = Array.from({ length: 9 }, (_, b) =>
      (units[18 + b] ?? []).filter((i) => (tip.m?.[i] ?? 0) & bit(tip.n ?? 0)),
    );
    expect(
      lone
        .filter((x) => x.length === 1)
        .flat()
        .sort((a, b) => a - b),
    ).toEqual(alone);
  });
});

describe('Corner notes', () => {
  it('a corner note is in every place its number has left in the box: two or three, never five', async () => {
    const lesson = await load(S.CORNER);
    for (const s of lesson.steps) {
      const { g, n } = boardOf(lesson, s);
      const at = nums(s.corner).map(([i]) => i);
      // a number that has just gone in rules out a note only in the next step
      const now = [...g];
      if (!['digit-lands', 'erase-marks'].includes(s.id)) for (const [i, d] of nums(s.put)) now[i] = d;
      const real = candidates(now);
      for (const box of units.slice(18)) {
        const places = box.filter((i) => !now[i] && (real[i] ?? 0) & bit(n));
        const written = box.filter((i) => at.includes(i));
        if (written.length) expect(written, s.id).toEqual(places);
        if (written.length > 1) expect(written.length, s.id).toBeLessThanOrEqual(3);
        // the tip goes through every box
        if (s.id === 'tip' && !box.some((i) => now[i] === n) && places.length <= 3) expect(written).toEqual(places);
        if (s.id === 'look-alike' && s.open?.some((i) => box.includes(i))) expect(s.open).toEqual(places);
      }
    }
  });
  it('the notes in line really tell you something: without them, the rest of the column could be 1', async () => {
    const lesson = await load(S.CORNER);
    const s = lesson.steps.find((x) => x.id === 'pointing-preview');
    const real = candidates(lesson.g);
    const column = units[9 + ((s?.out?.[0] ?? 0) % 9)] ?? [];
    const others = column.filter((i) => !lesson.g[i] && !s?.corner?.[i]);
    expect(s?.out).toEqual(others);
    expect(others.some((i) => (real[i] ?? 0) & bit(1))).toBe(true);
  });
});

describe('Center notes', () => {
  it('center notes are every number the square could be, but for the one left out on purpose', async () => {
    const lesson = await load(S.CENTER);
    const real = candidates(lesson.g);
    for (const s of lesson.steps)
      for (const [i, ds] of Object.entries(s.center ?? {})) {
        const all = values(real[Number(i)] ?? 0);
        expect(ds, s.id).toEqual(s.id === 'look-alike' ? [3] : all);
        expect(all.length).toBeLessThanOrEqual(3);
        // and the one left out is the right one
        if (s.id === 'look-alike') expect(solutions(lesson.g, 1)[0]?.[Number(i)]).toBe(1);
      }
  });
  it('the row and the column take out what the words say, and the pair rules out numbers in the rest of its column', async () => {
    const lesson = await load(S.CENTER);
    const { g } = lesson;
    const step = (id: string) => lesson.steps.find((s) => s.id === id);
    const at = step('target-square')?.open?.[0] ?? -1;
    const [row = [], column = [], box = []] = units
      .filter((u) => u.includes(at))
      .map((u) => u.map((i) => g[i] ?? 0).filter(Boolean));
    expect([...row].sort()).toEqual([4, 5, 8, 9]);
    expect(column.filter((d) => !row.includes(d)).sort()).toEqual([2, 6, 7]);
    expect([...box].sort()).toEqual([4, 5, 6]);
    const out = step('naked-pair-preview')?.out ?? [];
    const real = candidates(g);
    expect(out).toEqual((units[9 + (at % 9)] ?? []).filter((i) => !g[i] && !step('naked-pair-preview')?.center?.[i]));
    for (const i of out) expect((real[i] ?? 0) & (bit(1) | bit(3))).toBeTruthy();
  });
});

/** "square:number" for every note, sorted: to compare what a step strikes with what the engine erases. */
const ids = (pairs: readonly (readonly [number, number])[]) =>
  pairs.map(([i, d]) => `${String(i)}:${String(d)}`).sort();
const byId = (lesson: StepLesson, id: string): WatchStep => {
  const s = lesson.steps.find((x) => x.id === id);
  if (!s) throw new Error(`no step ${id}`);
  return s;
};
/** The step's pink squares are the pattern the engine finds on its board, and it strikes the same notes. */
function isMove(lesson: StepLesson, id: string, t: Technique): readonly number[] {
  const s = byId(lesson, id);
  const { g, m = [], n } = boardOf(lesson, s);
  expect(m, `${id}: full notes`).toEqual(candidates(g).map((x, i) => (g[i] ? 0 : x)));
  const key = [...(s.open ?? [])].sort((a, b) => a - b);
  const move = movesFor(g, m, t).find((x) => [...x.key].sort((a, b) => a - b).join() === key.join());
  expect(move, `${id}: the pattern`).toBeDefined();
  expect(ids(notePairs(s.cut, n)), `${id}: what goes`).toEqual(ids(move?.cut ?? []));
  return key;
}
/** The notes left on the lesson's board once the erase step has happened. */
const erased = (lesson: StepLesson): number[] => {
  const { m = [], n } = boardOf(lesson, byId(lesson, 'erase'));
  const left = [...m];
  for (const [i, d] of notePairs(byId(lesson, 'erase').cut, n)) left[i] = (left[i] ?? 0) & ~bit(d);
  return left;
};
/** "This square had 2, 3 and 9. Now it has only 3": what it had, and that its one note left is right. */
function leavesSingle(lesson: StepLesson) {
  const s = byId(lesson, 'new-single');
  const at = s.open?.[0] ?? -1;
  const { g, m = [] } = lesson;
  const left = values(erased(lesson)[at] ?? 0);
  expect(left).toEqual([solutions(g, 1)[0]?.[at]]);
  expect(notePairs(s.hi, lesson.n ?? 0)).toEqual([[at, left[0]]]);
  const had = (/had ([^.]*?) in its notes/.exec(plain(s.p))?.[1]?.match(/\d/g) ?? []).map(Number);
  expect(had).toEqual(values(m[at] ?? 0));
}

describe('Naked pairs, triples & quads', () => {
  it('each group has as many numbers as squares, and strikes what the engine erases', async () => {
    const lesson = await load(S.NAKED_SUBSET);
    for (const [id, size] of [
      ['erase-zone', 2],
      ['erase', 2],
      ['shared-box', 2],
      ['triple-erase', 3],
      ['group-sizes', 4],
      ['in-short', 2],
    ] as const) {
      const key = isMove(lesson, id, S.NAKED_SUBSET);
      const { m = [] } = boardOf(lesson, byId(lesson, id));
      expect(key).toHaveLength(size);
      expect(values(key.reduce((x, i) => x | (m[i] ?? 0), 0))).toHaveLength(size);
    }
  });
  it('the words are true: six empty squares, two that match, no square with all three, a single left behind', async () => {
    const lesson = await load(S.NAKED_SUBSET);
    const { g, m = [] } = lesson;
    const column = byId(lesson, 'look-in-area').keep ?? [];
    expect(column).toEqual((units[9 + ((column[0] ?? 0) % 9)] ?? []).filter((i) => !g[i]));
    expect(column).toHaveLength(6);
    const pair = byId(lesson, 'group').open ?? [];
    expect(column.filter((i) => values(m[i] ?? 0).length === 2)).toEqual(pair);
    leavesSingle(lesson);
    const triple = byId(lesson, 'triple-count');
    expect(triple.open?.map((i) => values(triple.m?.[i] ?? 0))).toEqual([
      [3, 8],
      [4, 8],
      [3, 4],
    ]);
    expect(byId(lesson, 'tip').keep).toEqual(m.flatMap((x, i) => (values(x).length === 2 ? [i] : [])));
  });
});

describe('Hidden pairs, triples & quads', () => {
  it('each group’s numbers go nowhere else in its line, and it loses every other note', async () => {
    const lesson = await load(S.HIDDEN_SUBSET);
    for (const [id, line, nums] of [
      ['erase-zone', 'row', [2, 7]],
      ['erase', 'row', [2, 7]],
      ['in-short', 'row', [2, 7]],
      ['triple-erase', 'column', [3, 4, 7]],
      ['group-sizes', 'column', [4, 6, 7, 9]],
    ] as const) {
      const key = isMove(lesson, id, S.HIDDEN_SUBSET);
      const s = byId(lesson, id);
      const { g, m = [] } = boardOf(lesson, s);
      expect(key).toHaveLength(nums.length);
      const unit = units[line === 'row' ? Math.floor((key[0] ?? 0) / 9) : 9 + ((key[0] ?? 0) % 9)] ?? [];
      const places = unit.filter((i) => values(m[i] ?? 0).some((d) => (nums as readonly number[]).includes(d)));
      expect(places, id).toEqual(key);
      // the green notes are the group's numbers, all of them
      expect(ids(notePairs(s.hi, 0))).toEqual(
        ids(key.flatMap((i) => nums.filter((d) => (m[i] ?? 0) & bit(d)).map((d) => [i, d] as const))),
      );
      // and the squares shown are all the empty ones in the line
      expect(s.keep).toEqual(unit.filter((i) => !g[i]));
    }
  });
  it('2 and 7 each have the same two places; in the triple each square has two of the three numbers', async () => {
    const lesson = await load(S.HIDDEN_SUBSET);
    const { m = [] } = lesson;
    const row = byId(lesson, 'look-in-area').keep ?? [];
    for (const [id, d] of [
      ['group-digits', 2],
      ['second-digit', 7],
    ] as const)
      expect(row.filter((i) => (m[i] ?? 0) & bit(d))).toEqual(byId(lesson, id).open);
    for (const [, ds] of Object.entries(byId(lesson, 'triple-erase').hi ?? {})) expect(ds).toHaveLength(2);
  });
  it('erasing leaves an 8 with one place in the box, where it had two', async () => {
    const lesson = await load(S.HIDDEN_SUBSET);
    const s = byId(lesson, 'new-single');
    const at = s.open?.[0] ?? -1;
    const box = units.slice(18).find((u) => u.includes(at)) ?? [];
    const has8 = (m: readonly number[]) => box.filter((i) => (m[i] ?? 0) & bit(8));
    expect(has8(lesson.m ?? [])).toEqual([byId(lesson, 'erase').open?.[1], at]);
    const left = erased(lesson);
    expect(has8(left)).toEqual([at]);
    expect(values(left[at] ?? 0).length).toBeGreaterThan(1); // hidden, not naked
    // the pair is a naked pair now
    expect(byId(lesson, 'naked-group-connection').open?.map((i) => values(left[i] ?? 0))).toEqual([
      [2, 7],
      [2, 7],
    ]);
  });
});

describe.each([
  ['Pointing pairs & triples', S.POINTING, 'triple-erase'],
  ['Box/line reduction', S.BOXLINE, 'with-rows'],
] as const)('%s', (_, t, three) => {
  const boxOf = (i: number) => units.slice(18).find((u) => u.includes(i)) ?? [];
  const lines = (i: number) => units.slice(0, 18).filter((u) => u.includes(i));
  it('every place in the box (or line) is a pattern square, and it strikes what the engine erases', async () => {
    const lesson = await load(t);
    for (const [id, size] of [
      ['erase-zone', 2],
      ['erase', 2],
      ['in-short', 2],
      [three, 3],
    ] as const) {
      const key = isMove(lesson, id, t);
      expect(key).toHaveLength(size);
      const { m = [], n } = boardOf(lesson, byId(lesson, id));
      const box = boxOf(key[0] ?? -1);
      const line = lines(key[0] ?? -1).find((u) => key.every((i) => u.includes(i))) ?? [];
      const from = t === S.POINTING ? box : line;
      expect(from.filter((i) => (m[i] ?? 0) & bit(n))).toEqual(key);
    }
  });
  it('either place rules out the same three notes outside, and erasing them leaves a naked single', async () => {
    const lesson = await load(t);
    const cut = byId(lesson, 'erase').cut as readonly number[];
    const pair = byId(lesson, 'erase').open ?? [];
    expect(cut).toHaveLength(3);
    const { m = [], n = 0 } = lesson;
    for (const [id, at, other] of [
      ['position-0', pair[0], pair[1]],
      ['position-1', pair[1], pair[0]],
    ] as const) {
      const s = byId(lesson, id);
      expect(nums(s.put)).toEqual([[at, n]]);
      // "the other 5s there would have to go": all in the green row (or box). Which ones is the question later on, so
      // they aren't struck here
      const there = (s.keep ?? []).filter((i) => i !== at && (m[i] ?? 0) & bit(n));
      expect([...there].sort()).toEqual([...cut, other].sort());
      expect(there.every((i) => sees(i, at ?? -1))).toBe(true);
      expect(s.cut).toBeUndefined();
    }
    // so it's said, and struck, once the question has been asked
    expect(plain(byId(lesson, 'erase-zone').p)).toContain(`the same three ${String(n)}s have to go`);
    expect(byId(lesson, 'erase-zone').cut).toEqual(cut);
    expect(cut).toContain(Number(Object.keys(byId(lesson, 'contradiction').trial ?? {})[0]));
    leavesSingle(lesson);
  });
  it('the one that doesn’t count: its places are in more than one line (or box)', async () => {
    const lesson = await load(t);
    const s = byId(lesson, 'find-one');
    const left = erased(lesson);
    const at = s.beams?.[0]?.[0] ?? -1;
    const from = t === S.POINTING ? boxOf(at) : (units[9 + (at % 9)] ?? []);
    const places = from.filter((i) => (left[i] ?? 0) & bit(lesson.n ?? 0));
    expect(s.keep).toEqual(places);
    if (t === S.BOXLINE) expect(new Set(places.map(boxOf)).size).toBe(2);
    else
      for (const k of [(i: number) => Math.floor(i / 9), (i: number) => i % 9])
        expect(new Set(places.map(k)).size).toBeGreaterThan(1);
  });
});

/** What the engine finds with exactly these squares, and the squares it erases the number from. */
async function engineFinds(t: Technique, id: string, key: readonly number[], from: Technique = t) {
  const lesson = await load(from);
  const s = lesson.steps.find((x) => x.id === id);
  if (!s) throw new Error(id);
  const { g, m = [], n } = boardOf(lesson, s);
  const want = [...key].sort((a, b) => a - b).join();
  const move = findMoves(g, m, t).find((x) => [...x.key].sort((a, b) => a - b).join() === want);
  expect(move, id).toBeDefined();
  expect(move?.cut.every(([, d]) => d === n)).toBe(true);
  expect(
    notePairs(s.cut, n)
      .map(([i]) => i)
      .sort((a, b) => a - b),
    id,
  ).toEqual(move?.cut.map(([i]) => i));
}
const places = (g: readonly number[], u: readonly number[], n: number) => {
  const real = candidates(g);
  return u.filter((i) => (real[i] ?? 0) & bit(n));
};

describe.each([S.STRONG, S.SKYSCRAPER, S.KITE, S.ER])('Advanced lesson %i: its strong links', (t) => {
  it('every thick line joins the only two places its number has in a row, column or box', async () => {
    const lesson = await load(t);
    let lines = 0;
    for (const s of lesson.steps) {
      const { g, m, n } = boardOf(lesson, s);
      // the notes are all there, so what you count on the board is what counts
      expect(m).toEqual(candidates(g));
      for (const [a, b] of s.lines ?? []) {
        lines++;
        expect(
          units.some((u) => places(g, u, n).join() === [a, b].sort((x, y) => x - y).join()),
          `${s.id}: ${String(a)} to ${String(b)}`,
        ).toBe(true);
      }
    }
    expect(lines).toBeGreaterThan(0);
  });
  it('a square that’s pretended or said to be the number leaves what the words say', async () => {
    const lesson = await load(t);
    for (const s of lesson.steps.filter((x) => x.bad)) {
      // the numbers that break a rule are the last places left in their own strong links
      const { n } = boardOf(lesson, s);
      const gone = notePairs(s.cut, n).map(([i]) => i);
      for (const [i] of nums(s.bad))
        expect(s.lines?.some((l) => l.includes(i) && l.some((j) => gone.includes(j)))).toBe(true);
    }
  });
});

describe('Strong links', () => {
  it('the row has two places and three to rule out nothing with, and the tip shows every link there is', async () => {
    const lesson = await load(S.STRONG);
    const { g, n = 0 } = lesson;
    const step = (id: string) => lesson.steps.find((s) => s.id === id) ?? ({} as Partial<WatchStep>);
    const ends = step('two-ends').ring ?? [];
    const row = units.slice(0, 9).find((u) => u.includes(ends[0] ?? -1)) ?? [];
    expect(places(g, row, n)).toEqual(ends);
    // both ends pretend to be something they could be, and every other empty square in the row has its x
    const { trial, out } = step('neither-end');
    const real = candidates(g);
    expect(nums(trial).map(([i]) => i)).toEqual(ends);
    for (const [i, d] of nums(trial)) {
      expect(d).not.toBe(n);
      expect((real[i] ?? 0) & bit(d)).toBeTruthy();
    }
    expect([...(out ?? []), ...ends].sort((a, b) => a - b)).toEqual(row.filter((i) => !g[i]));
    // three places in a row
    const three = step('three-places').open ?? [];
    expect(three).toHaveLength(3);
    expect(places(g, units.find((u) => three.every((i) => u.includes(i))) ?? [], n)).toEqual(three);
    // "The 8 has five on this board"
    const all = new Set(
      units.flatMap((u) => {
        const at = places(g, u, n);
        return at.length === 2 ? [at.join()] : [];
      }),
    );
    expect(new Set(step('tip').lines?.map((l) => [...l].sort((a, b) => a - b).join()))).toEqual(all);
    expect(all.size).toBe(COUNT.five);
  });
  it('the two links it ends on really erase something, as the words promise', async () => {
    const lesson = await load(S.STRONG);
    const s = lesson.steps.find((x) => x.id === 'what-next');
    const key = [...(s?.ring ?? [])].sort((a, b) => a - b).join();
    const moves = [S.SKYSCRAPER, S.KITE].flatMap((t) => findMoves(lesson.g, lesson.m ?? [], t));
    expect(moves.some((x) => x.key.join() === key && x.cut.length)).toBe(true);
  });
});

describe('Skyscraper', () => {
  it('both boards hold the pattern the engine finds, with the same notes to erase', async () => {
    const lesson = await load(S.SKYSCRAPER);
    for (const id of ['erase-zone', 'with-rows', 'in-short']) {
      const s = lesson.steps.find((x) => x.id === id);
      const [floor, roof] = [s?.ring ?? [], s?.open ?? []];
      await engineFinds(S.SKYSCRAPER, id, [...floor, ...roof]);
      // the floor lines up and the roof doesn't
      expect(sees(floor[0] ?? -1, floor[1] ?? -1)).toBe(true);
      expect(sees(roof[0] ?? -1, roof[1] ?? -1)).toBe(false);
    }
    const { steps, n = 0 } = lesson;
    expect(notePairs(steps.find((s) => s.id === 'erase')?.cut, n)).toHaveLength(COUNT.three ?? 0);
  });
});

describe('Two-String Kite', () => {
  it('the engine finds it, the knot shares a box, and one square on the board sees both free ends', async () => {
    const lesson = await load(S.KITE);
    const s = lesson.steps.find((x) => x.id === 'erase-zone');
    const [knot, free] = [s?.ring ?? [], s?.open ?? []];
    await engineFinds(S.KITE, 'erase-zone', [...knot, ...free]);
    expect(units.slice(18).some((u) => knot.every((i) => u.includes(i)))).toBe(true);
    expect(sees(free[0] ?? -1, free[1] ?? -1)).toBe(false);
    const both = Array.from({ length: 81 }, (_, i) => i).filter((i) => free.every((f) => sees(i, f)));
    expect(both.filter((i) => !lesson.g[i])).toEqual(notePairs(s?.cut, 0).map(([i]) => i));
  });
});

describe('Empty Rectangle', () => {
  it('both boards hold the pattern the engine finds, with the same note to erase', async () => {
    const lesson = await load(S.ER);
    for (const id of ['erase-zone', 'link-in-column', 'in-short']) {
      const s = lesson.steps.find((x) => x.id === id);
      await engineFinds(S.ER, id, [...(s?.lit ?? []), ...(s?.ring ?? [])]);
    }
  });
  it('the box: three places in one row and one column, and four squares with none', async () => {
    const lesson = await load(S.ER);
    const { g, n = 0 } = lesson;
    const step = (id: string) => lesson.steps.find((s) => s.id === id) ?? ({} as Partial<WatchStep>);
    const at = step('box-notes').open ?? [];
    const box = units.slice(18).find((u) => u.includes(at[0] ?? -1)) ?? [];
    expect(places(g, box, n)).toEqual(at);
    // the row, the column and the rectangle: the rest of the box
    const inRow = step('box-row').open ?? [],
      inColumn = step('box-column').open ?? [];
    expect(new Set(inRow.map((i) => Math.floor(i / 9))).size).toBe(1);
    expect(new Set(inColumn.map((i) => i % 9)).size).toBe(1);
    expect([...new Set([...inRow, ...inColumn])].sort((a, b) => a - b)).toEqual(at);
    const [r, c] = [Math.floor((inRow[0] ?? 0) / 9), (inColumn[0] ?? 0) % 9];
    expect(step('empty-rectangle').lit).toEqual(box.filter((i) => Math.floor(i / 9) !== r && i % 9 !== c));
  });
  it('each way ends with a 5 that sees the square it erases', async () => {
    const lesson = await load(S.ER);
    const step = (id: string) => lesson.steps.find((s) => s.id === id) ?? ({} as Partial<WatchStep>);
    const target = step('erase').open?.[0] ?? -1;
    for (const id of ['near-end', 'far-end', 'sees-both', 'erase-zone']) {
      expect(step(id).open, id).toEqual([target]);
      if (id.endsWith('end')) expect(Object.values(step(id).eyes ?? {}), id).toEqual([target]);
    }
    // the ends are named by the columns they're in
    const [near = -1, far = -1] = step('strong-link').ring ?? [];
    expect(plain(step('near-and-far-ends').p ?? '')).toBe(
      `One end is in column ${String((near % 9) + 1)}, in line with the box. That’s the near end. The other one, in column ${String((far % 9) + 1)}, is the far end.`,
    );
  });
});

describe('X-Wing', () => {
  it('both boards hold the pattern the engine finds, with the same corners and the same notes to erase', async () => {
    const lesson = await load(S.XWING);
    for (const id of ['erase', 'with-rows']) {
      const s = lesson.steps.find((x) => x.id === id);
      if (!s) throw new Error(id);
      const { g, m, n } = boardOf(lesson, s);
      const key = [...(s.open ?? [])].sort((a, b) => a - b);
      const move = findMoves(g, m ?? [], S.XWING).find((x) => [...x.key].sort((a, b) => a - b).join() === key.join());
      expect(move, id).toBeDefined();
      expect(move?.cut.map(([i, d]) => `${String(i)}:${String(d)}`).sort()).toEqual(
        notePairs(s.cut, n)
          .map(([i, d]) => `${String(i)}:${String(d)}`)
          .sort(),
      );
    }
  });
});

describe('push to see', () => {
  it.each([
    ['X-Wing', S.XWING, 2],
    ['Strong links', S.STRONG, 1],
    ['Swordfish', S.SWORDFISH, 3],
  ] as const)('%s: the two ways are the only two, and what’s struck is ruled out', async (_, t, count) => {
    const lesson = await load(t);
    const steps = lesson.steps.filter((s) => s.push);
    expect(steps.slice(0, 2).map((s) => s.push?.way)).toEqual([0, 1]);
    for (const s of steps) {
      const { push } = s;
      if (!push) continue;
      const { g, n } = boardOf(lesson, s);
      expect(push.ends).toHaveLength(count);
      const squares = push.ends.flat();
      for (const end of push.ends) {
        // it's pushed straight along a line where its two squares are the only places left
        const line = units.slice(0, 18).find((u) => end.every((i) => u.includes(i))) ?? [];
        expect(places(g, line, n)).toEqual([...end].sort((a, b) => a - b));
      }
      for (const way of [0, 1] as const)
        for (const held of push.ends.keys()) {
          const { now, to, open, out } = pushed(push, way, held);
          expect([...now, ...to].sort()).toEqual([...squares].sort());
          expect(now.some((i) => now.some((j) => sees(i, j)))).toBe(false);
          // one in each row, either way
          const rows = (at: readonly number[]) => [...new Set(at.map((i) => Math.floor(i / 9)))].sort();
          expect(rows(now)).toHaveLength(count);
          expect(rows(now)).toEqual(rows(squares));
          for (const i of out) expect(now.some((j) => sees(i, j))).toBe(true);
          // pink is where the one you push can go; a lone number leaves a strike there
          expect([...open, ...out].sort()).toEqual([...to].sort());
          expect(open).toEqual(count > 1 ? [to[held]] : []);
        }
    }
  });
});

describe('your move', () => {
  const WITH = [
    S.HIDDEN_SINGLE,
    S.ELIM,
    S.NAKED_SUBSET,
    S.HIDDEN_SUBSET,
    S.POINTING,
    S.BOXLINE,
    S.XWING,
    S.SKYSCRAPER,
    S.KITE,
    S.COLORING,
    S.SWORDFISH,
    S.XYWING,
  ] as const;
  /** What rules a note out by being seen twice, read off the board's own marks: the two pink squares, the two green
   *  ones, or the two colors. */
  const pairOf = (t: Technique, s: WatchStep): (readonly number[])[] =>
    t === S.SKYSCRAPER || t === S.KITE
      ? (s.open ?? []).map((i) => [i])
      : t === S.XYWING
        ? (s.lit ?? []).map((i) => [i])
        : t === S.COLORING
          ? [s.markA ?? [], s.markB ?? []]
          : [];
  const yourMove = async (t: Technique) => {
    const lesson = await load(t);
    const at = lesson.steps.findIndex((s) => s.yours);
    const s = lesson.steps[at];
    if (!s?.yours) throw new Error('no step');
    const { g, m = [], n } = boardOf(lesson, s);
    return { lesson, at, s, yours: s.yours, g, m, n, answer: solutions(g, 1)[0] ?? [] };
  };
  /** The pattern's squares and what goes, as the solver finds them (elimination has no pattern: the new number's own). */
  const solved = async (t: Technique) => {
    const { lesson, s, g, m, n } = await yourMove(t);
    if (t === S.ELIM) {
      const at = nums(s.put)[0]?.[0] ?? -1;
      const old = m.flatMap((x, i) => (i !== at && x & bit(n) && sees(i, at) ? [[i, n] as const] : []));
      return { key: [at], cut: old, put: undefined };
    }
    // what the lesson itself erases, and the squares this step marks
    const want = notePairs(lesson.steps.find((x) => x.pop)?.cut, n);
    const marked = [...(s.open ?? []), ...(s.lit ?? []), ...(s.ring ?? []), ...(s.markA ?? []), ...(s.markB ?? [])];
    const move = findMoves(g, m, t).find((x) =>
      s.yours?.put === undefined
        ? ids(x.cut).join() === ids(want).join() && marked.every((i) => x.key.includes(i))
        : x.put?.[0] === s.yours.put,
    );
    if (!move) throw new Error('the solver has no such move');
    return move;
  };

  it('is one step, in these lessons, with a question that gives nothing away', async () => {
    for (const t of ORDER) {
      const lesson = await load(t);
      const yours = lesson.steps.filter((s) => s.yours);
      expect(yours, String(t)).toHaveLength((WITH as readonly number[]).includes(t) ? 1 : 0);
      for (const s of yours) {
        expect([s.id, s.h]).toEqual(['your-move', 'Your move']);
        expect([s.cut, s.out, s.gone, s.tap, s.alone]).toEqual([undefined, undefined, undefined, undefined, undefined]);
        // squares fade only for being outside the row, column or box in question
        const { g } = boardOf(lesson, s);
        if (s.keep) {
          const line = units.find((u) => s.keep?.every((i) => u.includes(i))) ?? [];
          expect(s.keep).toEqual(line.filter((i) => !g[i]));
        }
      }
    }
  });

  it.each(WITH)('lesson %i: the squares it asks for are the solver’s, and the lesson shows them later', async (t) => {
    const { lesson, at, s, yours, g, n, answer } = await yourMove(t);
    const move = await solved(t);
    const later = lesson.steps.slice(at + 1);
    if (yours.put !== undefined) {
      expect(move.put).toEqual([yours.put, n]);
      expect(answer[yours.put]).toBe(n);
      expect(yourSquares(lesson, s)).toEqual([yours.put]);
      expect(later.find((x) => x.drop !== undefined)?.drop).toBe(yours.put);
      return;
    }
    const before = lesson.steps.slice(0, at);
    const squares = yourSquares(lesson, s).sort((a, b) => a - b);
    if (yours.find) {
      // the pair: these numbers' only places in the green row, and nothing has pointed at it yet
      expect(squares).toEqual([...move.key].sort((a, b) => a - b));
      const pair = [2, 7];
      expect(notePairs(yours.find, n)).toEqual(squares.flatMap((i) => pair.map((d) => [i, d])));
      expect(squares.map((i) => answer[i]).sort()).toEqual(pair);
      const [from = -1, line] = s.beams?.[0] ?? [];
      expect(line).toBe('row');
      for (const d of pair) expect(places(g, units[Math.floor(from / 9)] ?? [], d)).toEqual(squares);
      expect(later[0]?.open).toEqual(squares);
      for (const x of before) for (const list of [x.open, x.lit, x.ring]) expect(list, x.id).toBeUndefined();
      return;
    }
    expect(ids(notePairs(yours.cut, n))).toEqual(ids(move.cut));
    for (const [i, d] of move.cut) expect(answer[i]).not.toBe(d);
    expect(squares).toEqual([...new Set(move.cut.map(([i]) => i))].sort((a, b) => a - b));
    // the very next step shows them, struck or (a lone one) pretended to be the number, and no step before has
    const shows = (x: WatchStep | undefined) => (x?.trial ? nums(x.trial) : notePairs(x?.cut, n));
    expect(ids(shows(later[0]))).toEqual(ids(move.cut));
    const all = ids(move.cut);
    for (const x of before) {
      const seen = ids(shows(x));
      expect(
        all.every((c) => seen.includes(c)),
        x.id,
      ).toBe(false);
      if (squares.length === 1) expect(x.open ?? [], x.id).not.toContain(squares[0]);
    }
  });

  it.each(WITH)('lesson %i: what each wrong square says is true of it', async (t) => {
    const { lesson, s, g, m, n } = await yourMove(t);
    const move = await solved(t);
    const asked = yourSquares(lesson, s);
    const cut = ids(move.cut);
    const pair = pairOf(t, s);
    const seen = (i: number) => pair.filter((js) => js.some((j) => sees(i, j))).length;
    const numbers = s.yours?.find ? [2, 7] : [n];
    const lines = units.filter((u, k) =>
      (s.beams ?? []).some(
        ([i, l]) => u.includes(i) && (k < 9 ? /^r(ow|rail)/ : k < 18 ? /^c(ol|rail)/ : /^box/).test(l),
      ),
    );
    const isTrue: Record<Reason, (i: number) => boolean> = {
      number: (i) => !!g[i],
      placed: (i) => s.put?.[i] === n,
      // in the pattern, and the solver takes nothing out of it
      pattern: (i) => move.key.includes(i) && !cut.some((x) => x.startsWith(`${String(i)}:`)),
      'no-note': (i) => !g[i] && !values(m[i] ?? 0).some((d) => numbers.includes(d)),
      one: (i) => seen(i) === 1,
      outside: (i) => (pair.length ? seen(i) === 0 : !lines.some((u) => u.includes(i))),
    };
    // every square that sees both and has the number is asked for, and no other
    if (pair.length)
      expect(m.flatMap((x, i) => (x & bit(n) && seen(i) === 2 && !move.key.includes(i) ? [i] : []))).toEqual(
        [...asked].sort((a, b) => a - b),
      );
    const said = new Map<Reason, string>();
    for (let i = 0; i < 81; i++) {
      const wrong = wrongTap(lesson, s, i);
      expect(wrong === null, String(i)).toBe(asked.includes(i));
      if (!wrong) continue;
      expect(isTrue[wrong.why](i), `${String(i)}: ${wrong.p}`).toBe(true);
      expect(said.get(wrong.why) ?? wrong.p).toBe(wrong.p); // one sentence for one reason
      said.set(wrong.why, wrong.p);
      const p = plain(wrong.p);
      // "its 4 can stay", "This 4 ... so it stays": there is one, and the solver leaves it
      for (const [, a, b] of p.matchAll(/\bits (\d) can stay|^This (\d) .*so it stays/g)) {
        expect(values(m[i] ?? 0), p).toContain(Number(a ?? b));
        expect(cut).not.toContain(`${String(i)}:${a ?? b ?? ''}`);
      }
      const none = /no (\d)(?: or (\d))? in its notes/.exec(p)?.slice(1) ?? [];
      for (const d of none) if (d) expect(values(m[i] ?? 0)).not.toContain(Number(d));
      // a square whose notes "can stay" has some
      if (/its notes can stay/.test(p)) expect(values(m[i] ?? 0).length).toBeGreaterThan(0);
      expect(p, 'a reason, not "try again"').not.toMatch(/try|again|wrong/i);
    }
  });

  it('the last line is true: what rules those squares out', async () => {
    const count = (list: readonly number[] | undefined, answer: readonly number[], n: number) =>
      list?.filter((i) => answer[i] === n).length;
    const sky = await yourMove(S.SKYSCRAPER);
    for (const i of yourSquares(sky.lesson, sky.s)) expect(sky.s.open?.every((j) => sees(i, j))).toBe(true);
    expect(count(sky.s.open, sky.answer, 4)).toBeGreaterThan(0);
    // one of the pattern's squares in every row is the number
    for (const t of [S.XWING, S.SWORDFISH]) {
      const { s, answer, n } = await yourMove(t);
      for (const [from] of s.beams ?? []) {
        const row = s.open?.filter((i) => Math.floor(i / 9) === Math.floor(from / 9)) ?? [];
        expect(row).toHaveLength(2);
        expect(count(row, answer, n)).toBe(1);
      }
    }
    // "one pattern square is 5"; "at least one of those is 6"; "one of them is always 6"
    for (const t of [S.POINTING, S.BOXLINE, S.KITE, S.XYWING]) {
      const { s, answer, n } = await yourMove(t);
      const two = t === S.XYWING ? s.lit : s.open;
      expect(two).toHaveLength(2);
      if (t === S.POINTING || t === S.BOXLINE) expect(count(two, answer, n)).toBe(1);
      else expect(count(two, answer, n)).toBeGreaterThan(0);
    }
    // whichever number the pivot is, one wing is left with the 6
    const wing = await yourMove(S.XYWING);
    for (const d of values(wing.m[wing.s.ring?.[0] ?? -1] ?? 0))
      expect(wing.s.lit?.filter((i) => values((wing.m[i] ?? 0) & ~bit(d)).join() === '6')).toHaveLength(1);
    // "one of them is all 9s"
    const color = await yourMove(S.COLORING);
    const nines = [color.s.markA, color.s.markB].map((c) => (count(c, color.answer, 9) ?? 0) / (c?.length ?? 1));
    expect(nines.sort()).toEqual([0, 1]);
    // "which other square sees both", "it sees both": of the empty ones, there's just the one besides the pivot
    for (const t of [S.KITE, S.XYWING]) {
      const { lesson, s, g } = await yourMove(t);
      const both = g.flatMap((d, i) => (!d && pairOf(t, s).every((js) => js.some((j) => sees(i, j))) ? [i] : []));
      expect(both.filter((i) => t === S.KITE || !s.ring?.includes(i))).toEqual(yourSquares(lesson, s));
    }
    // "no other square in the row can be 2 or 7"
    const hidden2 = await yourMove(S.HIDDEN_SUBSET);
    for (const i of hidden2.s.keep ?? [])
      expect(values(hidden2.m[i] ?? 0).some((d) => d === 2 || d === 7)).toBe(
        yourSquares(hidden2.lesson, hidden2.s).includes(i),
      );
    const pair = await yourMove(S.NAKED_SUBSET);
    expect(pair.s.open?.map((i) => pair.answer[i]).sort()).toEqual([2, 9]);
    const elim = await yourMove(S.ELIM);
    expect(yourSquares(elim.lesson, elim.s)).toHaveLength(COUNT.five ?? 0);
    // "the only one of the four with a 3 in its notes"
    const hidden = await yourMove(S.HIDDEN_SINGLE);
    expect(hidden.s.open).toHaveLength(COUNT.four ?? 0);
    expect(hidden.s.open?.filter((i) => values(hidden.m[i] ?? 0).includes(3))).toEqual([hidden.yours.put]);
  });

  it('strikes what’s been tapped, keeps it after a wrong tap, and is done in any order', async () => {
    const { lesson, s, n } = await yourMove(S.NAKED_SUBSET);
    const [a = -1, ...rest] = yourSquares(lesson, s).reverse();
    const start = yourStep(lesson, s, { did: [], no: -1 });
    expect(start).toEqual({ step: s, over: false });
    const one = yourStep(lesson, s, { did: [a], no: -1 });
    expect(one.over).toBe(false);
    expect(one.step.p).toBe(s.p);
    expect(notePairs(one.step.cut, n).map(([i]) => i)).toEqual([a]);
    const wrong = yourStep(lesson, s, { did: [a], no: s.open?.[0] ?? -1 });
    expect(wrong.step.p).toContain('keeps its 2 and 9');
    expect(wrong.step.cut).toEqual(one.step.cut);
    const all = yourStep(lesson, s, { did: [a, ...rest], no: -1 });
    expect(all.over).toBe(true);
    expect(all.step.h).toBe('Right.');
    expect(ids(notePairs(all.step.cut, n))).toEqual(ids(notePairs(s.yours?.cut, n)));
  });

  it('finding a pair lights each square as it’s tapped, and strikes nothing', async () => {
    const { lesson, s } = await yourMove(S.HIDDEN_SUBSET);
    const [a = -1, b = -1] = yourSquares(lesson, s);
    const one = yourStep(lesson, s, { did: [b], no: a + 1 });
    expect([one.over, one.step.open, one.step.hi, one.step.cut]).toEqual([false, [b], { [b]: [2, 7] }, undefined]);
    const all = yourStep(lesson, s, { did: [b, a], no: -1 });
    expect([all.over, all.step.h, all.step.cut]).toEqual([true, 'Right.', undefined]);
    expect(all.step.hi).toEqual({ [a]: [2, 7], [b]: [2, 7] });
  });

  it.each(WITH)('lesson %i: someone halfway through opens at the step they left, wherever it is now', async (t) => {
    const { lesson, at } = await yourMove(t);
    for (const [k, s] of lesson.steps.entries()) {
      // the place as it was saved before this step was added: every one after it was a step sooner
      const old = k > at ? k - 1 : k;
      const saved = { watchStep: s.id, ...(old ? { watchFrame: old } : {}) };
      expect(placeInLesson(t, lesson, saved), s.id).toBe(k);
      // and Watch done, reading it again: the same, but the end starts over
      expect(placeInLesson(t, lesson, { ...saved, learned: true }), s.id).toBe(k === lesson.steps.length - 1 ? 0 : k);
    }
  });
});

describe('where someone left off', () => {
  const at = async (t: Technique, saved: Parameters<typeof placeInLesson>[2]) => {
    const lesson = await load(t);
    return lesson.steps[placeInLesson(t, lesson, saved)]?.id;
  };
  it('a save from the old X-Wing opens on the step that teaches the same idea', async () => {
    const was: [string, string][] = [
      ['base-lines', 'base-lines'],
      ['crossing-lines', 'crossing-lines'],
      ['first-filling', 'each-base-needs-digit'],
      ['second-filling', 'each-base-needs-digit'],
      ['crossing-lines-fill', 'no-shared-row'],
      ['contradiction', 'contradiction'],
      ['erase', 'erase'],
      ['strong-links-connection', 'strong-links-connection'],
    ];
    for (const [old, now] of was) expect(await at(S.XWING, { watchStep: old, watchFrame: 3 }), old).toBe(now);
  });
  it('someone who stopped on Empty Rectangle’s second proof opens the step that says it can’t be 5', async () => {
    for (const saved of [
      { watchStep: 'contradiction', watchFrame: 12 },
      { watchStep: 'breaks-a-rule', watchFrame: 13 },
      { watchFrame: 13 }, // the old lesson, before steps had names
    ])
      expect(await at(S.ER, saved)).toBe('sees-both');
  });
  it('every step of the shipped lessons, and of the ones before those, has a place', async () => {
    const old = {
      [S.SCAN]:
        'area-rule find-digit blocker-0 blocker-1 only-square place turned-board turned-blockers turned-place tip in-short',
      [S.XWING]:
        'one-digit base-lines pattern-squares crossing-lines first-filling second-filling notes-back each-base-needs-digit crossing-lines-fill contradiction erase-zone erase look-alike strong-links-connection turned-board tip in-short',
      [S.ELIM]: 'digit-lands affected-areas stale-notes erase other-digits-stay tip in-short',
      [S.NAKED_SINGLE]: 'look-in-area one-note blockers only-digit place look-alike tip in-short',
      [S.HIDDEN_SINGLE]:
        'vs-scanning one-digit find-digit blocker-0 blocker-1 only-square notes-back no-other-square place hidden-single-in-box place-in-box tip in-short',
      [S.CORNER]:
        'find-digit blockers remaining-squares write-marks digit-lands erase-marks place look-alike corner-marks-in-line pointing-preview tip in-short',
      [S.CENTER]:
        'target-square check-areas remaining-digits write-marks digits-land erase-marks place look-alike matching-center-marks naked-pair-preview tip in-short',
      [S.NAKED_SUBSET]:
        'look-in-area group first-filling second-filling digits-fill-group contradiction erase-zone erase group-sizes group-example-3 naked-single-connection center-marks-connection turned-board tip in-short',
      [S.HIDDEN_SUBSET]:
        'look-in-area group-digits group first-filling second-filling notes-back no-room-in-group contradiction erase-zone erase group-sizes group-example-3 naked-group-connection look-alike turned-board tip in-short',
      [S.POINTING]:
        'one-digit start-area second-area pattern-squares position-0 position-1 notes-back digit-in-intersection contradiction erase-zone erase corner-marks-connection look-alike turned-board tip in-short',
      [S.BOXLINE]:
        'one-digit start-area second-area pattern-squares position-0 position-1 notes-back digit-in-intersection contradiction erase-zone erase pointing-connection look-alike turned-board tip in-short',
      [S.NOTES]: 'all-digits check-row check-column check-box remaining-notes placed-digits-only tip in-short',
      [S.STRONG]:
        'one-digit pick-area count-notes two-ends notes-back join-ends first-end second-end neither-end one-end what-next strong-link-in-box tip in-short',
      [S.SKYSCRAPER]:
        'one-digit candidate-places walls floor roof notes-back floor-shares-line first-floor-digit second-floor-case roof-has-digit contradiction erase-zone erase x-wing-connection turned-board tip in-short',
      [S.KITE]:
        'one-digit candidate-places two-strings knot free-ends notes-back knot-shares-box first-knot-digit second-knot-case free-end-has-digit contradiction erase-zone erase look-alike skyscraper-connection turned-board tip in-short',
      [S.ER]:
        'one-digit box-notes row-and-column empty-rectangle box-row box-column other-line strong-link near-and-far-ends near-end far-end sees-both notes-back contradiction erase-zone erase look-alike pointing-connection turned-board tip in-short',
      [S.SWORDFISH]:
        'one-digit base-lines pattern-squares crossing-lines first-filling second-filling each-base-needs-digit crossing-lines-fill contradiction erase-zone erase x-wing-connection tip in-short',
      [S.XYWING]:
        'pivot wings first-pivot-digit second-pivot-digit wing-has-digit contradiction erase-zone erase tip in-short',
      [S.XYZWING]:
        'pivot wings shared-digit first-pivot-digit second-pivot-digit third-pivot-digit one-of-three-has-digit xy-wing-connection pivot-must-see contradiction erase-zone erase tip in-short',
      [S.WWING]:
        'wings separate-wings strong-link wings-see-ends first-link-end second-link-end wing-has-digit contradiction erase-zone erase xy-wing-connection tip in-short',
      [S.TOGETHER]:
        'partial-puzzle try-patterns try-pointing try-nakedsubset try-xwing move-area pivot wings first-pivot-digit second-pivot-digit erase-zone erase return-to-singles tip in-short',
      [S.COLORING]:
        'one-digit linked-squares start-color color-link-0 color-link-1 color-link-2 color-link-3 color-link-4 color-link-5 coloring-complete blue-is-true orange-is-true one-color-true contradiction erase-zone erase wrap-rule tip in-short',
    };
    for (const [t, ids] of Object.entries(old)) {
      const { steps } = await load(Number(t) as Technique);
      for (const id of ids.split(' '))
        expect(
          steps.some((s) => s.id === id || s.was?.includes(id)),
          id,
        ).toBe(true);
    }
  });
  it('a save with only a number means the step that had it then', async () => {
    expect(await at(S.XWING, { watchFrame: 4 })).toBe('each-base-needs-digit'); // first-filling
    expect(await at(S.XWING, { watchFrame: 9 })).toBe('contradiction');
    expect(await at(S.SCAN, { watchFrame: 6 })).toBe('turned-board');
  });
  it('a lesson watched to the end starts over; one never opened starts at the start', async () => {
    expect(await at(S.XWING, { watchStep: 'in-short', watchFrame: 13, learned: true })).toBe('one-digit');
    expect(await at(S.XWING, { watchStep: 'erase', watchFrame: 11, learned: true })).toBe('erase');
    expect(await at(S.XWING, { watchFrame: 999, learned: true })).toBe('one-digit');
    expect(await at(S.XWING, {})).toBe('one-digit');
    expect(await at(S.XWING, { watchStep: 'no-such-step' })).toBe('one-digit');
  });
  it('corner and center notes are never mentioned to someone who hasn’t watched that lesson', async () => {
    for (const t of ORDER) {
      if (t === S.CORNER || t === S.CENTER) continue;
      const { steps } = lessonFor(await load(t), { corner: false, center: false });
      for (const s of steps)
        expect(s.h + ' ' + plain(s.p), `${String(t)} ${s.id}`).not.toMatch(/(corner|center) note/i);
    }
  });
  it('a step about an optional lesson shows only once that one is watched', async () => {
    const base = await load(S.SCAN);
    const [a, b, ...rest] = base.steps;
    if (!a || !b) throw new Error('steps');
    const lesson: StepLesson = { ...base, steps: [a, { ...b, after: 'center' }, ...rest] };
    expect(lessonFor(lesson, { corner: true, center: false }).steps).toHaveLength(base.steps.length - 1);
    expect(lessonFor(lesson, { corner: false, center: true }).steps).toHaveLength(base.steps.length);
  });
  it('someone who stopped on a step that’s left out opens the one before it', async () => {
    for (const [t, id] of [
      [S.NAKED_SUBSET, 'center-marks-connection'],
      [S.POINTING, 'corner-marks-connection'],
    ] as const) {
      const lesson = await load(t);
      const k = lesson.steps.findIndex((s) => s.id === id || s.was?.includes(id));
      expect(lesson.steps[k]?.after, id).toBeDefined();
      const shown = lessonFor(lesson, { corner: false, center: false });
      const open = placeInLesson(t, shown, { watchStep: id, watchFrame: 2 });
      expect(shown.steps[open]?.id).toBe(lesson.steps[k - 1]?.id);
    }
  });
});

describe('Simple Coloring', () => {
  it('both boards: the chain the engine finds, a circle at one end of every link and a diamond at the other', async () => {
    const lesson = await load(S.COLORING);
    for (const id of [
      'linked-squares',
      'coloring-complete',
      'wrap-rule',
      'two-in-a-row',
      'color-cant-be-right',
      'tip',
      'in-short',
    ]) {
      const s = byId(lesson, id);
      const { g, m = [], n } = boardOf(lesson, s);
      expect(m).toEqual(candidates(g));
      const squares = [...(s.lines ?? []).flat()];
      const chain = colourChains(g, m, n).find((c) => c.cells.includes(squares[0] ?? -1));
      const line = (l: readonly number[]) =>
        l
          .slice(0, 2)
          .sort((a, b) => a - b)
          .join();
      expect(new Set(s.lines?.map(line)), id).toEqual(new Set(chain?.links.map(line)));
      if (!s.markA) continue;
      const sides = [s.markA, s.markB ?? []].map((x) => [...x].sort((a, b) => a - b).join());
      expect(sides.sort(), id).toEqual(chain?.sides.map((x) => [...x].sort((a, b) => a - b).join()).sort());
    }
  });
  it('the coloring grows by one square and one link a step, from a square that has its color', async () => {
    const { steps } = await load(S.COLORING);
    const grow = steps.filter((s) => /^(start-color|color-link-\d)$/.test(s.id));
    expect(grow).toHaveLength(7);
    for (const [k, s] of grow.entries()) {
      const now = [...(s.markA ?? []), ...(s.markB ?? [])];
      expect(now).toHaveLength(k + 1);
      expect(s.lines).toHaveLength(k);
      if (!k) continue;
      const before = [...(grow[k - 1]?.markA ?? []), ...(grow[k - 1]?.markB ?? [])];
      const ends = s.lines?.at(-1) ?? [];
      const fresh = now.filter((i) => !before.includes(i));
      expect(ends.filter((i) => before.includes(i))).toHaveLength(1);
      expect(ends).toContain(fresh[0]);
      // the words name the color it gets
      expect(s.p).toContain(s.markA?.includes(fresh[0] ?? -1) ? '{circle|green circle}' : '{diamond|pink diamond}');
    }
  });
  it('one color is all 9s and the other has none, so the square that sees both loses its 9', async () => {
    const lesson = await load(S.COLORING);
    const answer = solutions(lesson.g, 1)[0] ?? [];
    const { markA = [], markB = [], cut } = byId(lesson, 'erase');
    const [right, wrong] = answer[markA[0] ?? -1] === 9 ? [markA, markB] : [markB, markA];
    for (const i of right) expect(answer[i]).toBe(9);
    for (const i of wrong) expect(answer[i]).not.toBe(9);
    const [move] = movesFor(lesson.g, lesson.m ?? [], S.COLORING).filter((x) => x.key.includes(markA[0] ?? -1));
    expect(ids(notePairs(cut, 9))).toEqual(ids(move?.cut ?? []));
    // the two it sees are the ones that fade when it's pretended to be 9
    const off = byId(lesson, 'contradiction').off ?? [];
    const both = Number(Object.keys(byId(lesson, 'contradiction').trial ?? {})[0]);
    expect(notePairs(cut, 9).map(([i]) => i)).toEqual([both]);
    expect([...markA, ...markB].filter((i) => sees(i, both)).sort()).toEqual([...off].sort());
  });
  it('the other rule: two of the three circles share the green row, and every circle loses its number', async () => {
    const lesson = await load(S.COLORING);
    const s = byId(lesson, 'color-cant-be-right');
    expect(byId(lesson, 'two-in-a-row').beams).toEqual(s.beams);
    const { g, m = [], n } = boardOf(lesson, s);
    const row = units[Math.floor((s.beams?.[0]?.[0] ?? 0) / 9)] ?? [];
    expect(s.markA?.filter((i) => row.includes(i))).toHaveLength(2);
    expect(s.markB?.some((i) => row.includes(i))).toBe(false);
    expect(s.cut).toEqual(s.markA);
    expect(s.cut).toHaveLength(3); // "all three circles"
    expect(findMoves(g, m, S.COLORING).some((x) => ids(x.cut).join() === ids(notePairs(s.cut, n)).join())).toBe(true);
    // and every diamond is one
    const answer = solutions(g, 1)[0] ?? [];
    for (const i of s.markB ?? []) expect(answer[i]).toBe(n);
  });
});

/** An outlined pivot with `size` notes and two green wings it sees, each with two notes: together the pivot's numbers and
 *  the one that goes, which both wings have. */
function isWing(lesson: StepLesson, s: WatchStep, size: 2 | 3) {
  const { m = [], n } = boardOf(lesson, s);
  const [pivot = -1] = s.ring ?? [];
  const [a = 0, b = 0] = (s.lit ?? []).map((i) => m[i] ?? 0);
  expect(s.lit?.every((i) => sees(i, pivot))).toBe(true);
  expect(values(m[pivot] ?? 0)).toHaveLength(size);
  for (const w of [a, b]) expect(values(w)).toHaveLength(2);
  expect(values(a & b)).toEqual([n]);
  const all = values(a | b);
  expect(values(m[pivot] ?? 0)).toEqual(size === 3 ? all : all.filter((d) => d !== n));
}

describe('Swordfish', () => {
  it('both boards hold the pattern the engine finds, three base lines and three crossing ones', async () => {
    const lesson = await load(S.SWORDFISH);
    for (const [id, base, cross] of [
      ['erase', 'col', 'row'],
      ['with-rows', 'row', 'col'],
    ] as const) {
      const s = byId(lesson, id);
      await engineFinds(S.SWORDFISH, id, s.open ?? []);
      const { g, m, n } = boardOf(lesson, s);
      expect(m).toEqual(candidates(g));
      const line = (kind: string, i: number) => (kind === 'row' ? Math.floor(i / 9) : i % 9);
      const [bases, crosses] = [base, cross].map((k) => [...new Set(s.open?.map((i) => line(k, i)))]);
      expect(bases).toHaveLength(3);
      expect(crosses).toHaveLength(3);
      // every place left in a base line is a pattern square, and everything else in the crossing lines is struck
      for (const b of bases ?? [])
        for (const i of places(g, units[b + (base === 'row' ? 0 : 9)] ?? [], n)) expect(s.open).toContain(i);
      const rest = (crosses ?? []).flatMap((c) => places(g, units[c + (cross === 'row' ? 0 : 9)] ?? [], n));
      expect(ids(notePairs(s.cut, n))).toEqual(
        ids(rest.filter((i) => !s.open?.includes(i)).map((i) => [i, n] as const)),
      );
    }
    expect(byId(lesson, 'pattern-squares').open).toHaveLength(6);
    expect(notePairs(byId(lesson, 'erase').cut, 7)).toHaveLength(4);
  });
  it('the two ways are the only two, with one 7 in each base column and each row', async () => {
    const lesson = await load(S.SWORDFISH);
    const six = byId(lesson, 'pattern-squares').open ?? [];
    const ways: string[] = [];
    for (const a of six)
      for (const b of six)
        for (const c of six)
          if (a < b && b < c && !sees(a, b) && !sees(b, c) && !sees(a, c)) ways.push([a, b, c].join());
    const drawn = ['first-filling', 'second-filling'].map((id) =>
      [...shown(lesson, byId(lesson, id)).put]
        .map(([i]) => i)
        .sort((a, b) => a - b)
        .join(),
    );
    expect(ways.sort()).toEqual(drawn.sort());
  });
  it('pretending: two columns have the one place that’s shown, and the third has none', async () => {
    const lesson = await load(S.SWORDFISH);
    const { g, n = 0 } = lesson;
    const board = [...g];
    for (const [i, d] of nums(byId(lesson, 'contradiction').trial)) board[i] = d;
    const forced = nums(byId(lesson, 'one-place-each').put).map(([i]) => i);
    for (const i of forced) expect(places(board, units[9 + (i % 9)] ?? [], n)).toEqual([i]);
    for (const i of forced) board[i] = n;
    expect(places(board, units[10] ?? [], n)).toEqual([]); // column 2
  });
  it('the row with three places has three, and the other two have two', async () => {
    const lesson = await load(S.SWORDFISH);
    const s = byId(lesson, 'three-places');
    const count = [1, 4, 7].map((r) => places(boardOf(lesson, s).g, units[r] ?? [], 9).length);
    expect(count).toEqual([3, 2, 2]);
  });
});

describe('XY-Wing', () => {
  it('both boards hold the pattern the engine finds, with the notes it erases', async () => {
    const lesson = await load(S.XYWING);
    for (const id of ['erase-zone', 'erase', 'wing-in-box', 'in-short']) {
      const s = byId(lesson, id);
      await engineFinds(S.XYWING, id, [...(s.ring ?? []), ...(s.lit ?? [])]);
      isWing(lesson, s, 2);
    }
    expect(notePairs(byId(lesson, 'wing-in-box').cut, 4)).toHaveLength(3); // "three 4s go"
  });
  it('one wing isn’t enough: the square it shows sees one, has a 6, and keeps it', async () => {
    const lesson = await load(S.XYWING);
    const { lit = [], open: [i = -1] = [] } = byId(lesson, 'one-wing');
    expect(lit.filter((w) => sees(w, i))).toHaveLength(1);
    expect((lesson.m?.[i] ?? 0) & bit(6)).toBeTruthy();
    expect(byId(lesson, 'one-wing').cut).toBeUndefined();
  });
  it('the erased note leaves a naked single', async () => {
    leavesSingle(await load(S.XYWING));
  });
});

describe('XYZ-Wing', () => {
  it('both boards hold the pattern the engine finds, with the notes it erases', async () => {
    const lesson = await load(S.XYZWING);
    for (const id of ['erase-zone', 'erase', 'wing-in-column', 'in-short']) {
      const s = byId(lesson, id);
      await engineFinds(S.XYZWING, id, [...(s.ring ?? []), ...(s.lit ?? [])]);
      isWing(lesson, s, 3);
      // "One wing is always in the pivot's own box"
      const box = units.slice(18).find((u) => u.includes(s.ring?.[0] ?? -1)) ?? [];
      expect(s.lit?.filter((i) => box.includes(i))).toHaveLength(1);
    }
  });
  it('the square that sees both wings but not the pivot keeps its note', async () => {
    const lesson = await load(S.XYZWING);
    const { lit = [], ring: [pivot = -1] = [], open: [i = -1] = [], cut } = byId(lesson, 'pivot-must-see');
    expect(lit.every((w) => sees(w, i))).toBe(true);
    expect(sees(pivot, i)).toBe(false);
    expect((lesson.m?.[i] ?? 0) & bit(4)).toBeTruthy();
    expect(cut).toBeUndefined();
  });
  it('the erased note leaves a naked single', async () => {
    leavesSingle(await load(S.XYZWING));
  });
});

describe('W-Wing', () => {
  it('both boards hold the pattern the engine finds, tied by the strong link that’s drawn', async () => {
    const lesson = await load(S.WWING);
    for (const id of ['erase-zone', 'erase', 'link-in-row', 'in-short']) {
      const s = byId(lesson, id);
      const [ring = [], lit = []] = [s.ring, s.lit];
      await engineFinds(S.WWING, id, [...ring, ...lit]);
      const { m = [], n } = boardOf(lesson, s);
      const tied = s.hn ?? 0;
      for (const w of lit) expect(values(m[w] ?? 0)).toEqual([n, tied].sort((a, b) => a - b));
      expect(sees(lit[0] ?? -1, lit[1] ?? -1)).toBe(false);
      for (const [k, end] of ring.entries())
        expect(sees(end, lit[id === 'link-in-row' ? 1 - k : k] ?? -1), id).toBe(true);
      const link = units.filter((u) => ring.every((i) => u.includes(i)));
      expect(link.some((u) => u.filter((i) => (m[i] ?? 0) & bit(tied)).join() === ring.join())).toBe(true);
    }
  });
});

describe('Putting it together', () => {
  it('no singles are left, and the XY-Wing is the only move on the board', async () => {
    const lesson = await load(S.TOGETHER);
    const { g, m = [] } = lesson;
    expect(m).toEqual(candidates(g));
    for (const t of ORDER)
      if (![S.SCAN, S.NOTES, S.ELIM, S.CORNER, S.CENTER, S.STRONG, S.TOGETHER].some((x) => x === t))
        expect(findMoves(g, m, t), String(t)).toHaveLength(t === S.XYWING ? 1 : 0);
    const s = byId(lesson, 'erase');
    await engineFinds(S.XYWING, 'erase', [...(s.ring ?? []), ...(s.lit ?? [])], S.TOGETHER);
    isWing(lesson, s, 2);
  });
  it('the three look-alikes are real patterns with nothing to erase', async () => {
    const lesson = await load(S.TOGETHER);
    const { g, m = [] } = lesson;
    const at = (id: string) => byId(lesson, id).open ?? [];
    const elsewhere = (squares: readonly number[], d: number, us: readonly (readonly number[])[]) =>
      us.flatMap((u) => places(g, u, d)).filter((i) => !squares.includes(i));
    const ones = at('try-pointing');
    const box = units.slice(18).find((u) => u.includes(ones[0] ?? -1)) ?? [];
    expect(places(g, box, 1)).toEqual(ones);
    expect(elsewhere(ones, 1, [units[6] ?? []])).toEqual([]);
    const pair = at('try-nakedsubset');
    const both = units.filter((u) => pair.every((i) => u.includes(i)));
    expect(both).toHaveLength(2);
    for (const i of pair) expect(values(m[i] ?? 0)).toEqual([7, 9]);
    for (const d of [7, 9]) expect(elsewhere(pair, d, both)).toEqual([]);
    const corners = at('try-xwing');
    for (const r of [6, 7]) expect(places(g, units[r] ?? [], 2).every((i) => corners.includes(i))).toBe(true);
    expect(elsewhere(corners, 2, [units[11] ?? [], units[16] ?? []])).toEqual([]);
  });
  it('the 5 is a naked single, it leaves the 7, and singles finish the puzzle', async () => {
    const lesson = await load(S.TOGETHER);
    const s = byId(lesson, 'next-single');
    const board = [...lesson.g];
    const { g, m = [] } = lesson;
    const left = m.map((x, i) => notePairs(s.gone, 0).reduce((y, [j, d]) => (i === j ? y & ~bit(d) : y), x));
    const at = s.open?.[0] ?? -1;
    expect(values(left[at] ?? 0)).toEqual([7]);
    for (const [i, d] of nums(s.put)) {
      expect(values(left[i] ?? 0)).toEqual([d]);
      board[i] = d;
      // the notes taken away are the ones the 5 sees, and no others
      const seen = m.flatMap((x, j) => (sees(i, j) && x & bit(d) ? [j] : []));
      expect(
        notePairs(s.gone, 0)
          .filter(([, x]) => x === d)
          .map(([j]) => j),
      ).toEqual(seen);
    }
    for (let k = 0; k < 81; k++) {
      const now = candidates(board);
      const [one] = [S.NAKED_SINGLE, S.HIDDEN_SINGLE].flatMap((t) => findMoves(board, now, t)).map((x) => x.put);
      if (!one) break;
      board[one[0]] = one[1];
    }
    expect(board).toEqual(solutions(g, 1)[0]);
  });
});
