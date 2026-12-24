// Practice for the browser tests: rounds to open on (any question, a finished round), and the question screen's own
// buttons.
import { expect, type Page } from '@playwright/test';
import {
  S,
  buildDrillTask,
  savePractice,
  startPractice,
  type DrillKind,
  type DrillQuestion,
  type Technique,
  startUseIt,
  updateUseIt,
  applySessionKey,
  type UseItBoard,
} from '../src/engine';
import { keepUseIt } from '../src/screens/learn/useItSave';

export type Kind = 'first' | 'later' | 'hint';

export function finishedRound(kinds: Kind[], wasMastered = false) {
  const base = startPractice(S.HIDDEN_SINGLE, 1000).round;
  const task = base.task;
  if (!task) throw new Error('no question dealt');
  const hist: DrillQuestion[] = [];
  kinds.forEach((k, qi) => {
    const q = { ...task, qi };
    if (k === 'first') hist.push({ ...q, state: 'right', tries: 0, hint: 0 });
    if (k === 'hint') hist.push({ ...q, state: 'right', tries: 0, hint: 1 });
    if (k === 'later') {
      hist.push({ ...q, state: 'wrong', tries: 1, hint: 0 });
      hist.push({ ...q, state: 'right', tries: 0, hint: 0, retry: true });
    }
  });
  const firstN = kinds.filter((k) => k === 'first').length;
  const clean = firstN >= 5 && !kinds.includes('hint');
  const plan = base.plan.slice(0, kinds.length);
  return savePractice({ ...base, plan, i: plan.length, task: null, hist, clean, wasMastered });
}

/** A Practice round on its first question, of the kind asked for (the layout tests deal each kind on purpose). */
export function roundOn(t: Technique, kind: DrillKind, idx = 0) {
  const base = startPractice(t, 1000).round;
  return savePractice({ ...base, task: buildDrillTask(t, kind, 'drill', idx, 0) });
}

/** Use it, Hidden singles puzzle 1, solved by the coach after `wrong` wrong digits: [session key, kept session]. */
export function solvedUseIt(wrong = 0, solve = true) {
  let s = startUseIt(S.HIDDEN_SINGLE, 0) as UseItBoard;
  for (let k = 0; k < wrong; k++) {
    const i = s.b.findIndex((n) => n === 0);
    // a different wrong digit each time: the same one again counts once (T11)
    const d = (((s.sol[i] ?? 1) + k) % 9) + 1;
    s = updateUseIt({ ...s, sel: i }, { type: 'place', cell: i, digit: d }).board;
  }
  // solved by hand: Show me and Do it would stop it counting (T10)
  for (const [i, d] of s.sol.entries())
    if (solve && !s.done && !s.b[i]) s = updateUseIt({ ...s, sel: i }, { type: 'place', cell: i, digit: d }).board;
  return [applySessionKey(S.HIDDEN_SINGLE, s.p), keepUseIt(s)] as const;
}

/** Where the next mistake goes after solvedUseIt(wrong, false): its first empty square, and the wrong numbers there in
    the order to try them, leaving out ones already tried there (the same one again counts once, T11). */
export function nextWrongUseIt(wrong: number) {
  let s = startUseIt(S.HIDDEN_SINGLE, 0) as UseItBoard;
  const tried = new Map<number, number[]>();
  for (let k = 0; k < wrong; k++) {
    const i = s.b.findIndex((n) => n === 0);
    const d = (((s.sol[i] ?? 1) + k) % 9) + 1;
    tried.set(i, [...(tried.get(i) ?? []), d]);
    s = updateUseIt({ ...s, sel: i }, { type: 'place', cell: i, digit: d }).board;
  }
  const cell = s.b.findIndex((n) => n === 0);
  const no = [s.sol[cell], ...(tried.get(cell) ?? [])];
  return { cell, digits: [1, 2, 3, 4, 5, 6, 7, 8, 9].filter((d) => !no.includes(d)) };
}

/** A round on its last question, already answered right (the next tap is "See results"); earlier answers as `kinds` says. */
export function lastAnswered(kinds: Kind[]) {
  const base = startPractice(S.HIDDEN_SINGLE, 1000).round;
  const task = base.task;
  if (!task) throw new Error('no question dealt');
  const hist: DrillQuestion[] = kinds.map((k, qi) => ({
    ...task,
    qi,
    state: k === 'later' ? 'wrong' : 'right',
    tries: k === 'later' ? 1 : 0,
    hint: k === 'hint' ? 1 : 0,
  }));
  const plan = base.plan.slice(0, kinds.length + 1);
  const last = { ...task, qi: kinds.length, state: 'right' as const, tries: 0, hint: 0 };
  return savePractice({ ...base, plan, i: kinds.length, task: last, hist });
}

/** The question screen's one help button: Hint, Where?, Show me, then Do it (Not sure in a level check). */
export const helpButton = (page: Page) => page.locator('.ask [data-lesson-key="hint"]');
/** The way on once a question is over. */
export const onward = (page: Page) =>
  page.locator('.ask .ask-foot').getByRole('button', { name: /^(Next|See results)/ });

/** Takes the help until the answer is shown. */
export async function showAnswer(page: Page) {
  await expect(helpButton(page).or(onward(page)).first()).toBeVisible();
  for (let k = 0; k < 6 && !(await onward(page).count()); k++) await helpButton(page).click();
  await expect(onward(page)).toBeVisible();
}
/** A level check, or a round, with every answer shown. */
export async function showEvery(page: Page, questions: number) {
  for (let i = 0; i < questions; i++) {
    await expect(page.getByRole('img', { name: `Question ${String(i + 1)} of ${String(questions)}` })).toBeVisible();
    await showAnswer(page);
    await onward(page).click();
    // a tap this soon after Next would be the second half of a double tap
    await page.waitForTimeout(400);
  }
}
