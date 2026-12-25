// "Spot a mix of skills" is a round of six questions, then its ending. The round's skills are chosen as it starts, so
// closing it, a reload, or Spot for one of them in between never changes what's still to come.
import type { Technique } from './curriculum';
import { hash } from './words';

export const MIX_ROUND = 6;

export interface MixRound {
  /** The day it was last played, 'YYYY-MM-DD'. It's picked up only on that day. */
  day: string;
  plan: readonly Technique[];
  /** The question on the screen; at the ending, how many there were. */
  at: number;
  /** How each question went: right first time, without a hint. */
  got: readonly boolean[];
  /** The question on the screen has been missed, or had a hint: it's one to work on, whatever comes next. */
  late?: true;
  /** Its ending has been closed. */
  left?: true;
}

export const mixOver = (r: MixRound): boolean => r.at >= r.plan.length;
/** Today's round, unless its ending has been closed: what the mix opens on. */
export const mixOpen = (r: MixRound | undefined, day: string): r is MixRound => !!r && r.day === day && !r.left;

/** `had`: the skills that have had their turn. Every skill gets one before any comes again. */
export function keepDeal(
  skills: readonly Technique[],
  due: ReadonlySet<Technique>,
  n: number,
  prev: Technique | -1,
  had: readonly Technique[] = [],
): Technique | -1 {
  if (!skills.length) return -1;
  const others = skills.length > 1 ? skills.filter((t) => t !== prev) : skills;
  const left = others.filter((t) => !had.includes(t));
  const ks = left.length ? left : others;
  // of those, a due skill first, in the order Today's preview names them (fix T7: "Due: X-Wing" opens X-Wing)
  const first = ks.find((t) => due.has(t));
  if (first !== undefined) return first;
  return ks[hash(`keep${n}`) % ks.length] ?? -1;
}

/** Each skill in a round once, in the order they came: under the line if any of its questions was missed. */
export function mixResult(r: MixRound): { got: Technique[]; miss: Technique[] } {
  const all = [...new Set(r.plan)];
  const missed = (t: Technique) => r.plan.some((x, k) => x === t && !r.got[k]);
  return { got: all.filter((t) => !missed(t)), miss: all.filter(missed) };
}

/**
 * The next round's six. What the last one missed comes first, then the skills still waiting for a turn (due ones before
 * the rest), then the others. `first`: with no last round, the skill to start with. With fewer than six skills they go round again in the same order, so the same one never
 * comes twice in a row.
 */
export function planMix(
  skills: readonly Technique[],
  due: ReadonlySet<Technique>,
  n: number,
  last: MixRound | undefined,
  had: readonly Technique[] = [],
  first?: Technique,
): Technique[] {
  const prev = last?.plan[Math.min(last.at, last.plan.length - 1)] ?? -1;
  const order = last ? mixAsked(last).filter((t) => skills.includes(t)) : first === undefined ? [] : [first];
  // the one just asked doesn't come straight back: another missed one goes before it, or any other skill
  if (order[0] === prev && order.length > 1) order.push(order.shift() as Technique);
  else if (order[0] === prev && skills.length > 1) order.unshift(keepDeal(skills, due, n, prev, had) as Technique);
  while (order.length < Math.min(MIX_ROUND, skills.length)) {
    const left = skills.filter((t) => !order.includes(t));
    order.push(keepDeal(left, due, n + order.length, order.length ? -1 : prev, had) as Technique);
  }
  return order.length ? Array.from({ length: MIX_ROUND }, (_, k) => order[k % order.length] as Technique) : [];
}
/** The skills missed so far, in a round that may not have reached its end. */
const mixAsked = (r: MixRound): Technique[] => [
  ...new Set(r.plan.filter((_, k) => r.got[k] === false || (k === r.at && !!r.late))),
];
