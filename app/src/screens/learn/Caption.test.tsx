import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { Caption } from './Caption';

describe('Caption: inline markers (T15)', () => {
  afterEach(cleanup);
  it('keeps a real space before a marked word, inside its span, so it can’t be dropped ("intwo")', () => {
    const { container } = render(
      <p>
        <Caption text="fit only in {gold}two squares, {red}erase" />
      </p>,
    );
    const spans = container.querySelectorAll('.cap-nw');
    expect(spans[0]?.textContent).toBe(' two');
    expect(spans[1]?.textContent).toBe(' erase');
    expect(container.textContent).toBe('fit only in two squares, erase');
  });
  it('a marker at the start has no space', () => {
    const { container } = render(<Caption text="{red}Erase it." />);
    expect(container.textContent).toBe('Erase it.');
  });
});
