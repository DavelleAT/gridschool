// Use it's wrong number, shown as Play shows a clash (D1): the engine doesn't keep a wrong number, but while its
// message is up and its square still selected, the board shows it red with the number it repeats ringed.
import type { UseItBoard } from '../../engine';
import { clashOf } from '../../ui/board/boardLogic';

/** [the number it repeats, the square], or nothing: a lesson view's `clash`. */
export function triedClash(s: UseItBoard): [number, number][] {
  const M = s.msg?.marks;
  const last = s.wrong?.at(-1);
  if (s.done || s.msg?.tone !== 'try' || last === undefined || M?.bad?.length !== 1 || M.bad[0] !== s.sel) return [];
  const i = Math.floor(last / 10),
    d = last % 10;
  if (i !== s.sel || s.b[i]) return [];
  const hit = clashOf(
    s.b.map((v, k) => (k === i ? d : v)),
    i,
  );
  return hit ? [[hit.to, i]] : [];
}
