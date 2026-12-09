import { describe, expect, it } from 'vitest';
import { contrast, parseColor, rate } from './contrast';

describe('contrast', () => {
  it('reads hex and rgb colors', () => {
    expect(parseColor('#fff')).toEqual([255, 255, 255, 1]);
    expect(parseColor('#1c1838')).toEqual([28, 24, 56, 1]);
    expect(parseColor('rgba(255, 255, 255, .97)')).toEqual([255, 255, 255, 0.97]);
    expect(parseColor('rgb(10 20 30 / 50%)')).toEqual([10, 20, 30, 0.5]);
    expect(parseColor('var(--x)')).toBeNull();
  });
  it('gives the known WCAG ratios', () => {
    expect(contrast('#000000', '#ffffff')).toBeCloseTo(21, 5);
    expect(contrast('#ffffff', '#ffffff')).toBeCloseTo(1, 5);
    expect(contrast('#777777', '#ffffff')).toBeCloseTo(4.48, 2);
  });
  it('is the same either way round', () => {
    expect(contrast('#5f5a7d', '#f5f3fb')).toBeCloseTo(contrast('#f5f3fb', '#5f5a7d'), 10);
  });
  it('lays see-through text over the background', () => {
    expect(contrast('rgba(0,0,0,0)', '#ffffff')).toBeCloseTo(1, 5);
  });
  it('rates ratios', () => {
    expect(rate(7.2)).toBe('AAA');
    expect(rate(4.6)).toBe('AA');
    expect(rate(3.1)).toBe('AA large');
    expect(rate(2)).toBe('fail');
  });
});
