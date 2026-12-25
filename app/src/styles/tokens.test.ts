// Reads tokens.css itself and checks the pairs the design depends on, in both themes. A token change that breaks
// contrast fails here before anyone sees it.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { contrast, over, parseColor } from './contrast';

// read from disk: under Vitest a CSS import (even ?raw) comes back empty. Tests run from app/.
const css = readFileSync(resolve(process.cwd(), 'src/styles/tokens.css'), 'utf8');

function block(selector: string): Record<string, string> {
  const start = css.indexOf(selector + ' {');
  if (start < 0) throw new Error(`No block for ${selector}`);
  const body = css.slice(css.indexOf('{', start) + 1, css.indexOf('\n}', start));
  const out: Record<string, string> = {};
  for (const m of body.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)) {
    if (m[1] && m[2]) out[m[1]] = m[2].trim();
  }
  return out;
}

const light = block(":root,\n[data-theme='light']");
const dark = { ...light, ...block("[data-theme='dark']") };
const themes = { light, dark } as const;

const v = (t: Record<string, string>, name: string): string => {
  const val = t[name];
  if (!val) throw new Error(`Missing ${name}`);
  return val;
};

describe.each(Object.entries(themes))('%s tokens', (_name, t) => {
  it('defines every color in both themes', () => {
    for (const key of Object.keys(light)) expect(t[key], key).toBeDefined();
  });
  // words and numbers: 4.5:1 at least, the page's own 7:1
  it.each([
    ['--ink', '--paper', 7],
    ['--ink', '--wash', 7],
    ['--ink', '--cell', 7],
    ['--ink-2', '--paper', 4.5],
    ['--ink-2', '--wash', 4.5],
    ['--field-ink', '--field', 4.5],
    ['--seen-ink', '--seen', 4.5],
    ['--open-ink', '--open', 4.5],
    ['--open-ink', '--open-press', 4.5],
    ['--bad-ink', '--bad', 7],
    ['--d1i', '--d1', 4.5],
    ['--d2i', '--d2', 4.5],
    ['--d3i', '--d3', 4.5],
    ['--d4i', '--d4', 4.5],
    ['--d5i', '--d5', 4.5],
  ])('%s on %s is at least %s:1', (fg, bg, min) => {
    expect(contrast(v(t, fg), v(t, bg))).toBeGreaterThanOrEqual(min);
  });
  // Solved's tiles (Play.css .play-won-tile): a skill they know on the page's color, or on a quiet one while another
  // plays; a new one in its level's tone, above; and the chosen one, ink with the page's color for its words
  it.each([
    ['--ink', '--paper'],
    ['--ink', '--wash'],
    ['--paper', '--ink'],
  ])('a skill’s tile: %s on %s is at least 7:1', (fg, bg) => {
    expect(contrast(v(t, fg), v(t, bg))).toBeGreaterThanOrEqual(7);
  });
  // a square keeps its number and notes readable whatever it is: plain, looked along, near, open
  it.each(['--cell', '--beam', '--peer', '--open-soft'])('given numbers and yours read on %s', (fill) => {
    expect(contrast(v(t, '--ink'), v(t, fill))).toBeGreaterThanOrEqual(4.5);
    expect(contrast(v(t, '--mine'), v(t, fill))).toBeGreaterThanOrEqual(4.5);
  });
  // shapes that carry meaning on their own: 3:1
  it.each([
    ['--open', '--paper'],
    ['--open', '--wash'],
    ['--rule', '--field'],
    ['--ink-2', '--cell'],
  ])('%s shows on %s', (fg, bg) => {
    expect(contrast(v(t, fg), v(t, bg))).toBeGreaterThanOrEqual(3);
  });
  it('tab labels read on the bar, whatever is under it', () => {
    const bar = parseColor(v(t, '--glass'));
    if (!bar) throw new Error('unreadable bar color');
    for (const under of ['--paper', '--field', '--open', '--ink', '--d5']) {
      const page = parseColor(v(t, under));
      if (!page) throw new Error(`unreadable ${under}`);
      const [r, g, b] = over(bar, page);
      expect(contrast(v(t, '--ink'), `rgb(${String(r)}, ${String(g)}, ${String(b)})`), under).toBeGreaterThanOrEqual(
        4.5,
      );
    }
  });
});
