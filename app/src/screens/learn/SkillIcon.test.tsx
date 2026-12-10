// D18: icons that each mean one thing.
import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { S } from '../../engine';
import { IconClock, IconFlag, IconPlay, IconStar, IconToday } from '../../ui/icons';
import { SkillIcon } from './SkillIcon';

const html = (el: React.ReactElement) => render(el).container.innerHTML;

describe('icons (D18)', () => {
  it('Scanning is a magnifier zooming in: a plus, not a minus', () => {
    expect(html(<SkillIcon t={S.SCAN} />)).toMatch(/M8\.5 10\.5h4M10\.5 8\.5v4/);
  });
  it('Hidden singles has its own icon, not the Play tab’s grid', () => {
    const hidden = html(<SkillIcon t={S.HIDDEN_SINGLE} />);
    expect(hidden).not.toMatch(/M9\.2 3\.5v17/);
    expect(hidden).not.toBe(html(<IconPlay />));
  });
  it('the checkpoint flag and the timer clock are not the star or the Today sun', () => {
    expect(html(<IconFlag />)).not.toBe(html(<IconStar />));
    expect(html(<IconClock />)).not.toBe(html(<IconToday />));
  });
});
