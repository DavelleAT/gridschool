// @vitest-environment node
/* eslint-disable @typescript-eslint/no-non-null-assertion -- Watch frames carry full 81-cell boards. */
// Every Watch lesson's board claims, checked against the board's real candidates (the notes a player would write
// from the placed digits), not only the notes the frame happens to show (T1).
import { expect, test } from 'vitest';
import {
  bit,
  box,
  candidates,
  cells,
  col,
  findMoves,
  IDS,
  ORDER,
  row,
  S,
  solutions,
  units,
  values,
  walkthrough,
} from './index';
import type { Technique, WalkthroughFrame } from './index';

const cellsOf = (us: number[]) => [...new Set(us.flatMap((u) => units[u]!))];
// Where a look-alike would erase: the squares whose hidden candidates would make its "nothing to erase" claim false.
function zone(t: Technique, fr: WalkthroughFrame): number[] {
  const v = fr.view,
    k = v.near ?? [];
  if (t === S.HIDDEN_SUBSET) return k;
  if (t === S.POINTING || t === S.BOXLINE) {
    const inLine = (i: number) =>
      k.every((j) => row(j) === row(k[0]!)) ? row(i) === row(k[0]!) : col(i) === col(k[0]!);
    const inBox = (i: number) => box(i) === box(k[0]!);
    return cells.filter((i) => (t === S.POINTING ? inLine(i) && !inBox(i) : inBox(i) && !inLine(i)));
  }
  if (t === S.NAKED_SUBSET || t === S.XWING || t === S.SWORDFISH)
    return cellsOf(v.outline).filter((i) => !k.includes(i));
  return v.shade;
}

test.each(ORDER)(
  'Watch %i: notes never hide the answer, erased notes are wrong, look-alikes hold on real candidates',
  async (t) => {
    const frames = await walkthrough(t);
    frames.forEach((fr, n) => {
      const v = fr.view,
        at = `${IDS[t] ?? ''} step ${String(n + 1)} (${fr.id})`;
      const sol = solutions(v.b, 2);
      expect(sol, at + ': one solution').toHaveLength(1);
      const s = sol[0]!;
      // a note list never leaves out the square's own answer
      for (const i of cells)
        if (!v.b[i] && v.m[i])
          expect(v.m[i] & bit(s[i]!), `${at}: notes at ${String(i)} miss its answer`).toBeTruthy();
      // every note shown in red (to erase) or erased is really wrong ("what if" frames use red for what breaks)
      if (!fr.why)
        for (const id of [...v.red, ...v.gone]) {
          const [i, d] = id.split(':').map(Number);
          expect(s[i!], at + ': erases the answer ' + id).not.toBe(d);
        }
      if (!fr.alike || v.outlineLabel !== 'Where it would erase') return;
      // a look-alike erases nothing even with every real candidate in its erase zone written in
      const real = candidates(v.b),
        m = [...v.m];
      for (const i of zone(t, fr)) if (!v.b[i]) m[i] = m[i]! | real[i]!;
      const key = [...(v.near ?? [])].sort((a, b) => a - b).join(',');
      const cuts = findMoves(v.b, m, t).filter((mv) => mv.key.join(',') === key && mv.cut.length);
      expect(
        cuts.flatMap((mv) =>
          mv.cut.map(([i, d]) => `${String(i)}:${String(d)}${v.m[i]! & bit(d) ? '' : ' (note not shown)'}`),
        ),
        at + ': ' + fr.cap,
      ).toEqual([]);
    });
  },
);

test('Naked singles: the Careful square really has two candidates', async () => {
  const fr = (await walkthrough(S.NAKED_SINGLE)).find((f) => f.alike)!;
  const [i] = fr.view.near!;
  expect(values(candidates(fr.view.b)[i!]!)).toEqual(values(fr.view.m[i!]!));
});

test('Empty Rectangle: the far end’s column is named with the ends, and each branch marks the square it erases', async () => {
  const frames = await walkthrough(S.ER),
    at = (id: string) => frames.find((f) => f.id === id)!;
  const target = Number(at('erase-zone').view.red[0]!.split(':')[0]);
  expect(at('near-and-far-ends').cap).toMatch(/The far end sits in the \d\w\w column\./);
  for (const id of ['near-end', 'far-end', 'sees-both']) {
    expect(at(id).view.miss, id).toEqual([target]);
    expect(
      at(id).view.links.some(([, to]) => to === target),
      id,
    ).toBe(true);
  }
  expect(at('pointing-connection').cap).not.toMatch(/line runs through/);
});
