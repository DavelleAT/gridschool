// A replay: one step of a puzzle's route, played on the board. First the pattern, then each way it can go, with its
// numbers looking at the square that loses a note, then the note is struck, then the number that lets in. Then it rests.
/* eslint-disable @typescript-eslint/no-non-null-assertion -- Steps and beats are made here, from the solver's moves. */
import { useEffect, useMemo, useState } from 'react';
import { bit, values as digitsOf } from '../../engine';
import { list } from '../../engine/words';
import type { BoardProps } from '../../ui/board/Board';
import { beamTo, colOf, rowOf, type Beam, type CellMark, type NoteMark } from '../../ui/board/boardLogic';
import { lookers, oneNumber, places, shapeOf, singleView, waysToShow, type Route, type Step } from './route';

export type Beat = { at: 'set' } | { at: 'way'; i: number } | { at: 'cut' } | { at: 'open' };
export function beatsOf(r: Route, s: Step): Beat[] {
  if (places(s)) return [{ at: 'set' }, { at: 'open' }];
  return [
    { at: 'set' },
    ...waysToShow(s).map((_, i): Beat => ({ at: 'way', i })),
    { at: 'cut' },
    ...(r.steps[s.k + 1]?.mv.put ? [{ at: 'open' } as const] : []),
  ];
}
/** How long each is up, in ms; the last one stays. */
const WAIT_MS = 450,
  SINGLE_MS = 1900,
  HOLD_MS = { set: 1500, way: 1750, cut: 1900, open: 0 };

export interface ReplayView extends Pick<BoardProps, 'given' | 'notes' | 'bigNotes' | 'awake' | 'beams' | 'flash'> {
  values: number[];
  marks: Partial<Record<number, CellMark[]>>;
  noteMarks: Partial<Record<number, Partial<Record<number, NoteMark>>>>;
  says: Partial<Record<number, string>>;
  /** the pattern's shape, drawn over the board */
  lines: [number, number][];
}
const start = (r: Route, values: readonly number[]): ReplayView => ({
  values: [...values],
  given: r.given.map(Boolean),
  marks: {},
  noteMarks: {},
  says: {},
  beams: [],
  awake: [],
  flash: null,
  lines: [],
});
/** The numbers a step isn't about step back. */
function quiet(v: ReplayView): ReplayView {
  v.values.forEach((d, i) => {
    if (d) v.marks[i] ??= ['quiet'];
  });
  return v;
}
/** A number goes in. */
function putIn(v: ReplayView, [cell, n]: readonly [number, number], id: number): ReplayView {
  v.values[cell] = n;
  v.marks[cell] = ['proof'];
  v.says[cell] = 'goes in';
  v.flash = { cell, kind: 'pop', id };
  return quiet(v);
}

