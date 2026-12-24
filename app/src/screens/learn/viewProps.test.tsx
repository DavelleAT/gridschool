// D1: a strong link's notes are badges the line stops at, never a ring, a line and a square fill on one note.
import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { S, boardView, nextPractice, startPractice, submitQuestion, toggleSel, type Question } from '../../engine';
import { Board } from '../../ui/board/Board';
import { chainSegments, seesSegments, unionOutline, viewProps, type AnyView } from './viewProps';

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

  it('review2 #3: breaks the line round a number and a note it would cross, and keeps the pieces between', () => {
    // the 5 notes sit in the middle of their squares, so the line from square 20 to 23 runs through 21 and 22
    const notes: number[][] = EMPTY81.map(() => []);
    notes[20] = [5];
    notes[23] = [5];
    notes[22] = [4, 6];
    const filled = EMPTY81.map((_, i) => (i === 21 ? 6 : 0));
    const segs = chainSegments(20, 23, 5, filled, notes);
    const covers = (x: number) => segs.some(([x1, , x2]) => Math.min(x1, x2) <= x && x <= Math.max(x1, x2));
    for (const [, y1, , y2] of segs) expect([y1, y2]).toEqual([2.5, 2.5]);
    // nothing over the 6 in square 21, or the 4 and 6 notes in square 22
    for (const x of [3.3, 3.5, 3.7, 4.2, 4.35, 4.65, 4.8]) expect(covers(x)).toBe(false);
    // the line still shows near both badges and in the gap between the two squares in the way
    expect(covers(2.8)).toBe(true);
    expect(covers(5.2)).toBe(true);
    expect(covers(3.95)).toBe(true);
    // with nothing in the way it's one line, badge edge to badge edge
    expect(
      chainSegments(
        20,
        23,
        5,
        EMPTY81,
        EMPTY81.map(() => []),
      ),
    ).toHaveLength(1);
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

describe('Scanning lines (D14)', () => {
  it('a "sees" line breaks at every filled square it passes, so no digit looks crossed out', () => {
    // from square 0 to square 8 along row 1; squares 3 and 4 hold digits
    const filled = EMPTY81.map((_, i) => (i === 3 || i === 4 ? 5 : 0));
    const segs = seesSegments(0, 8, filled);
    expect(segs.length).toBe(2);
    for (const [x1, , x2] of segs) for (const c of [3, 4]) expect(x2 <= c + 0.2 || x1 >= c + 0.8).toBe(true);
    expect(segs[0]?.[0]).toBeCloseTo(0.8);
    expect(segs.at(-1)?.[2]).toBeCloseTo(8.2);
  });
  it('a line starts at its own number, even with a number right beside it (D9)', () => {
    // the 7 at square 0, a 4 beside it at square 1: the line still leaves the 7, then picks up past the 4
    const filled = EMPTY81.map((_, i) => (i === 0 ? 7 : i === 1 ? 4 : 0));
    const segs = seesSegments(0, 8, filled);
    expect(segs[0]?.[0]).toBeCloseTo(0.8);
    expect(segs[0]?.[2]).toBeLessThanOrEqual(1.2);
    expect(segs.at(-1)?.[0]).toBeGreaterThanOrEqual(1.8);
    expect(segs.at(-1)?.[2]).toBeCloseTo(8.2);
  });
  it('a line breaks at a note it would cross, and only there (D9)', () => {
    // square 4 has a 5 (the middle note, on the line) and a 1 (top left, off it); square 6 only a 1
    const notes = EMPTY81.map((_, i) => (i === 4 ? [1, 5] : i === 6 ? [1] : []));
    const segs = seesSegments(0, 8, EMPTY81, notes);
    expect(segs).toHaveLength(2);
    const mid = 4.5;
    for (const [x1, , x2] of segs) expect(x2 <= mid - 0.15 || x1 >= mid + 0.15).toBe(true);
  });
  it('a slanting line breaks at a number in its way too (D9)', () => {
    // from square 0 to square 20 (row 3, column 3): square 10 sits on the way
    const filled = EMPTY81.map((_, i) => (i === 10 ? 3 : 0));
    const segs = seesSegments(0, 20, filled);
    expect(segs).toHaveLength(2);
    const d = (x: number, y: number) => Math.hypot(x - 1.5, y - 1.5);
    for (const [x1, y1, x2, y2] of segs) expect(Math.min(d(x1, y1), d(x2, y2))).toBeGreaterThanOrEqual(0.3);
  });
  it('a line to the next square still shows', () => {
    expect(seesSegments(0, 1, EMPTY81)).toHaveLength(1);
  });
  it('a line through empty squares stays whole', () => {
    expect(seesSegments(0, 72, EMPTY81)).toEqual([[0.5, 0.8, 0.5, 8.2]]);
  });
  it('a square’s row, column and box are one shaded shape with one outline, not three frames', () => {
    // row 7, column 2 and the bottom-left box (units 6, 10 and 24) all hold square 55
    const { container } = render(
      <Board {...viewProps(view({ chains: [], key: [], outline: [6, 10, 24], m: EMPTY81 }))} label="b" />,
    );
    expect(container.querySelectorAll('.lesson-band')).toHaveLength(1);
    expect(container.querySelector('.lesson-band-union')).not.toBeNull();
  });
  it('areas apart keep their own frames', () => {
    const { container } = render(
      <Board {...viewProps(view({ chains: [], key: [], outline: [0, 8], m: EMPTY81 }))} label="b" />,
    );
    expect(container.querySelectorAll('rect.lesson-band')).toHaveLength(2);
  });
  it('the union outline has no side between two squares of the set', () => {
    const d = unionOutline(new Set([0, 1]));
    // square 0's right side (x=1) is shared with square 1: not drawn
    expect(d).not.toMatch(/M1 0\.04V1(?![\d.])/);
    expect(d.match(/M/g)).toHaveLength(6);
  });
});

// Alive fix 5: a wrong try's conflict line is red; once the answer is right the board shows only the why, in purple,
// so nothing red is left to read as a conflict that's still there.
describe('the conflict line goes when the answer is right', () => {
  const lines = (q: Question) => {
    const { container } = render(<Board {...viewProps(boardView(q))} label="Question board" />);
    const all = [...container.querySelectorAll('line.lesson-link')];
    // D1: the clash is Play's (the number in the way opens its eyes); a rare second one is the lesson's own line
    const clash = container.querySelectorAll('.board-eyes').length;
    return { all: all.length, red: clash + all.filter((l) => l.classList.contains('lesson-clash')).length };
  };
  it('Scanning Find: wrong, Try again, right', () => {
    let st = startPractice(S.SCAN, 1);
    while (st.round.task && st.round.task.kind !== 'find') st = nextPractice(st);
    const q = st.round.task;
    if (!q?.x.move?.put || !q.x.evidence) throw new Error('no Find dealt');
    const ans = q.x.move.put[0];
    const blank = q.x.evidence.blocked[0] ?? -1;
    const wrong = submitQuestion(toggleSel(q, blank)).question;
    expect(lines(wrong).red).toBeGreaterThan(0);
    const right = submitQuestion(toggleSel(toggleSel({ ...wrong, fb: null }, blank), ans)).question;
    expect(right.state).toBe('right');
    const after = lines(right);
    expect(after.all).toBeGreaterThan(0); // the why stays
    expect(after.red).toBe(0);
  });
});

// D1: a clash shows one way everywhere, as Play shows it: the number tried struck out in its square, and the number it
// repeats looking at it along the line they share; never the pink "marked" fill (pink is the selection) or the bad
// square's ring.
describe('a wrong try shows its clash as Play does (D1)', () => {
  it('Scanning Find: the tried number struck out, the cause looking at it, no key mark on the cause', () => {
    let st = startPractice(S.SCAN, 1);
    while (st.round.task && st.round.task.kind !== 'find') st = nextPractice(st);
    const q = st.round.task;
    if (!q?.x.evidence) throw new Error('no Find dealt');
    const blank = q.x.evidence.blocked[0] ?? -1;
    const wrong = submitQuestion(toggleSel(q, blank)).question;
    const p = viewProps(boardView(wrong));
    expect(p.clash).not.toBeNull();
    const { at, by } = p.clash ?? { at: -1, by: [] };
    const cause = by[0] ?? -1;
    expect(at).toBe(blank);
    expect(p.values[blank]).toBe(p.values[cause]); // the number tried is the one it repeats
    expect(p.wrong?.has(blank)).toBe(true);
    const ms = (i: number) => {
      const m = p.marks?.[i];
      return m === undefined ? [] : typeof m === 'string' ? [m] : m;
    };
    expect(ms(cause)).not.toContain('key');
    expect(ms(blank)).not.toContain('bad');
    expect(ms(blank)).not.toContain('picked');
    const { container } = render(<Board {...p} label="Question board" />);
    expect(container.querySelector(`[data-i="${String(blank)}"]`)?.classList.contains('is-wrong')).toBe(true);
    expect(container.querySelector(`[data-i="${String(cause)}"] .board-eyes`)).not.toBeNull();
    expect(container.querySelector('.board-beam')).not.toBeNull();
  });
});
