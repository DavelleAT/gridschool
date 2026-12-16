import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// One word for progress (design review M11): Learn says "learned", so Today and Keep sharp say it too
describe('progress wording', () => {
  it('says "learned skills", never "finished skills", in what players read', () => {
    for (const f of ['src/engine/today.ts', 'src/screens/learn/Keep.tsx', 'src/screens/learn/LearnPath.tsx']) {
      const code = readFileSync(f, 'utf8')
        .split('\n')
        .filter((l) => !/^\s*(\/\/|\*|\/\*)/.test(l))
        .join('\n');
      expect(code, f).not.toMatch(/finished skills?/);
    }
  });
  // review 4 C9 + F13: the count says "mastered", as the Mastered screen does; the save's own learned flag (Watch
  // done) keeps its name in code, but no screen calls anything "learned"
  it('says "mastered", never "learned", for the progress count and its skills', () => {
    for (const f of [
      'src/engine/today.ts',
      'src/screens/learn/Keep.tsx',
      'src/screens/learn/LearnPath.tsx',
      'src/screens/TodayScreen.tsx',
      'src/ui/PathNode.tsx',
    ]) {
      const code = readFileSync(f, 'utf8')
        .split('\n')
        .filter((l) => !/^\s*(\/\/|\*|\/\*)/.test(l))
        .join('\n');
      // a string, template or JSX text that says learned (code names like L.learned or masteredCount don't count)
      expect(code, f).not.toMatch(/['`>][^'`<\n]*\blearned\b[^'`<\n]*['`<]/);
      expect(code, f).not.toMatch(/\}\s*learned\b/);
    }
  });
});

describe('mistakes (D8)', () => {
  it('Use it calls them mistakes, as Play and Practice do', async () => {
    const { useItSolvedSummary, useItCreditText, S } = await import('./index');
    const one = useItSolvedSummary(S.HIDDEN_SINGLE, { counted: true, mistakes: 1, hints: 0 }, {});
    expect(one.stats[0]?.label).toBe('mistake');
    const two = useItSolvedSummary(S.HIDDEN_SINGLE, { counted: true, mistakes: 2, hints: 0 }, {});
    expect(two.stats[0]?.label).toBe('mistakes');
    expect(useItCreditText({ counted: false, mistakes: 4 })).toBe(
      'Try it again with fewer than 4 mistakes to count it.',
    );
  });
});