/** The board at one beat of a step; before the first one, just the numbers that were in. */
export function viewOf(r: Route, s: Step, beat: Beat | null): ReplayView {
  const v = start(r, s.b);
  if (!beat) return v;
  const { mv, f, m } = s;
  if (mv.put) {
    const { awake, beams } = singleView(s);
    v.awake = awake;
    v.beams = beams;
    for (const a of awake) {
      v.marks[a.cell] = ['proof'];
      v.says[a.cell] = 'key number';
    }
    if (beat.at === 'open') return putIn(v, mv.put, s.k + 1);
    v.marks[mv.put[0]] = ['alone'];
    v.says[mv.put[0]] = 'the square to fill';
    return quiet(v);
  }
  if (beat.at === 'open') return putIn(v, r.steps[s.k + 1]!.mv.put!, s.k + 2);

  const n = oneNumber(s),
    cuts = new Set(mv.cut.map((c) => c[0])),
    pattern = new Set(mv.key),
    way = beat.at === 'way' ? waysToShow(s)[beat.i]! : [],
    inWay = new Set(way.map((w) => w[0]));
  // about one number: only its notes, large. Else the notes of the pattern and of the squares that lose one
  if (n) v.bigNotes = true;
  v.notes = m.map((x, i) =>
    n ? (!s.b[i] && x & bit(n) ? [n] : []) : pattern.has(i) || cuts.has(i) ? digitsOf(x) : [],
  );
  for (const i of pattern) {
    const out = beat.at === 'way' && !inWay.has(i);
    const side = f.colour?.side.get(i);
    v.marks[i] = f.colour
      ? [side ? 'diamond' : 'circle', ...(out ? (['off'] as const) : [])]
      : out
        ? ['far']
        : ['proof'];
    v.says[i] = f.colour ? (side ? 'pink diamond' : 'green circle') : 'in the pattern';
  }
  if (n)
    m.forEach((x, i) => {
      if (!s.b[i] && x & bit(n) && !pattern.has(i) && !cuts.has(i)) v.marks[i] = ['far'];
    });
  for (const i of cuts) {
    v.marks[i] = [
      ...(pattern.has(i) ? v.marks[i]! : (['open'] as const)),
      ...(beat.at === 'cut' ? (['poof'] as const) : []),
    ];
    v.says[i] = [v.says[i], `can’t be ${list(cutAt(s, i), 'or')}`].filter(Boolean).join(', ');
  }
  if (beat.at === 'cut') for (const [i, d] of mv.cut) (v.noteMarks[i] ??= {})[d] = 'cut';
  if (beat.at === 'way') {
    for (const [i, d] of way) {
      v.values[i] = d;
      v.says[i] = 'if it goes this way';
    }
    const look = lookers(s, way);
    v.awake = f.colour ? look.slice(0, 2) : look;
    const drawn = new Set<number>();
    v.beams = look.slice(0, 2).flatMap(({ cell, at }): Beam[] => {
      const b = beamTo(cell, at);
      if (drawn.has(b.unit)) return [];
      drawn.add(b.unit);
      return [b];
    });
  } else {
    if (!f.colour) v.beams = f.focus.map((unit) => ({ unit, outline: true }));
    v.lines = shapeOf(s);
  }
  return quiet(v);
}
const cutAt = (s: Step, i: number) => s.mv.cut.flatMap(([c, d]) => (c === i ? [d] : []));

const place = (i: number) => `row ${String(rowOf(i) + 1)}, column ${String(colOf(i) + 1)}`;
/** What the board shows, for someone who can't see it: where the pattern is, and what goes. */
export function heard(s: Step): string {
  const { mv, f } = s;
  if (mv.put) return `The square is ${place(mv.put[0])}.`;
  const side = f.colour?.side;
  const at = (cells: readonly number[]) => cells.map(place).join('; ');
  const where = side
    ? `Circles: ${at(mv.key.filter((i) => !side.get(i)))}. Diamonds: ${at(mv.key.filter((i) => side.get(i)))}.`
    : `The pattern: ${at(mv.key)}.`;
  const gone = [...new Set(mv.cut.map((c) => c[0]))].map((i) => `${list(cutAt(s, i))} from ${place(i)}`).join('; ');
  return `${where} It rules out ${gone}.`;
}

/** Plays the beats of step `k`, then rests. `next` hurries it on; once it's resting, it plays it again. */
export function useReplay(r: Route | null, k: number | null) {
  const s = k === null ? undefined : r?.steps[k];
  const beats = useMemo(() => (r && s ? beatsOf(r, s) : []), [r, s]);
  const [run, setRun] = useState({ k, i: -1 });
  const i = run.k === k ? run.i : -1;
  const beat = beats[i] ?? null;
  const single = !!s && places(s);
  useEffect(() => {
    if (i >= beats.length - 1) return;
    const ms = !beat ? WAIT_MS : single ? SINGLE_MS : HOLD_MS[beat.at];
    const t = window.setTimeout(() => {
      setRun({ k, i: i + 1 });
    }, ms);
    return () => {
      window.clearTimeout(t);
    };
  }, [k, i, beat, beats, single]);
  const view = useMemo(() => (r && s ? viewOf(r, s, beat) : null), [r, s, beat]);
  return {
    view,
    beat,
    next: () => {
      setRun({ k, i: i >= beats.length - 1 ? 0 : i + 1 });
    },
    again: () => {
      setRun({ k, i: -1 });
    },
  };
}
