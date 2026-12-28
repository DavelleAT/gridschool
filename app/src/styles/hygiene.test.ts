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

  it('!important only in the global overrides: [hidden], motion off', () => {
    const allowed = new Set(['styles/base.css']);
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

  it('one Solved, and one place that opens eyes', () => {
    const tsx = files(SRC, /\.tsx$/).filter((p) => !p.includes('.test.'));
    const uses = (what: RegExp) => tsx.filter((p) => what.test(readFileSync(p, 'utf8'))).map(rel);
    expect(uses(/<SolvedStage/).sort()).toEqual(['screens/intro/FirstSudoku.tsx', 'screens/learn/UseIt.tsx']);
    // Play's Solved can play the puzzle's skills again, and a dare's ending has two times, so they lay themselves out; the
    // win is the same one
    expect(uses(/= useWin\(/).sort()).toEqual([
      'screens/dare/Ending.tsx',
      'screens/play/PlaySolved.tsx',
      'ui/stage/SolvedStage.tsx',
    ]);
    // the board counts the pairs (openEyes, never more than two); no screen draws its own but the number you push in a
    // lesson, which lies over the board (steps.test.ts counts it as a pair), and About, which has no board (owner, 12/25)
    expect(uses(/<Eyes/).sort()).toEqual([
      'screens/learn/PushNumbers.tsx',
      'screens/settings/AboutPage.tsx',
      'ui/board/Board.tsx',
    ]);
    expect(uses(/<ClosedEyes/).sort()).toEqual(['screens/play/PlayPaused.tsx', 'ui/board/Board.tsx']);
  });

  // D22: the number face is wide and heavy; under 14px it's the reading face
  it('no Unbounded under 14px', () => {
    const found = css
      .filter((p) => !rel(p).startsWith('dev/'))
      .flatMap((p) =>
        [...readFileSync(p, 'utf8').matchAll(/font: \d+ (?:var\(--fs-1[23]\)|1[0-3](?:\.\d+)?px)[^;]*--num\)/g)].map(
          (m) => `${rel(p)}: ${m[0]}`,
        ),
      );
    expect(found).toEqual([]);
  });

  it('one style of link: every underlined link is the reading face, 3px off its line', () => {
    const text = css.map((p) => readFileSync(p, 'utf8')).join('\n');
    const links = [...text.matchAll(/\{[^{}]*text-decoration: underline;[^{}]*\}/g)].map((m) => m[0]);
    expect(links.length).toBeGreaterThan(1);
    for (const l of links) {
      expect(l).not.toContain('--num');
      expect(l).not.toContain('text-decoration-thickness');
    }
  });

  it('what a page or a sheet asks of the whole window, a picture of it leaving (src/motion) can’t ask', () => {
    const asks = css.flatMap((p) =>
      [...readFileSync(p, 'utf8').matchAll(/(?:^|[\s,(])(?::root|html|body)(?:[^\s{},]|, )*?:has\([^{}]*/gm)].map(
        (m) => ({
          p: rel(p),
          m: m[0].trim(),
        }),
      ),
    );
    expect(asks.length).toBeGreaterThan(5);
    expect(asks.filter(({ m }) => !/:has\(:where\((#root|body)\) /.test(m))).toEqual([]);
  });
});
