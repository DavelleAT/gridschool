import { cleanup, render } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import { ORDER } from '../engine';
import { SkillPic } from './SkillPic';

afterEach(cleanup);

it('every skill, the checkpoint and How sudoku works has a picture of its own', () => {
  const pictures = [...ORDER, 'check' as const, 'intro' as const].map(
    (t) => render(<SkillPic t={t} />).container.innerHTML,
  );
  expect(pictures.every((p) => p.includes('<svg'))).toBe(true);
  expect(new Set(pictures).size).toBe(pictures.length);
});
