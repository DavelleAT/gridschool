// One step of a lesson as the board draws it: engine/steps in, the Board's own props out. No React, so tests can read it.
import {
  boardOf,
  notePairs,
  pushed,
  values,
  type LessonBeam,
  type LessonPush,
  type StepLesson,
  type WatchStep,
} from '../../engine';
import type { BoardProps } from '../../ui/board/Board';
import { boxOf, colOf, rowOf, type Beam, type CellMark, type NoteMark } from '../../ui/board/boardLogic';

/** Where the two numbers you can push are now: which way, and which one was pushed last. */
export interface PushState {
  way: 0 | 1;
  held: 0 | 1;
}
export type StepView = Pick<
  BoardProps,
  'values' | 'given' | 'notes' | 'bigNotes' | 'corner' | 'center' | 'wrong' | 'marks' | 'noteMarks' | 'says' | 'awake'
> & { beams: Beam[] };

const beamOf = ([from, line, delay = 0]: LessonBeam): Beam => ({
  unit: line === 'box' ? 18 + boxOf(from) : line === 'row' || line === 'rrail' ? rowOf(from) : 9 + colOf(from),
  from,
  delay,
  ...(line.endsWith('rail') ? { outline: true } : {}),
});

export function stepView(lesson: StepLesson, step: WatchStep, at: PushState = { way: 1, held: 0 }): StepView {
  const { g, m, n } = boardOf(lesson, step);
  const push = step.push ? pushed(step.push, at.way, at.held) : null;
  const put = push ? Object.fromEntries(push.now.map((i) => [i, n])) : (step.put ?? {});
  const open = push ? [push.to[at.held]] : (step.open ?? []);
  const cut = push ? [push.blocked] : (step.cut ?? []);
  const keep = step.push?.corners ?? step.keep;

  const gone = new Set(notePairs(step.gone, n).map(([i, d]) => `${String(i)}:${String(d)}`));
  const only = step.solo === undefined ? null : typeof step.solo === 'number' ? [step.solo] : step.solo;
  const has = (list: readonly number[] | undefined, i: number) => !!list?.includes(i);

  const noteMarks: Partial<Record<number, Partial<Record<number, NoteMark>>>> = {};
  for (const [i, d] of notePairs(step.hi, step.hn ?? n)) (noteMarks[i] ??= {})[d] = 'seen';
  for (const [i, d] of notePairs(cut, n)) (noteMarks[i] ??= {})[d] = 'cut';

  const marks: Partial<Record<number, CellMark[]>> = {};
  const says: Partial<Record<number, string>> = {};
  const shown = g.map((d, i) => {
    const given = d > 0;
    const v = d || (put[i] ?? step.trial?.[i] ?? step.bad?.[i] ?? 0);
    const pink = has(open, i) && !put[i];
    const list: CellMark[] = [];
    if (has(step.lit, i) || (put[i] && step.eyes?.[i] === undefined && !push)) list.push('proof');
    if (pink) list.push(step.alone ? 'alone' : 'open');
    if (has(step.out, i)) list.push('out');
    if (noteMarks[i] && step.pop) list.push('poof');
    if (step.trial?.[i]) list.push('trial');
    if (has(step.markA, i)) list.push('circle');
    if (has(step.markB, i)) list.push('diamond');
    if (has(step.off, i)) list.push('off');
    if (has(step.ring, i)) list.push('ring');
    if (push?.now.includes(i)) list.push('under');
    if (given && step.dim !== undefined && d !== step.dim) list.push('quiet');
    if (given ? lesson.quiet && !has(step.lit, i) : keep && !keep.includes(i)) list.push('far');
    if (list.length) marks[i] = list;

    const cutHere = Object.values(noteMarks[i] ?? {}).includes('cut');
    const say = step.trial?.[i]
      ? 'pretend'
      : step.bad?.[i]
        ? 'breaks a rule'
        : cutHere || has(step.out, i)
          ? 'ruled out'
          : pink
            ? (step.pink ?? lesson.pink ?? 'could be here')
            : has(step.markA, i)
              ? 'green circle'
              : has(step.markB, i)
                ? 'pink diamond'
                : has(step.ring, i)
                  ? (lesson.ringed ?? 'strong link')
                  : has(step.lit, i)
                    ? (lesson.green ?? 'green')
                    : '';
    // a colored square that loses its note says both
    const color = cutHere && has(step.markA, i) ? 'green circle' : cutHere && has(step.markB, i) ? 'pink diamond' : '';
    const words = [color, say, has(step.off, i) ? `not ${String(n)}` : ''].filter(Boolean).join(', ');
    if (words) says[i] = words;
    return v;
  });

  return {
    values: shown,
    given: g.map((d) => d > 0),
    ...(m
      ? {
          notes: m.map((mask, i) =>
            values(mask).filter((d) => !gone.has(`${String(i)}:${String(d)}`) && (!only || only.includes(d))),
          ),
        }
      : {}),
    bigNotes: typeof step.solo === 'number',
    ...(step.corner ? { corner: g.map((_, i) => step.corner?.[i]) } : {}),
    ...(step.center ? { center: g.map((_, i) => step.center?.[i]) } : {}),
    wrong: new Set(Object.keys(step.bad ?? {}).map(Number)),
    marks,
    noteMarks,
    says,
    awake: Object.entries(step.eyes ?? {}).map(([i, look]) => ({ cell: Number(i), at: look ?? 'around' })),
    beams: (step.beams ?? []).map(beamOf),
  };
}

/** An explanation with its last two words held together, so the last one never stands alone on a line. A no-break space
 *  does it in every browser, next to a colored word too, and never adds a line. The hyphen in "X-Wing" is held too, all
 *  the way through. */
export const lastTwo = (p: string): string =>
  p
    .replace(/ (?=(?:\{\w+\|)?(?:<b>)?[^\s{}<>|]+(?:<\/b>)?\}?[^\s{}<>|]*$)/, '\u00a0')
    .replace(/-(?=[^\s-]+$)/, '-\u2060')
    .replace(/\b(X|XY|XYZ|W)-Wing/g, '$1-\u2060Wing');

const place = (i: number) => `row ${String(rowOf(i) + 1)}, column ${String(colOf(i) + 1)}`;
/** What a push says when the step's words stay the same. */
export function pushWords(push: LessonPush, n: number, { way, held }: PushState): string {
  const [a, b] = pushed(push, way, held).now;
  return `The ${String(n)}s are in ${place(a)}, and ${place(b)}. Each row has one ${String(n)}.`;
}
