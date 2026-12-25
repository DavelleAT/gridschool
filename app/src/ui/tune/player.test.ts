// Playing: many quick ones never pile up, a win bows out for what comes next, and nothing plays late.
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { Ask } from './tune';

const drawn: Ask[] = [];
vi.mock('./tune', () => ({
  draw: (ask: Ask) => {
    drawn.push(ask);
    return new Float32Array(8);
  },
}));

interface Src {
  start: ReturnType<typeof vi.fn>;
  stop: ReturnType<typeof vi.fn>;
}
let srcs: Src[] = [];
const ctx = {
  state: 'running',
  currentTime: 0,
  sampleRate: 48000,
  destination: {},
  createGain: () => ({
    gain: { setValueAtTime: vi.fn(), linearRampToValueAtTime: vi.fn() },
    connect: (x: unknown) => x,
    disconnect: vi.fn(),
  }),
  createBufferSource: () => {
    const s = { start: vi.fn(), stop: vi.fn(), connect: (x: unknown) => x };
    srcs.push(s);
    return s;
  },
};
const c = ctx as unknown as AudioContext;
const soon = () => performance.now() + 5000;
const ringing = () => srcs.filter((s) => !s.stop.mock.calls.length).length;

let player: typeof import('./player');
beforeEach(async () => {
  vi.resetModules();
  vi.stubGlobal(
    'AudioBuffer',
    class {
      copyToChannel = vi.fn();
    },
  );
  srcs = [];
  drawn.length = 0;
  ctx.state = 'running';
  player = await import('./player');
});

afterEach(() => {
  // its drawing ahead ends with it
  player.hush();
  vi.unstubAllGlobals();
});

it('twenty quick numbers ring four at most', async () => {
  for (let k = 0; k < 20; k++) await player.play(c, [{ name: 'right', n: (k % 9) + 1, step: k }], soon());
  expect(srcs).toHaveLength(20);
  expect(ringing()).toBe(4);
});
it('a win bows out when something else plays, or its board goes', async () => {
  await player.play(c, [{ name: 'solved', n: 4 }], soon());
  await player.play(c, [{ name: 'tap' }], soon());
  expect(srcs.map((s) => s.stop.mock.calls.length)).toEqual([1, 0]);
  await player.play(c, [{ name: 'best', n: 4 }], soon());
  player.endWin();
  expect(srcs.map((s) => s.stop.mock.calls.length)).toEqual([1, 0, 1]);
});
it('a win still being drawn never starts once its board goes', async () => {
  const win = player.play(c, [{ name: 'solved', n: 4 }], soon());
  player.endWin();
  await win;
  expect(srcs).toHaveLength(0);
});
it('a win still being drawn never starts once something else plays', async () => {
  const win = player.play(c, [{ name: 'solved', n: 4 }], soon());
  await Promise.all([win, player.play(c, [{ name: 'tap' }], soon())]);
  expect(srcs).toHaveLength(1);
  expect(ringing()).toBe(1);
});
it('a sound asked for before a win doesn’t call the win off', async () => {
  const tap = player.play(c, [{ name: 'tap' }], soon());
  await Promise.all([tap, player.play(c, [{ name: 'solved', n: 4 }], soon())]);
  expect(ringing()).toBe(2);
});
it('when the audio stops, what’s playing or still to come is gone at once, not kept for later', async () => {
  await player.play(
    c,
    [
      { name: 'right', n: 3, at: 0.01 },
      { name: 'right', n: 5, at: 0.31 },
    ],
    soon(),
  );
  const coming = player.play(c, [{ name: 'unit' }], soon());
  player.drop();
  await coming;
  expect(srcs).toHaveLength(2);
  // no time given: now, not after a fade the stopped clock would hold back
  expect(srcs.map((s) => s.stop.mock.calls)).toEqual([[[]], [[]]]);
  await player.play(c, [{ name: 'tap' }], soon());
  expect(ringing()).toBe(1);
});
it('draws nothing until it’s told to, stops when switched off, and goes on when it’s back', async () => {
  const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
  await wait(40);
  expect(drawn).toHaveLength(0);
  player.begin();
  await wait(40);
  player.hush();
  await wait(20);
  const some = drawn.length;
  expect(some).toBeGreaterThan(0);
  expect(some).toBeLessThan(20);
  await wait(60);
  expect(drawn).toHaveLength(some);
  player.begin();
  await wait(60);
  expect(drawn.length).toBeGreaterThan(some);
});
it('late, asleep or switched off, it stays silent', async () => {
  await player.play(c, [{ name: 'tap' }], performance.now() - 1);
  const off = player.play(c, [{ name: 'tap' }], soon());
  player.hush();
  await off;
  const asleep = player.play(c, [{ name: 'solved', n: 1 }], soon());
  ctx.state = 'interrupted';
  await asleep;
  expect(srcs).toHaveLength(0);
});
it('a number is drawn once, for every place it’s used', async () => {
  for (let k = 0; k < 3; k++) await player.play(c, [{ name: 'place', n: 6 }], soon());
  expect(drawn.filter((a) => a.name === 'place' && a.n === 6)).toHaveLength(1);
});
it('once ready, it starts in the tap itself, not after the board is drawn again', async () => {
  await player.play(c, [{ name: 'place', n: 6 }], soon());
  void player.play(c, [{ name: 'place', n: 6 }], soon());
  expect(srcs).toHaveLength(2);
});
it('the last number and the row reach the drawing', async () => {
  const row = [1, 2, 3, 4, 5, 6, 7, 8, 9];
  await player.play(c, [{ name: 'solved', n: 8 }], soon());
  await player.play(c, [{ name: 'unit', n: 8, row }], soon());
  expect(drawn).toContainEqual({ name: 'solved', n: 8, step: 0, row: [], take: 0 });
  expect(drawn).toContainEqual(expect.objectContaining({ name: 'unit', row }));
});
