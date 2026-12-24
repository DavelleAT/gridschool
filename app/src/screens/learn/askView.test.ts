// A question's board: what it shows for every question Practice and its warm-up can ask, and that its words never name
// a color, a shape or a line that isn't on it.
import { describe, expect, it } from 'vitest';
import {
  ORDER,
  S,
  T,
  askWords,
  buildDrillTask,
  buildLearnTask,
  drillPlanBase,
  hintRungs,
  hintWords,
  lessonSteps,
  pool,
  questionAnswer,
  rightWords,
  shownWords,
  submitQuestion,
  wrongAnswers,
  type DrillKind,
  type Question,
  type Technique,
  type Words,
  wrongWhy,
} from '../../engine';
import { missing } from '../boardWords';
import { askCells, askView } from './askView';

function questions(t: Technique): [string, Question][] {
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
/** The question answered right, as the engine takes it: its own answer, handed in. */
const answered = (q: Question): Question => {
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

describe('a question’s board', () => {
  it.each(ORDER.map((t) => [T[t]?.name ?? '', t] as const))(
    '%s: the words name only what it shows',
    (_, t) => {
      const wrongs = new Set<string>();
      const check = (at: string, w: Words, q: Question) => {
        const text = w.join(' ');
        const v = askView(q);
        for (const m of missing(text, v, v.wrong?.size)) wrongs.add(`${at} (${q.kind}), ${m}: ${text}`);
      };
      for (const [at, q] of questions(t)) {
        check(at, askWords(q), q);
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

  it('never opens more than two pairs of eyes, and an answered question takes no taps', () => {
    for (const t of ORDER)
      for (const [at, q] of questions(t)) {
        expect(askView(questionAnswer(q)).awake?.length ?? 0, at).toBeLessThanOrEqual(2);
        expect(askCells(questionAnswer(q)).size, at).toBe(0);
      }
  });

  it('a square tried on a Scanning question keeps its small x', () => {
    const q = buildDrillTask(S.SCAN, 'find', 'drill', 0);
    const at = q.x.move?.put?.[0] ?? -1;
    const tried = [...askCells(q)].find((i) => i !== at) ?? -1;
    const v = askView(q, new Set([tried]));
    expect(v.marks[tried]).toEqual(['out']);
    expect(v.says[tried]).toBe('not this one');
    expect(v.marks[at]).toEqual(['open']);
  });

  it('a wrong note is flipped where it is written, and struck too where it should have stayed', () => {
    const fill = buildDrillTask(S.NOTES, 'notes', 'drill', 0);
    const extra = [1, 2, 3, 4, 5, 6, 7, 8, 9].find((d) => !fill.x.notes?.includes(d)) ?? 0;
    const bad = submitQuestion({ ...fill, notes: new Set([extra]) }).question;
    expect(askView(bad).noteMarks[bad.x.cell]?.[extra]).toBe('no');

    const erase = buildDrillTask(S.NAKED_SUBSET, 'cut', 'drill', 0);
    const [i, d] = [erase.x.move?.key[0] ?? 0, erase.x.facts?.group[0] ?? 0];
    const kept = submitQuestion({ ...erase, cell: i, cuts: new Set([`${String(i)}:${String(d)}`]) }).question;
    expect(askView(kept).noteMarks[i]?.[d]).toBe('keep');
  });
});
