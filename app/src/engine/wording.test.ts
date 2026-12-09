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
});
