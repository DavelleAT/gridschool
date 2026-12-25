// The proof in route.test.ts, on every puzzle Use it has.
import { expect, it } from 'vitest';
import { logicOrder, pool, readBoard } from '../../engine';
import { routeOf } from './route';
import { faults } from './routeProof';

it('every replay of every Use it puzzle holds', () => {
  const boards = logicOrder.flatMap((t) => pool(t, 'apply').map((p, k) => [`${String(t)}-${String(k)}`, p.b] as const));
  expect(boards.length).toBeGreaterThan(60);
  expect(boards.flatMap(([id, b]) => faults(id, routeOf(readBoard(b))))).toEqual([]);
});
