// A question's board: what it shows for every question Practice and its warm-up can ask.
import { describe, expect, it } from 'vitest';
import { ORDER, S, buildDrillTask, questionAnswer, submitQuestion } from '../../engine';
import { questions } from './askQuestions';
import { askCells, askView } from './askView';

describe('a question’s board', () => {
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
