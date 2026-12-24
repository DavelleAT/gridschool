// A step lesson as the old Watch frames, for the two pictures still drawn from those: Mastered's replay and Today's
// "Next up" board. Only what they read is filled in. It goes with the old frames, once the last lesson has moved.
import { peers } from '../solver';
import { boxOf, colOf, rowOf } from '../words';
import type { WalkthroughFrame, WalkthroughSection, WalkthroughView } from '../walkthrough';
import { boardOf, notePairs, type LessonBeam, type StepLesson } from './format';

const unitOf = ([i, line]: LessonBeam) =>
  line === 'box' ? boxOf(i) : line === 'row' || line === 'rrail' ? rowOf(i) : colOf(i);
const sees = (a: number, b: number) => !!peers[a]?.includes(b);
const plain = (p: string) => p.replace(/\{\w+\|([^}]+)\}/g, '$1').replace(/<\/?b>/g, '');
const entries = (r: Readonly<Partial<Record<number, number>>> | undefined): [number, number][] =>
  Object.entries(r ?? {}).map(([i, d]) => [Number(i), d ?? 0]);

export function asFrames(lesson: StepLesson): WalkthroughFrame[] {
  return lesson.steps.map((s) => {
    const { g, m, n } = boardOf(lesson, s);
    const empty = Array.from({ length: 81 }, () => 0);
    const id = ([i, d]: readonly [number, number]) => `${String(i)}:${String(d)}`;
    // what a "say this were 1" rules out isn't erased
    const cut = s.put || s.trial || s.push ? [] : notePairs(s.cut, n).map(id);
    // the numbers on the board that do the ruling out, and the squares each one sees
    const seers = [...new Set([...(s.lit ?? []), ...Object.keys(s.eyes ?? {}).map(Number)])].filter((i) => g[i]);
    const out = s.out ?? [];
    const set = (r: string, list: readonly number[] = []): [number, string][] => list.map((i) => [i, r]);
    const view: WalkthroughView = {
      b: [...g] as WalkthroughView['b'],
      m: [...(m ?? empty)] as WalkthroughView['m'],
      given: [...g] as WalkthroughView['given'],
      corner: null,
      center: null,
      key: m ? [...(s.alone ? [] : (s.open ?? []))] : seers,
      answer: s.alone ? [...(s.open ?? [])] : [],
      picked: [],
      outline: [...new Set((s.beams ?? []).map(unitOf))],
      links: seers.flatMap((i) => out.filter((j) => sees(i, j)).map((j): [number, number] => [i, j])),
      ruled: [...out],
      red: s.pop ? [] : cut,
      marked: [],
      bad: [],
      miss: [],
      badNotes: [],
      ghost: m ? null : (entries(s.put)[0] ?? null),
      active: -1,
      clickable: [],
      placed: -1,
      shade: [],
      gone: [...notePairs(s.gone, n).map(id), ...(s.pop ? cut : [])],
      ...(s.trial ? { whatIf: entries(s.trial).map(([i]) => i) } : {}),
      dim: true,
      keyLabel: '',
      ...(typeof s.solo === 'number' ? { only: s.solo } : {}),
      ...(s.tie || s.markA
        ? { chains: (s.lines ?? []).map(([a, b]): [number, number, number, string] => [a, b, n, 'chain']) }
        : {}),
      ...(s.markA || s.markB ? { roles: [...set('cblue', s.markA), ...set('corange', s.markB)] } : {}),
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
