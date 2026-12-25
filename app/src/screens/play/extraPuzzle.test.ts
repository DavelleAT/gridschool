// A link's code, as it arrives: read when it's a real one, and refused by its length before anything looks through it.
import { describe, expect, it } from 'vitest';
import { puzzleCode, readPuzzleCode } from '../../engine';
import { codeInLink } from './extraPuzzle';

describe('the code in a link', () => {
  const code = puzzleCode('123456789' + '0'.repeat(72));
  it('is read with the marks a message leaves after it', () => {
    for (const after of ['', '.', ')', '!?', '...', '”)', '>'])
      expect(readPuzzleCode(codeInLink(code + after)), after).not.toBeNull();
    expect(codeInLink(undefined)).toBe('');
  });
  it('is refused when it’s far too long, without looking through it', () => {
    expect(codeInLink('a' + '!'.repeat(80_000) + 'a')).toBe('');
    expect(codeInLink(code + '!'.repeat(200))).toBe('');
  });
});
