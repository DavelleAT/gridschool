import { boardView } from './hints';
import type { Technique } from './curriculum';
import { findOne, spotTaps } from './prompts';
import type { Question } from './question';
import { bit } from './solver';

function toggled<T>(values: ReadonlySet<T>, value: T): ReadonlySet<T> {
  const next = new Set(values);
  if (next.has(value)) next.delete(value);
  else next.add(value);
  return next;
}

function withInput<Q extends Question>(question: Q, changes: Partial<Question>): Q {
  return { ...question, issue: '', fb: question.fb?.ok ? question.fb : null, ...changes };
}

function canTapCell(question: Question, cell: number) {
  return question.state === 'open' && boardView(question).clickable?.has(cell);
}

// A new pick replaces the old one for a one-square question, and tapping it again clears it. `one` is findOne's answer,
// where the caller has it already: it takes a search of the board.
export function toggleSel<Q extends Question>(question: Q, cell: number, one?: boolean): Q {
  if (question.kind !== 'find' && !(question.kind === 'spot' && spotTaps(question.x.t))) return question;
  if (!canTapCell(question, cell)) return question;
  const sel = (one ?? findOne(question)) ? new Set(question.sel.has(cell) ? [] : [cell]) : toggled(question.sel, cell);
  return withInput(question, { sel });
}

export function setQuestionCell<Q extends Question>(question: Q, cell: number): Q {
  if (!['place', 'cut', 'notesMulti'].includes(question.kind) || !canTapCell(question, cell)) return question;
  return withInput(question, { cell });
}

export function setDigit<Q extends Question>(question: Q, digit: number): Q {
  if (question.state !== 'open' || question.kind !== 'place' || question.cell < 0) return question;
  return withInput(question, { digit });
}

export function toggleNote<Q extends Question>(question: Q, digit: number): Q {
  if (question.state !== 'open') return question;
  if (question.kind === 'notes') return withInput(question, { notes: toggled(question.notes, digit) });
  if (question.kind !== 'notesMulti') return question;
  const { cell, notesBy } = question;
  const notes = notesBy?.[cell];
  if (!notes) return question;
  return withInput(question, { notesBy: { ...notesBy, [cell]: toggled(notes, digit) } });
}

export function toggleCut<Q extends Question>(question: Q, digit: number): Q {
  if (question.state !== 'open' || question.kind !== 'cut') return question;
  const { cell, x, cuts } = question;
  if (!((x.m?.[cell] ?? 0) & bit(digit))) return question;
  return withInput(question, { cuts: toggled(cuts, `${cell}:${digit}`) });
}

export function chooseOption<Q extends Question>(question: Q, choice: number): Q {
  if (question.state !== 'open' || question.kind !== 'explain' || !question.opts?.all[choice]) return question;
  return withInput(question, { choice });
}

export function chooseTechnique<Q extends Question>(question: Q, pick: Technique): Q {
  if (question.state !== 'open' || question.kind !== 'order') return question;
  return withInput(question, { pick });
}

export function chooseYesNo<Q extends Question>(question: Q, yes: boolean): Q {
  if (question.state !== 'open' || question.kind !== 'spot' || spotTaps(question.x.t)) return question;
  return withInput(question, { yes: yes ? 1 : 0, fb: null });
}
