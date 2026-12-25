// With Show mistakes off, a number goes in without a search for why it's right: the search is quick for the right number
// and long for a wrong one, so the wait would tell them apart.
import { expect, it, vi } from 'vitest';
import { playEnter, playWhy, startPlay } from '.';
import * as moves from './solver';

const P = { auto: false, marks: false };
const R1C8 = 7;

it('mistakes hidden: a right number and a wrong one that fits do the same work and leave the same record', async () => {
  const g = { ...(await startPlay(3, 0, 'free')), selected: R1C8, paused: false };
  expect(g.solution[R1C8]).toBe(4);
  const search = vi.spyOn(moves, 'candidates');
  const put = (n: number) => {
    search.mockClear();
    const { data } = playEnter(g, n, P, 1, true);
    const { b, notes, corner, center, mistakes, ...rest } = data;
    expect([b[R1C8], mistakes, notes.length, corner.length, center.length]).toEqual([n, n === 4 ? 0 : 1, 81, 81, 81]);
    return { rest, searches: search.mock.calls.length };
  };
  const right = put(4);
  expect(put(5)).toEqual(right);
  expect(right.rest.log).toEqual([]);
});
it('the coach still says why, when asked', async () => {
  const g = { ...(await startPlay(3, 0, 'coach')), selected: R1C8, paused: false };
  const hidden = { ...playEnter(g, 4, P, 1, true), selected: R1C8 },
    shown = { ...playEnter(g, 4, P, 1), selected: R1C8 };
  expect(playWhy(hidden, P)?.text).toBe(playWhy(shown, P)?.text);
});
