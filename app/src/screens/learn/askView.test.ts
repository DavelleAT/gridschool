// A question's board: what it shows for every question Practice and its warm-up can ask.
import { describe, expect, it } from 'vitest';
import {
  ORDER,
  S,
  T,
  buildDrillTask,
  catalog,
  hasSpot,
  hintRungs,
  questionAnswer,
  solutions,
  spotBoard,
  spotQuestion,
  submitQuestion,
  units,
  values,
  type Question,
} from '../../engine';
import { spotLevel } from '../../engine/spot-stream';
import { beamTo, rowOf, sees } from '../../ui/board/boardLogic';
import { answered, questions } from './askQuestions';
import { askCells, askView, speedUpView } from './askView';

/** Every board Spot can deal for a skill: dealt until each one it draws from has come up. */
function spotDeals(t: (typeof ORDER)[number]): [string, Question][] {
  return ([1, 2, 3] as const).flatMap((lv) => {
    const from = spotLevel(catalog, t, lv);
    const seen = new Set<unknown>();
    const out: [string, Question][] = [];
    for (let k = 0; k < 24 || seen.size < from.pos.length; k++) {
      if (k > 2000) throw new Error('a board Spot never deals');
      const board = spotBoard(catalog, t, lv, k, '', from);
      if (k >= 24 && seen.has(board.from)) continue;
      seen.add(board.from);
      out.push([`speed ${String(lv)}, board ${String(k)}`, spotQuestion(board)]);
    }
    return out;
  });
}
/** The rows, columns and boxes a board lights up or outlines where its pattern isn't one, by the notes on the board. */
function wrongUnits(q: Question): string[] {
  const { t, b, m, move: mv, facts: f } = q.x;
  if (!mv || mv.put || !m) return [];
  const has = (i: number, n: number) => !b[i] && values(m[i] ?? 0).includes(n);
  const cuts = mv.cut.map(([i]) => i);
  const holds = (u: number, outline: boolean): boolean => {
    const cells = units[u] ?? [];
    const only = (ns: readonly number[]) => ns.every((n) => cells.every((i) => !has(i, n) || mv.key.includes(i)));
    const whole = mv.key.every((i) => cells.includes(i));
    if (t === S.HIDDEN_SUBSET) return whole && only(f?.group ?? []);
    if (t === S.NAKED_SUBSET) return whole && cuts.some((i) => cells.includes(i));
    // lit: the pattern and all it takes out. Outlined: that, or where its number has no other place
    if (t === S.POINTING || t === S.BOXLINE)
      return whole && (cuts.every((i) => cells.includes(i)) || (outline && only([f?.digit ?? 0])));
    if (t === S.XWING || t === S.SWORDFISH) return only([f?.digit ?? 0]);
    return cells.some((i) => mv.key.includes(i));
  };
  return askView(q)
    .beams.filter((x) => x.from === undefined && !holds(x.unit, !!x.outline))
    .map((x) => `${x.outline ? 'outlines' : 'lights'} unit ${String(x.unit)}`);
}
/** Numbers an answered board shows that aren't the puzzle's own. */
function untrue(q: Question, timed: boolean): string[] {
  const answer = solutions(q.x.b, 2);
  if (answer.length !== 1) return ['more than one answer'];
  return askView(q, new Set(), timed).values.flatMap((v, i) =>
    v && v !== answer[0]?.[i] ? [`${String(v)} at ${String(i)}`] : [],
  );
}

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

  // Practice, the warm-up, the level checks and Spot (with its time in the reason's place) all answer on this board
  it.each(ORDER.map((t) => [T[t]?.name ?? '', t] as const))('%s: every number an answer shows is true', (_, t) => {
    const deals = hasSpot(t) ? spotDeals(t) : [];
    const wrongs = [...questions(t), ...deals].flatMap(([at, q]) =>
      [answered(q), questionAnswer(q)].flatMap((over) =>
        [false, true].flatMap((timed) => untrue(over, timed).map((w) => `${at} (${q.kind}): ${w}`)),
      ),
    );
    expect(wrongs).toEqual([]);
    // the offer of the next speed is the board as it was dealt: it places nothing
    for (const [at, q] of deals) expect(speedUpView(q, q.x.m ?? []).values, at).toEqual(q.x.b);
  });

  it.each(ORDER.map((t) => [T[t]?.name ?? '', t] as const))(
    '%s: a row, column or box that lights up is one where the pattern holds',
    (_, t) => {
      const all = [...questions(t), ...(hasSpot(t) ? spotDeals(t) : [])];
      const wrongs = all.flatMap(([at, q]) => {
        // right, shown, and at each hint on the way
        const hinted = hintRungs(q).map((_h, k): Question => ({ ...q, hint: k + 1 }));
        return [answered(q), questionAnswer(q), ...hinted].flatMap((x) =>
          wrongUnits(x).map((w) => `${at} (${q.kind}), hint ${String(x.hint)}: ${w}`),
        );
      });
      expect(wrongs).toEqual([]);
    },
  );

  it('Spot’s X-Wing: two numbers in opposite corners look at each other along the two lines it clears', () => {
    const ways = new Set<string>();
    for (const [at, q] of spotDeals(S.XWING)) {
      const v = askView(answered(q), new Set(), true);
      const n = q.x.facts?.digit;
      const put = v.values.flatMap((d, i) => (d && !q.x.b[i] ? [i] : []));
      const [a = -1, b = -1] = put;
      expect(put, at).toHaveLength(2);
      expect(q.x.move?.key, at).toEqual(expect.arrayContaining(put));
      expect(
        put.every((i) => v.values[i] === n),
        at,
      ).toBe(true);
      expect(sees(a, b), at).toBe(false);
      expect(v.awake, at).toEqual([
        { cell: a, at: b },
        { cell: b, at: a },
      ]);
      // each beam starts at its own number, and between them they hold every note it erases
      const byRow = q.x.facts?.shape?.baseKind === 'row';
      const cleared = put.map((i) => beamTo(i, byRow ? (i + 9) % 81 : rowOf(i) * 9 + ((i + 1) % 9)).unit);
      expect(
        v.beams.filter((x) => !x.outline).map((x) => [x.from, x.unit]),
        at,
      ).toEqual(put.map((i, k) => [i, cleared[k]]));
      for (const [i] of q.x.move?.cut ?? []) {
        const line = byRow ? 9 + (i % 9) : rowOf(i);
        expect(cleared, at).toContain(line);
        expect(v.marks[i], at).toContain('poof');
      }
      ways.add(`${byRow ? 'row' : 'column'} ${a % 9 < b % 9 ? 'down' : 'up'}`);
    }
    expect([...ways].sort()).toEqual(['column down', 'column up', 'row down', 'row up']);
  });
});
