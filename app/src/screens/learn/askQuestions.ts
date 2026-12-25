// For tests: every question Practice and its warm-up can ask, and a check that a question's words never name a color, a
// shape or a line that isn't on its board. The checks are in several files, so they run side by side.
import { describe, expect, it } from 'vitest';
import {
  S,
  T,
  askWords,
  buildDrillTask,
  buildLearnTask,
  catalog,
  drillPlanBase,
  hintRungs,
  hasSpot,
  hintWords,
  lessonSteps,
  pool,
  questionAnswer,
  rightWords,
  shownWords,
  spotBoard,
  spotQuestion,
  submitQuestion,
  wrongAnswers,
  type DrillKind,
  type Question,
  type Technique,
  type Words,
  wrongWhy,
} from '../../engine';
import { missing } from '../boardWords';
import { askView } from './askView';

export function questions(t: Technique): [string, Question][] {
  const out: [string, Question][] = [];
  for (const [i, s] of lessonSteps(t).entries()) {
    const q = s.type === 'task' ? buildLearnTask(t, i) : null;
    if (q) out.push([`warm-up ${String(i)}`, q]);
  }
  const kinds = new Set(drillPlanBase(t).flatMap((k): DrillKind[] => (k === 'spot' ? ['spot+', 'spot-'] : [k])));
  for (const kind of kinds) {
    const pk = kind === 'spot-' ? 'none' : 'drill';
    for (const [i] of pool(t, pk).entries()) out.push([`${kind} ${String(i)}`, buildDrillTask(t, kind, pk, i)]);
  }
  return out;
}
/** Spot's boards at its three speeds, which Keep sharp deals too. */
export const spotQuestions = (t: Technique, n = 2): [string, Question][] =>
  hasSpot(t)
    ? ([1, 2, 3] as const).flatMap((lv) =>
        Array.from({ length: n }, (_, k): [string, Question] => [
          `speed ${String(lv)}, board ${String(k)}`,
          spotQuestion(spotBoard(catalog, t, lv, k, '')),
        ]),
      )
    : [];
/** The question answered right, as the engine takes it: its own answer, handed in. */
export const answered = (q: Question): Question => {
  const mv = q.x.move;
  const filled: Question = {
    ...q,
    sel: new Set(mv?.put && q.x.t !== S.CORNER ? [mv.put[0]] : (mv?.key ?? [])),
    cell: mv?.put ? mv.put[0] : q.cell,
    digit: mv?.put?.[1] ?? 0,
    cuts: new Set(mv?.cut.map((c) => c.join(':'))),
    notes: new Set(q.x.notes),
    choice: q.opts?.all.findIndex((o) => o.right) ?? null,
    pick: q.x.answer ?? mv?.t ?? null,
    yes: q.x.kind !== 'none' && mv ? 1 : 0,
  };
  return submitQuestion(filled).question;
};

/** A note is erased, and one that's gone looks crossed out; an outline is there to see, so it isn't said (T4, T8). */
const OLD = /\bstruck\b|\bcross(es)? out\b|\(outlined\)/;

/** `part`: only the questions of this turn, [0, 3] being the first, fourth, seventh… (hidden groups have far more wrong
 *  answers to check than the rest). */
export function wordsMatchBoards(skills: readonly Technique[], [turn, of]: readonly [number, number] = [0, 1]) {
  describe('a question’s words name only what its board shows', () => {
    it.each(skills.map((t) => [T[t]?.name ?? '', t] as const))(
      '%s',
      (_, t) => {
        const wrongs = new Set<string>();
        const check = (at: string, w: Words, q: Question) => {
          const text = w.join(' ');
          const v = askView(q);
          for (const m of missing(text, v, v.wrong?.size)) wrongs.add(`${at} (${q.kind}), ${m}: ${text}`);
          const old = OLD.exec(text)?.[0];
          if (old) wrongs.add(`${at} (${q.kind}), said another way now, ${old}: ${text}`);
        };
        for (const [at, q] of [...questions(t), ...spotQuestions(t)].filter((_q, k) => k % of === turn)) {
          check(at, askWords(q), q);
          for (const o of q.opts?.all ?? []) check(`${at} answer`, [o.text], q);
          const shown = questionAnswer(q);
          check(`${at} shown`, shownWords(shown), shown);
          const right = answered(q);
          expect(right.state, `${at} (${q.kind}) takes its own answer`).toBe('right');
          check(`${at} right`, rightWords(right), right);
          for (let hint = 1; hint <= hintRungs(q).length; hint++)
            check(`${at} hint ${String(hint)}`, hintWords({ ...q, hint }), { ...q, hint });
          for (const a of wrongAnswers(q, false)) {
            const { question } = submitQuestion(a);
            if (question.state === 'right') continue;
            check(`${at} wrong`, wrongWhy(question, false).words, question);
          }
        }
        expect([...wrongs]).toEqual([]);
      },
      120_000,
    );
  });
}
