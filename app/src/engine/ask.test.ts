import { describe, expect, it } from 'vitest';
import {
  ORDER,
  T,
  askWords,
  buildDrillTask,
  buildLearnTask,
  drillPlanBase,
  hintRungs,
  hintWords,
  lessonSteps,
  longestWords,
  pool,
  questionAnswer,
  rightWords,
  shownWords,
  submitQuestion,
  wrongAnswers,
  wrongWhy,
  type DrillKind,
  type Question,
  type Words,
} from './index';

/** Every question Practice and its warm-up can ask of a skill. */
function questions(t: (typeof ORDER)[number]): [string, Question][] {
  const out: [string, Question][] = [];
  for (const [i, s] of lessonSteps(t).entries()) {
    const q = s.type === 'task' ? buildLearnTask(t, i) : null;
    if (q) out.push([`warm-up ${String(i)}`, q]);
  }
  const kinds = new Set(drillPlanBase(t).flatMap((k): DrillKind[] => (k === 'spot' ? ['spot+', 'spot-'] : [k])));
  for (const kind of kinds)
    for (const [i] of pool(t, kind === 'spot-' ? 'none' : 'drill').entries())
      out.push([`${kind} ${String(i)}`, buildDrillTask(t, kind, kind === 'spot-' ? 'none' : 'drill', i)]);
  return out;
}

// the live app's colors and marks, and words the owner ruled out
const OLD =
  /\b(red|blue|orange|purple|yellow|marked|shaded|tick|digits?|candidates?|undefined|NaN)\b|\s{2}|’’|\bnull\b/i;
const clean = (w: Words, label: string) => {
  expect(w[0].trim(), label).not.toBe('');
  expect(w[1] ?? 'a line', label).not.toBe('');
  for (const s of w) {
    expect(s ?? '', label).not.toMatch(OLD);
    expect(s ?? '', label).toMatch(/[.?]$/);
  }
};

describe('Practice’s words', () => {
  it.each(ORDER.map((t) => [T[t]?.name ?? '', t] as const))(
    '%s: every question, and a reason for every wrong answer',
    (_, t) => {
      for (const [at, q] of questions(t)) {
        const label = `${at} (${q.kind})`;
        for (const w of [askWords(q), rightWords(q), shownWords(questionAnswer(q))])
          clean(w, `${label}: ${w.join(' / ')}`);
        let tried = 0;
        for (const a of wrongAnswers(q)) {
          // several squares can be another pattern that counts: it's only a wrong answer if the engine says so
          if (a.sel.size > 1 && submitQuestion(a).question.state === 'right') continue;
          tried++;
          const why = wrongWhy(a);
          clean(why.words, `${label}: ${why.words.join(' / ')}`);
          expect(why.words, label).not.toEqual(askWords(q));
        }
        if (q.kind !== 'spot') expect(tried, label).toBeGreaterThan(0);
        for (let hint = 1; hint <= hintRungs(q).length; hint++) {
          const w = hintWords({ ...q, hint });
          expect(w[1], label).toMatch(/\w.*[.?]$/);
          expect(w[1], label).not.toMatch(/the \d(st|nd|rd|th) (row|column)/);
        }
      }
    },
    60_000,
  );

  it('the words measured for the size of a question hold its longest ones', () => {
    for (const t of ORDER) {
      const q = questions(t).find(([, x]) => x.kind !== 'spot')?.[1];
      if (!q) continue;
      const kept = longestWords(q);
      const longest = (k: 0 | 1) => Math.max(...kept.map((w) => (w[k] ?? '').length));
      for (const a of wrongAnswers(q)) {
        const w = wrongWhy(a).words;
        expect(w[0].length).toBeLessThanOrEqual(longest(0));
        expect((w[1] ?? '').length).toBeLessThanOrEqual(longest(1));
      }
      expect(kept.length).toBeLessThanOrEqual(24);
    }
  });
});
