import { expect, it } from 'vitest';
import { playPuzzle, readBoard, S, startUseIt } from './index';
it('rejects malformed board text before solving', () => {
  for (const text of ['1x', '0'.repeat(80), '0'.repeat(82), '0'.repeat(80) + ' ', '0'.repeat(80) + 'x'])
    expect(() => readBoard(text)).toThrow(RangeError);
  expect(readBoard('012345678'.repeat(9))).toHaveLength(81);
  expect(startUseIt(S.SCAN, 0, { b: '1x' } as Parameters<typeof startUseIt>[2])).toEqual(startUseIt(S.SCAN, 0));
});
it('rejects invalid puzzle indices before loading', async () => {
  await expect(playPuzzle(4, 0)).rejects.toThrow(RangeError);
  await expect(playPuzzle(0, -1)).rejects.toThrow(RangeError);
});
