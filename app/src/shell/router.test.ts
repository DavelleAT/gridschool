import { describe, expect, it } from 'vitest';
import { hrefFor, parseHash } from './router';

describe('router', () => {
  it('reads each screen', () => {
    expect(parseHash('#/today')).toEqual({ screen: 'today', rest: [] });
    expect(parseHash('#/learn')).toEqual({ screen: 'learn', rest: [] });
    expect(parseHash('#/play')).toEqual({ screen: 'play', rest: [] });
    expect(parseHash('#/settings')).toEqual({ screen: 'settings', rest: [] });
  });
  it('keeps the extra parts', () => {
    expect(parseHash('#/learn/skill-3/watch')).toEqual({ screen: 'learn', rest: ['skill-3', 'watch'] });
    expect(parseHash('#learn/a%20b')).toEqual({ screen: 'learn', rest: ['a b'] });
  });
  it('sends anything unknown to Today', () => {
    expect(parseHash('')).toEqual({ screen: 'today', rest: [] });
    expect(parseHash('#/')).toEqual({ screen: 'today', rest: [] });
    expect(parseHash('#/nope/x')).toEqual({ screen: 'today', rest: [] });
  });
  it('a fragment with a broken escape (an old bookmark could carry any) is unknown too, never an error', () => {
    for (const h of ['#%', '#%zz', '#/learn/%E0%A4%A', '#/play/%'])
      expect(parseHash(h)).toEqual({ screen: 'today', rest: [] });
  });
  it('builds links that read back the same', () => {
    expect(hrefFor('learn', 'a b')).toBe('#/learn/a%20b');
    expect(parseHash(hrefFor('play', 'x/y'))).toEqual({ screen: 'play', rest: ['x/y'] });
  });
});

it('a puzzle’s link with a broken end still has its puzzle', () => {
  expect(parseHash('#/from/abc/d%E0%A4%A')).toEqual({ screen: 'from', rest: ['abc', 'd%E0%A4%A'] });
  expect(parseHash('#/from/abc/dXY')).toEqual({ screen: 'from', rest: ['abc', 'dXY'] });
});
