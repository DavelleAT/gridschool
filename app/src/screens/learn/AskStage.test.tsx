// A tap on a question's board: what it picks, and when it's the answer.
import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import {
  S,
  buildDrillTask,
  catalog,
  findOne,
  findTarget,
  movesFor,
  spotBoard,
  spotQuestion,
  type Question,
} from '../../engine';
import { AskStage } from './AskStage';

vi.mock('../../engine/solver', async (orig) => {
  const real = await orig<typeof import('../../engine/solver')>();
  return { ...real, movesFor: vi.fn(real.movesFor) };
});
beforeEach(() => {
  vi.stubGlobal(
    'matchMedia',
    vi.fn(() => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() })),
  );
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function ask(task: Question) {
  const onChange = vi.fn<(q: Question) => void>();
  const onCheck = vi.fn<(q: Question) => void>();
  const stage = (q: Question) => (
    <AskStage
      task={q}
      id="one"
      name="A question"
      steps={[]}
      count=""
      onChange={onChange}
      onCheck={onCheck}
      onHint={vi.fn()}
      onReveal={vi.fn()}
      next={{ label: 'Next', short: 'Next', onClick: vi.fn() }}
    />
  );
  const view = render(stage(task));
  return {
    onChange,
    onCheck,
    show: (q: Question) => {
      view.rerender(stage(q));
    },
    tap: (i: number) => {
      const square = view.container.querySelector(`.board-cell[data-i="${String(i)}"]`);
      if (!square) throw new Error('no square');
      vi.mocked(movesFor).mockClear();
      fireEvent.click(square);
      return vi.mocked(movesFor).mock.calls.length;
    },
  };
}
const answer = (q: Question) => {
  if (!q.x.move) throw new Error('no move');
  return findTarget(q.x.t, q.x.move);
};
const sels = (f: { mock: { calls: [Question][] } }) => f.mock.calls.map(([q]) => [...q.sel]);

it('one square: each tap is an answer, and a square already tried only shakes', () => {
  const q = spotQuestion(spotBoard(catalog, S.HIDDEN_SINGLE, 2, 3));
  expect(findOne(q)).toBe(true);
  const [right = -1] = answer(q);
  const wrong = q.x.b.findIndex((v, i) => !v && i !== right);
  const { onChange, onCheck, tap } = ask(q);
  tap(wrong);
  expect(sels(onCheck)).toEqual([[wrong]]);
  tap(wrong);
  expect(onCheck).toHaveBeenCalledTimes(1);
  tap(right);
  expect(sels(onCheck)).toEqual([[wrong], [right]]);
  tap(q.x.b.findIndex((v) => v > 0));
  expect(onCheck).toHaveBeenCalledTimes(2);
  expect(onChange).not.toHaveBeenCalled();
});

it('several squares: a tap adds one or takes it away, and none of them is the answer until Check', () => {
  const q = buildDrillTask(S.HIDDEN_SUBSET, 'find', 'drill', 0);
  expect(findOne(q)).toBe(false);
  const [a = -1, b = -1] = answer(q);
  const { onChange, onCheck, show, tap } = ask(q);
  // the board is searched once for a tap
  expect(tap(a)).toBe(1);
  show({ ...q, sel: new Set([a]) });
  tap(b);
  tap(a);
  expect(sels(onChange)).toEqual([[a], [a, b], []]);
  expect(onCheck).not.toHaveBeenCalled();
});

it('Spot, where it says how many: the last square is the answer', () => {
  const q = spotQuestion(spotBoard(catalog, S.XWING, 2, 0));
  const all = answer(q),
    last = all.at(-1) ?? -1;
  const { onChange, onCheck, show, tap } = ask({ ...q, sel: new Set(all.slice(0, 2)) });
  tap(all[2] ?? -1);
  expect(sels(onChange)).toEqual([all.slice(0, 3)]);
  show({ ...q, sel: new Set(all.slice(0, 3)) });
  tap(last);
  expect(sels(onCheck)).toEqual([all]);
});

it('a right answer stays, switched off: the focus goes to Next even while the browser still calls it focused', () => {
  const q = buildDrillTask(S.HIDDEN_SINGLE, 'explain', 'drill', 0, 0);
  const { onCheck, show } = ask(q);
  const text = (q.opts?.all ?? []).find((o) => o.right)?.text ?? '';
  const choice = [...document.querySelectorAll<HTMLButtonElement>('.ask-choice')].find((c) =>
    c.textContent.includes(text),
  );
  act(() => {
    choice?.focus();
  });
  if (choice) fireEvent.click(choice);
  const [checked] = onCheck.mock.calls[0] ?? [];
  if (!checked) throw new Error('not checked');
  show({ ...checked, state: 'right' });
  expect(document.querySelector('.ask-choice.is-right')?.matches(':disabled')).toBe(true);
  expect(document.activeElement?.textContent).toMatch(/^Next/);
});
