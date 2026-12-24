// A step lesson as the old Watch frames, for the two pictures still drawn from those: Mastered's replay and Today's
// "Next up" board. Only what they read is filled in. It goes with the old frames, once the last lesson has moved.
import { bit, peers } from '../solver';
import { boxOf, colOf, rowOf } from '../words';
import type { WalkthroughFrame, WalkthroughSection, WalkthroughView } from '../walkthrough';
import { boardOf, notePairs, whatIf, type LessonBeam, type StepLesson, type WatchStep } from './format';

const unitOf = ([i, line]: LessonBeam) =>
  line === 'box' ? boxOf(i) : line === 'row' || line === 'rrail' ? rowOf(i) : colOf(i);
const sees = (a: number, b: number) => !!peers[a]?.includes(b);
const inLine = (a: number, b: number) => rowOf(a) === rowOf(b) || colOf(a) === colOf(b);
const plain = (p: string) => p.replace(/\{\w+\|([^}]+)\}/g, '$1').replace(/<\/?b>/g, '');
const entries = (r: Readonly<Partial<Record<number, number>>> | undefined): [number, number][] =>
  Object.entries(r ?? {}).map(([i, d]) => [Number(i), d ?? 0]);

/** Corner or center notes, as masks. */
const small = (notes: WatchStep['corner'], used: boolean) =>
  used ? Array.from({ length: 81 }, (_, i) => (notes?.[i] ?? []).reduce<number>((x, d) => x | bit(d), 0)) : null;

export function asFrames(lesson: StepLesson): WalkthroughFrame[] {
  // the lesson is about corner or center notes (one with full notes may show them in a step of its own)
  const own = !lesson.m && lesson.steps.some((s) => s.corner ?? s.center);
  // a number that's there in every step is part of the board (Elimination starts just after one went in)
  const always = entries(lesson.steps[0]?.put).filter(([i]) => lesson.steps.every((s) => s.put?.[i]));
  let dropped = -1;
  return lesson.steps.map((s) => {
    const { g: start, m, n } = boardOf(lesson, s);
    if (s.drop !== undefined) dropped = s.drop;
    const g = [...start];
    for (const [i, d] of always) g[i] = d;
    // the number this step is about goes in last; any before it are on the board already
    const placed = whatIf(lesson, s) ? [] : entries(s.put).filter(([i]) => !g[i]);
    const ghost = placed.find(([i]) => i === dropped) ?? placed[0] ?? null;
    const b = [...g];
    for (const [i, d] of placed) if (i !== ghost?.[0]) b[i] = d;
    const on = (i: number) => !!b[i] || i === ghost?.[0];
    const empty = Array.from({ length: 81 }, () => 0);
    const id = ([i, d]: readonly [number, number]) => `${String(i)}:${String(d)}`;
    // what a "say this were 1" rules out isn't erased
    const cut = whatIf(lesson, s) ? [] : notePairs(s.cut, n).map(id);
    // the numbers on the board that do the ruling out, and the squares each one sees
    const seers = [...new Set([...(s.lit ?? []), ...Object.keys(s.eyes ?? {}).map(Number)])].filter(on);
    const out = [...(s.out ?? []), ...(own ? cut.map((x) => Number(x.split(':')[0])) : [])];
    const set = (r: string, list: readonly number[] = []): [number, string][] => list.map((i) => [i, r]);
    const view: WalkthroughView = {
      b,
      m: [...(m ?? empty)] as WalkthroughView['m'],
      given: [...g] as WalkthroughView['given'],
      corner: small(s.corner, own),
      center: small(s.center, own),
      key: m
        ? [
            ...new Set([
              ...[...always, ...placed].map(([i]) => i),
              ...(s.alone ? [] : (s.open ?? [])),
              ...(lesson.green ? [] : (s.ring ?? [])),
            ]),
          ]
        : seers,
      answer: s.alone ? [...(s.open ?? [])] : [],
      picked: [],
      outline: [...new Set((s.beams ?? []).map(unitOf))],
      // a line along a row or column says it; a slanted one, across a box, is only for a square with no other
      links: seers.flatMap((i) =>
        out
          .filter((j) => sees(i, j) && (inLine(i, j) || !seers.some((k) => k !== i && inLine(k, j))))
          .map((j): [number, number] => [i, j]),
      ),
      ruled: [...(s.out ?? [])],
      red: s.pop || own ? [] : cut,
      marked: [],
      bad: [],
      miss: [],
      badNotes: [],
      ghost,
      active: -1,
      clickable: [],
      placed: -1,
      shade: [],
      gone: [...notePairs(s.gone, n).map(id), ...(s.pop && !own ? cut : [])],
      ...(own ? { markCut: cut } : {}),
      ...(s.trial ? { whatIf: entries(s.trial).map(([i]) => i) } : {}),
      // the notes a pattern keeps: a hidden pair's own two numbers, the ends of a strong link
      hiNotes: notePairs(s.hi, s.hn ?? n).map(id),
      dim: true,
      keyLabel: '',
      ...(typeof s.solo === 'number' ? { only: s.solo } : {}),
      ...(s.tie || s.markA
        ? { chains: (s.lines ?? []).map(([a, b]): [number, number, number, string] => [a, b, s.hn ?? n, 'chain']) }
        : {}),
      ...(s.markA || s.markB ? { roles: [...set('cblue', s.markA), ...set('corange', s.markB)] } : {}),
      // a lesson with wings: green squares, and the pivot or the strong link that's outlined
      ...(lesson.green && s.lit ? { roles: [...set(lesson.ringed ?? 'link', s.ring), ...set('bwing', s.lit)] } : {}),
    };
    return {
      id: s.id,
      cap: plain(s.p),
      sec: s.part satisfies WalkthroughSection,
      view,
      ...(s.part === 'short' ? { short: true } : {}),
      ...(s.part === 'tip' ? { tip: true } : {}),
    };
  });
}
