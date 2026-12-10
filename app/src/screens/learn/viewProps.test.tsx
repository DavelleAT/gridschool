// D1: a strong link's notes are badges the line stops at, never a ring, a line and a square fill on one note.
import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Board } from '../../ui/board/Board';
import { viewProps, type AnyView } from './viewProps';

const EMPTY81 = Array.from({ length: 81 }, () => 0);
// squares 20 and 23 (row 3, columns 3 and 6) both have a 9 note; the link joins them
const view = (over: Partial<AnyView> = {}): AnyView => ({
  b: EMPTY81,
  m: EMPTY81.map((_, i) => (i === 20 || i === 23 ? (1 << 8) | (1 << 1) : 0)),
  given: EMPTY81,
  corner: null,
  center: null,
  key: [20, 23],
  answer: [],
  picked: [],
  outline: [2],
  links: [],
  ruled: [],
  red: [],
  marked: [],
  bad: [],
  miss: [],
  badNotes: [],
  ghost: null,
  active: -1,
  shade: [],
  chains: [[20, 23, 9, 'chain']],
  ...over,
});

describe('viewProps: strong links (D1)', () => {
  it('marks both linked notes as badges and drops the key fill on their squares', () => {
    const p = viewProps(view());
    expect(p.noteMarks?.[20]?.[9]).toBe('link');
    expect(p.noteMarks?.[23]?.[9]).toBe('link');
    const marks = p.marks as Record<number, string[]>;
    expect(marks[20]).not.toContain('key');
    expect(marks[23]).not.toContain('key');
  });

  it('draws only a line, from badge edge to badge edge, with no ring over either note', () => {
    const p = viewProps(view());
    const { container } = render(<Board {...p} readOnly label="b" />);
    expect(container.querySelectorAll('.lesson-overlay circle')).toHaveLength(0);
    const line = container.querySelector('.lesson-chain');
    expect(line).not.toBeNull();
    // the 9 note sits at the bottom right of its square: x = col + 0.025 + 0.95 * 2.5 / 3
    const noteX = (c: number) => c + 0.025 + (0.95 * 2.5) / 3;
    const x1 = Number(line?.getAttribute('x1'));
    const x2 = Number(line?.getAttribute('x2'));
    expect(x1).toBeGreaterThan(noteX(2) + 0.95 / 6);
    expect(x2).toBeLessThan(noteX(5) - 0.95 / 6);
    expect(container.querySelectorAll('.n-link')).toHaveLength(2);
  });

  it('says the link in the square’s spoken name', () => {
    const { container } = render(<Board {...viewProps(view())} />);
    expect(container.querySelector('[data-i="20"]')?.getAttribute('aria-label')).toMatch(/strong link 9/);
  });

  it('keeps an outline on the grid lines, inside the board’s frame', () => {
    const { container } = render(<Board {...viewProps(view())} readOnly label="b" />);
    const band = container.querySelector('.lesson-band');
    // row 3 (unit 2): y from 2 to 3 on the grid lines, x pulled in at the board's edges
    expect(Number(band?.getAttribute('y'))).toBe(2);
    expect(Number(band?.getAttribute('height'))).toBe(1);
    expect(Number(band?.getAttribute('x'))).toBeGreaterThan(0);
  });
});
