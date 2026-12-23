// The codebase rules (audit B): colors only from tokens.css, !important only where it must win everywhere, and one
// copy of each piece of app-wide behavior. Read from the source files, so a slip fails here, not in review.
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const SRC = join(import.meta.dirname, '..');
function files(dir: string, ext: RegExp): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((d) => {
    const p = join(dir, d.name);
    if (d.isDirectory()) return d.name === 'dev' ? [] : files(p, ext);
    return ext.test(d.name) ? [p] : [];
  });
}
const css = files(SRC, /\.css$/);
const rel = (p: string) => p.slice(SRC.length + 1);

describe('codebase rules (audit B)', () => {
  it('prefixes shared tool, number pad and navigation selectors', () => {
    expect(css.filter((p) => /\.(tools|rail|pad)\b/.test(readFileSync(p, 'utf8'))).map(rel)).toEqual([]);
  });
  it('no hex colors outside tokens.css', () => {
    const found = css
      .filter((p) => !p.endsWith('tokens.css'))
      .flatMap((p) =>
        readFileSync(p, 'utf8')
          .split('\n')
          .flatMap((line, k) =>
            /#[0-9a-fA-F]{3,8}\b/.test(line) ? [`${rel(p)}:${String(k + 1)}: ${line.trim()}`] : [],
          ),
      );
    expect(found).toEqual([]);
  });

  it('one layer scale (B1): z-index is a --z token, or -1 to 3 for a box stacking its own parts', () => {
    const found = css.flatMap((p) =>
      readFileSync(p, 'utf8')
        .split('\n')
        .flatMap((line, k) => {
          const m = /z-index:\s*([^;]+);/.exec(line);
          if (!m) return [];
          const v = (m[1] ?? '').trim();
          const ok = /^(auto|-1|[0-3])$/.test(v) || /^(calc\()?var\(--z-[a-z]+\)( [-+] \d+\))?$/.test(v);
          return ok ? [] : [`${rel(p)}:${String(k + 1)}: ${line.trim()}`];
        }),
    );
    expect(found).toEqual([]);
  });

  it('!important only in the global overrides: [hidden], motion off, Pip held still', () => {
    const allowed = new Set(['styles/base.css', 'ui/pip/Pip.css']);
    const found = css.filter((p) => !allowed.has(rel(p)) && readFileSync(p, 'utf8').includes('!important')).map(rel);
    expect(found).toEqual([]);
  });

  it('one save-failed toast and one toast provider for the whole app', () => {
    const tsx = files(SRC, /\.tsx$/).filter((p) => !p.includes('.test.'));
    const defs = tsx.filter((p) => /function SaveFailedToast\b/.test(readFileSync(p, 'utf8'))).map(rel);
    expect(defs).toEqual(['screens/states/AppStates.tsx']);
    const providers = tsx.filter((p) => /^\s*<ToastProvider>/m.test(readFileSync(p, 'utf8'))).map(rel);
    expect(providers).toEqual(['shell/App.tsx']);
  });

  it('one mint wave for a solved board, in Board.css; Play and the intro use it (R6 Codex #8)', () => {
    const waves = css.flatMap((p) =>
      [...readFileSync(p, 'utf8').matchAll(/@keyframes ([\w-]+) \{\s*\d+% \{\s*background: var\(--mint\);/g)].map(
        (m) => `${rel(p)}: ${m[1] ?? ''}`,
      ),
    );
    expect(waves).toEqual(['ui/board/Board.css: board-wave']);
    const tsx = (p: string) => readFileSync(join(SRC, p), 'utf8');
    expect(tsx('screens/play/PlaySolved.tsx')).toMatch(/className="play-solved-board board-wave"/);
    expect(tsx('screens/intro/IntroScreen.tsx')).toMatch(/'intro-solved-board board-wave'/);
  });

  // D22: the display face is for headings and buttons; under 14px it's the body face
  it('no Bricolage under 14px', () => {
    const found = css
      .filter((p) => !rel(p).startsWith('dev/'))
      .flatMap((p) =>
        [
          ...readFileSync(p, 'utf8').matchAll(/font: \d+ (?:var\(--fs-1[23]\)|1[0-3](?:\.\d+)?px)[^;]*--f-display\)/g),
        ].map((m) => `${rel(p)}: ${m[0]}`),
      );
    expect(found).toEqual([]);
  });

  it('one style of link: every underlined link is the body face, 3px off its line', () => {
    const text = css.map((p) => readFileSync(p, 'utf8')).join('\n');
    const links = [...text.matchAll(/\{[^{}]*text-decoration: underline;[^{}]*\}/g)].map((m) => m[0]);
    expect(links.length).toBeGreaterThan(5);
    for (const l of links) {
      expect(l).not.toContain('--f-display');
      expect(l).not.toContain('text-decoration-thickness');
    }
  });
});
