// D18: icons that each mean one thing.
import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { S } from '../../engine';
import { IconClock, IconFlag, IconPlay, IconStar, IconToday } from '../../ui/icons';
import { SkillGlyph } from '../skillGlyph';
import { SkillIcon } from './SkillIcon';

const html = (el: React.ReactElement) => render(el).container.innerHTML;

describe('icons (D18)', () => {
  it('Scanning is the offset-print scan: a dotted scan line to the sun square, the line over the color', () => {
    const scan = html(<SkillIcon t={S.SCAN} />);
    expect(scan).toMatch(/stroke-dasharray="0\.1 3\.4"/);
    expect(scan).toMatch(/class="ic-fill" transform="translate\(1\.3 1\.3\)"><rect class="pf-sun"/);
  });
  it('the Basics, X-Wing and Simple Coloring are offset print; the tabs and tools are too', () => {
    for (const t of [S.SCAN, S.NOTES, S.ELIM, S.NAKED_SINGLE, S.HIDDEN_SINGLE, S.XWING])
      expect(html(<SkillIcon t={t} />)).toMatch(/ic-fill/);
    expect(html(<IconToday />)).toMatch(/pf-sun/);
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
  it('review2 #8: Today draws each Basics skill with the Learn path’s icon (Scanning zooms in there too)', () => {
    const inner = (el: React.ReactElement) => render(el).container.querySelector('svg')?.innerHTML;
    for (const t of [S.SCAN, S.NOTES, S.ELIM, S.NAKED_SINGLE, S.HIDDEN_SINGLE])
      expect(inner(<SkillGlyph t={t} />)).toBe(inner(<SkillIcon t={t} />));
    expect(html(<SkillGlyph t={S.SCAN} />)).not.toMatch(/M8\.5 10\.5h4"/);
  });
});
