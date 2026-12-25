// The Tune sounds as drawn: at their level, their length, with no clicks, and never loud enough to distort.
import { describe, expect, it } from 'vitest';
import type { SoundName } from '../sound';
import { LEVEL, draw, level, type Ask } from './tune';

const ROW = [4, 3, 9, 5, 2, 7, 8, 1, 6];
const ask = (name: SoundName, of: Partial<Ask> = {}): Ask => ({ name, n: 5, step: 0, row: ROW, take: 0, ...of });
const peakOf = (x: Float32Array) => x.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
const db = (x: number) => 20 * Math.log10(x + 1e-12);
/** Seconds until it stays 40 dB under its peak: when you stop hearing it. */
const lasts = (x: Float32Array, sr: number) => {
  const quiet = peakOf(x) / 100;
  return (x.findLastIndex((v) => Math.abs(v) >= quiet) + 1) / sr;
};

/** The lengths in the sound report the owner picked Tune from. */
const LENGTH: Record<SoundName, number> = {
  tap: 0.05,
  place: 0.29,
  right: 0.51,
  wrong: 0.24,
  unit: 1.15,
  solved: 4.1,
  best: 4.2,
  mastered: 2.9,
};
const NAMES = Object.keys(LENGTH) as SoundName[];

describe.each([48000, 44100])('Tune at %i', (sr) => {
  it.each(NAMES)('%s: level, length, no clicks, room to spare', (name) => {
    const x = draw(ask(name), sr);
    expect(level(x, sr)).toBeCloseTo(LEVEL[name], 1);
    expect(Math.abs(lasts(x, sr) - LENGTH[name])).toBeLessThan(LENGTH[name] > 2 ? 0.1 : 0.02);
    expect(db(peakOf(x))).toBeLessThan(-12);
    // starts from nothing, ends in nothing
    expect(Math.abs(x[0] ?? 1)).toBeLessThan(1e-6);
    expect(db(peakOf(x.slice(-Math.round(sr * 0.002))) / peakOf(x))).toBeLessThan(-90);
  });
});

describe('every number', () => {
  const digits = [1, 2, 3, 4, 5, 6, 7, 8, 9];
  const same = (a: Float32Array, b: Float32Array) => a.length === b.length && a.every((v, i) => v === b[i]);
  it.each(['place', 'right', 'wrong', 'solved'] as const)('%s has its own sound for each, all at one level', (name) => {
    const all = digits.map((n) => draw(ask(name, { n }), 24000));
    all.forEach((x, i) => {
      expect(level(x, 24000)).toBeCloseTo(LEVEL[name], 1);
      expect(db(peakOf(x))).toBeLessThan(-12);
      // a muted 8 is the same string as a muted 3
      if (name !== 'wrong') for (const y of all.slice(i + 1)) expect(same(x, y)).toBe(false);
    });
  });
  it('is drawn the same every time', () => {
    expect(same(draw(ask('place', { n: 3 }), 48000), draw(ask('place', { n: 3 }), 48000))).toBe(true);
  });
  it('a row plays its own numbers, and right ones in a row their own chords', () => {
    expect(same(draw(ask('unit'), 24000), draw(ask('unit', { row: [...ROW].reverse() }), 24000))).toBe(false);
    const steps = [0, 1, 2, 3, 4].map((step) => draw(ask('right', { step }), 24000));
    expect(steps.slice(1, 4).some((x) => same(x, steps[0] ?? x))).toBe(false);
    expect(same(steps[4] ?? new Float32Array(1), steps[0] ?? new Float32Array(2))).toBe(true);
  });
});
