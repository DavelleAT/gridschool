import { describe, expect, it } from 'vitest';
import {
  ORDER,
  S,
  T,
  askWords,
  buildDrillTask,
  buildLearnTask,
  catalog,
  drillPlanBase,
  hasSpot,
  hintRungs,
  hintWords,
  lessonSteps,
  longestWords,
  pool,
  questionAnswer,
  rightWords,
  shownWords,
  spotBoard,
  spotQuestion,
  spotTapCount,
  spotUpWords,
  submitQuestion,
  wrongAnswers,
  wrongWhy,
  type DrillKind,
  type Question,
  type Words,
} from './index';

/** Spot's boards for a skill: three at each speed. */
const spots = (t: (typeof ORDER)[number], n = 3): [string, Question][] =>
  hasSpot(t)
    ? ([1, 2, 3] as const).flatMap((lv) =>
        Array.from({ length: n }, (_, k): [string, Question] => [
          `speed ${String(lv)} ${String(k)}`,
          spotQuestion(spotBoard(catalog, t, lv, k, '')),
        ]),
      )
    : [];

/** Every question Practice and its warm-up can ask of a skill, and Spot's. */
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
  return [...out, ...spots(t)];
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

describe('Spot’s words (DESIGN 19)', () => {
  const xwing = (lv: 1 | 2 | 3) => spotQuestion(spotBoard(catalog, S.XWING, lv, 0, ''));
  it('the line under the question', () => {
    expect(askWords(xwing(1))).toEqual(['Find the X-Wing.', `Tap the four ${String(xwing(1).only)}s that make it.`]);
    for (const lv of [2, 3] as const)
      expect(askWords(xwing(lv))).toEqual(['Find the X-Wing.', 'Tap its four corners. It could be any number.']);
  });
  it('the next speed says what changes', () => {
    expect(spotUpWords(S.XWING, 2)).toEqual(['Speed 2', 'Now you see every number’s notes.']);
    expect(spotUpWords(S.XYWING, 2)).toEqual([
      'Speed 2',
      'These boards are from the middle of the game, so they have more notes.',
    ]);
    expect(spotUpWords(S.XWING, 3)).toEqual([
      'Speed 3',
      'These boards are from earlier in the game, so they have more notes.',
    ]);
  });
  it('four corners that share no number, aren’t two by two, or have another place in a line', () => {
    const q = xwing(2);
    const said = new Set(
      [...wrongAnswers(q)]
        .filter((a) => a.sel.size === 4 && submitQuestion(a).question.state !== 'right')
        .map((a) => wrongWhy(a).words[1]?.replace(/\d/, 'n')),
    );
    expect(said).toContain('These four squares don’t share a number.');
    // one wrong square is named; with two, no single one is to blame
    expect([...said].some((w) => w?.startsWith('It makes a third '))).toBe(true);
    const { b, m, move, facts } = q.x;
    const key = move?.key ?? [];
    const more = b.flatMap((v, i) =>
      !v && !key.includes(i) && (m?.[i] ?? 0) & (1 << ((facts?.digit ?? 0) - 1)) ? [i] : [],
    );
    const two = more.flatMap((i, k) =>
      more.slice(k + 1).map((j) => wrongWhy({ ...q, sel: new Set([...key.slice(0, 2), i, j]) }).words[1]),
    );
    expect(two).toContain('The four corners must share two rows and two columns.');
  });
  it('a question that says how many squares to tap takes that many', () => {
    for (const t of ORDER)
      for (const [at, q] of spots(t)) {
        const k = spotTapCount(q);
        const words = askWords(q).join(' ');
        const counted = /\bfour (\ds|corners|squares)\b|both wings/.test(words);
        expect(k > 0, `${at}: ${words}`).toBe(counted);
        if (k) expect(q.x.move?.key.length, at).toBe(k);
      }
  });
});
