import { render } from '@testing-library/react';
import { expect, it } from 'vitest';
import { S } from '../engine';
import { ItemRow } from './Rows';

it('there’s a space between a row’s name and what’s beside it, outside the small words (F9)', () => {
  // inside them it's lost where they're a box of their own, beside a skill's picture
  const { container } = render(<ItemRow title="Naked singles" note="2 weeks ago" pic={S.NAKED_SINGLE} />);
  expect(container.querySelector('small')?.textContent).toBe('2 weeks ago');
  expect(container.querySelector('.ui-item-text')?.textContent).toBe('Naked singles 2 weeks ago');
});
