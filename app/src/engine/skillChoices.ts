// "Name the skill" shows four skills in the order they're taught. One gives the next move. The other three are near it
// in that order, give nothing on this board (going by the board's own notes), and are skills the player has met
// wherever there are enough of those. How many come before the answer changes from question to question, so it isn't
// always in the same place.
import { ORDER_SECTIONS } from './check';
import { MAIN, logicOrder, type Technique } from './curriculum';
import { movesFor } from './solver';
import type { Question } from './question';
import { hash, seededShuffle } from './words';

export const CHOICES = 4;
const TAUGHT = MAIN.filter((t) => logicOrder.includes(t));
const inOrder = (ts: readonly Technique[]) => [...ts].sort((a, b) => TAUGHT.indexOf(a) - TAUGHT.indexOf(b));

export function skillChoices(q: Question, met: ReadonlySet<Technique>, salt = ''): Technique[] {
  const { x } = q;
  const answer = x.answer ?? x.move?.t;
  if (answer == null) return [];
  // a level check only offers what's taught by then
  const taught = q.sections ? new Set(ORDER_SECTIONS.slice(0, q.sections).flatMap(([, ts]) => ts)) : null;
  const dead = TAUGHT.filter((t) => t !== answer && (!taught || taught.has(t)) && !movesFor(x.b, x.m ?? [], t).length);
  const at = TAUGHT.indexOf(answer);
  const near = (a: Technique, b: Technique) => Math.abs(TAUGHT.indexOf(a) - at) - Math.abs(TAUGHT.indexOf(b) - at);
  const wrong = CHOICES - 1;
  const known = dead.filter((t) => met.has(t));
  const pool =
    known.length >= wrong
      ? known
      : [...known, ...dead.filter((t) => !met.has(t)).sort(near)].slice(0, Math.max(wrong, known.length));
  const before = pool.filter((t) => TAUGHT.indexOf(t) < at).sort(near);
  const after = pool.filter((t) => TAUGHT.indexOf(t) > at).sort(near);
  const seed = hash(`${x.id}:${salt}:skills`);
  const fewest = Math.max(0, wrong - after.length);
  const most = Math.min(wrong, before.length);
  const first = Math.min(most, Math.max(fewest, seed % (wrong + 1)));
  // from the nearest few on each side, not always the very nearest
  const some = (from: Technique[], n: number, s: number) => seededShuffle(from.slice(0, n + 1), s).slice(0, n);
  return inOrder([...some(before, first, seed >>> 2), answer, ...some(after, wrong - first, seed >>> 5)]);
}

/** The four as saved, if they still hold the answer and what was picked; otherwise four picked again. */
export function keptChoices(q: Question, met: ReadonlySet<Technique>, salt = ''): Technique[] {
  const answer = q.x.answer ?? q.x.move?.t;
  const saved = q.skills;
  const four =
    saved?.length === CHOICES && new Set(saved).size === CHOICES && answer != null && saved.includes(answer)
      ? inOrder(saved)
      : skillChoices(q, met, salt);
  // a save from when every skill was listed can hold a wrong pick that isn't one of the four: it takes a wrong one's place
  const pick = q.state === 'right' ? null : q.pick;
  if (pick === null || four.includes(pick) || !TAUGHT.includes(pick)) return four;
  const out = four.find((t) => t !== answer);
  return inOrder([...four.filter((t) => t !== out), pick]);
}
