import { expect, it } from 'vitest';
import { playEnter, playHistory, startPlay } from './play';

it('keeps old full-notes snapshots intact and shares untouched history', async () => {
  const prefs = { auto: false, marks: false };
  let g = await startPlay(0, 0, 'coach', prefs);
  g.noteMode = true;
  g.selected = g.given.indexOf(0);
  for (let i = 0; i < 81; i++) g = playEnter(g, 1, prefs, i);
  expect(g.undo).toHaveLength(81);
  const before = structuredClone(g);
  const moved = playEnter(g, 2, prefs, 100);
  const undone = playHistory(moved, 'undo');
  expect(undone.data).toEqual(g.data);
  expect(playHistory(undone, 'redo').data).toEqual(moved.data);
  expect(g).toEqual(before);
  expect(moved.undo[0]).toBe(g.undo[1]);
});
