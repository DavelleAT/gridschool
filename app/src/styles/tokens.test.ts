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
  it.each([
    ['--ink', '--bg', 7],
    ['--ink', '--surface', 7],
    ['--muted', '--bg', 4.5],
    ['--muted', '--surface', 4.5],
    ['--grape-ink', '--bg', 4.5],
    ['--grape-ink', '--surface', 4.5],
    ['--tomato', '--surface', 4.5],
    ['--mint-ink', '--surface', 4.5],
    ['--given', '--board', 7],
    ['--user', '--board', 4.5],
    ['--note', '--cell-peer', 4.5],
    ['--note', '--cell-same', 4.5],
    ['--tab-on-ink', '--tab-on', 4.5],
    ['--board-box', '--board', 3],
    ['--sw-off', '--surface', 3],
    ['--sw-on', '--surface', 3],
  ])('%s on %s is at least %s:1', (fg, bg, min) => {
    expect(contrast(v(t, fg), v(t, bg))).toBeGreaterThanOrEqual(min);
  });
  // the row, column and box band carries every number, note and line on the board (Q6: teal in dark)
  it.each([
    ['--given', 4.5],
    ['--user', 4.5],
    ['--wrong-ink', 4.5],
    ['--board-dim-ink', 4.5],
    ['--board-line', 3],
    ['--chain', 3],
  ])('%s on the peer band is at least %s:1', (fg, min) => {
    expect(contrast(v(t, fg), v(t, '--cell-peer'))).toBeGreaterThanOrEqual(min);
  });
  it.each(['--sun', '--mint', '--tang', '--cell-sel', '--blue-sticker'])('ink text on %s is at least 4.5:1', (fill) => {
    expect(contrast(v(light, '--ink-fixed'), v(t, fill))).toBeGreaterThanOrEqual(4.5);
  });
  it('tab labels read on the pill (over the page)', () => {
    // the pill is 97% see-through-ish: lay it over the page background first
    const pill = parseColor(v(t, '--tabbar'));
    const page = parseColor(v(t, '--bg'));
    if (!pill || !page) throw new Error('unreadable pill or page color');
    const [r, g, b] = over(pill, page);
    expect(contrast(v(t, '--tab-ink'), `rgb(${r}, ${g}, ${b})`)).toBeGreaterThanOrEqual(4.5);
  });
});

it('white text sits on grape-deep in light (Mastered, light tab)', () => {
  expect(contrast('#ffffff', v(light, '--grape-deep'))).toBeGreaterThanOrEqual(4.5);
});

// Q6 (owner's pick A from the dark mock): the dark band is teal, clearly a color and about 1.6:1 on the board (the
// old #272c4a was 1.22:1 with no hue)
it('dark: the row, column and box band is the teal, 1.6:1 on the board', () => {
  expect(v(dark, '--cell-peer')).toBe('#16474a');
  expect(contrast(v(dark, '--cell-peer'), v(dark, '--board'))).toBeGreaterThanOrEqual(1.55);
  expect(v(dark, '--board-dim-ink')).toBe('#a7adc5');
});
