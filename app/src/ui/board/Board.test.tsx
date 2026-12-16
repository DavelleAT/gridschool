import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Board, type BoardProps } from './Board';
import { NumberPad } from './NumberPad';
import { PlayTools } from './Tools';
import { parseGrid } from './boardLogic';

afterEach(cleanup);

const PUZ = '53..7....6..195....98....6.8...6...34..8.3..17...2...6.6....28....419..5....8..79';
const values = parseGrid(PUZ);
const given = values.map((v) => v > 0);

function setup(extra: Partial<BoardProps> = {}) {
  const onSelect = vi.fn();
  const onDigit = vi.fn();
  const onErase = vi.fn();
  const utils = render(
    <Board values={values} given={given} onSelect={onSelect} onDigit={onDigit} onErase={onErase} {...extra} />,
  );
  const grid = screen.getByRole('grid', { name: 'Sudoku board' });
  const cells = within(grid).getAllByRole('gridcell');
  return { ...utils, grid, cells, onSelect, onDigit, onErase };
}

describe('Board keyboard', () => {
  it('is one Tab stop', () => {
    const { cells } = setup();
    expect(cells).toHaveLength(81);
    expect(cells.filter((c) => c.tabIndex === 0)).toHaveLength(1);
    expect(cells[0]?.tabIndex).toBe(0);
  });
  it('the Tab stop is the selected square', () => {
    const { cells } = setup({ selected: 40 });
    expect(cells.filter((c) => c.tabIndex === 0).map((c) => c.dataset.i)).toEqual(['40']);
    expect(cells[40]?.getAttribute('aria-selected')).toBe('true');
  });
  it('arrow keys move focus and select', () => {
    const { cells, onSelect, rerender } = setup({ selected: 40 });
    cells[40]?.focus();
    fireEvent.keyDown(cells[40] as HTMLElement, { key: 'ArrowRight' });
    expect(onSelect).toHaveBeenLastCalledWith(41);
    expect(document.activeElement).toBe(cells[41]);
    rerender(<Board values={values} given={given} selected={41} onSelect={onSelect} />);
    fireEvent.keyDown(cells[41] as HTMLElement, { key: 'ArrowDown' });
    expect(onSelect).toHaveBeenLastCalledWith(50);
    expect(document.activeElement).toBe(cells[50]);
  });
  it('stops at the edge', () => {
    const { cells, onSelect } = setup({ selected: 0 });
    fireEvent.keyDown(cells[0] as HTMLElement, { key: 'ArrowLeft' });
    fireEvent.keyDown(cells[0] as HTMLElement, { key: 'ArrowUp' });
    expect(onSelect).not.toHaveBeenCalled();
  });
  it('moves without a selection too (the roving stop follows focus)', () => {
    render(<Board values={values} given={given} label="plain" />);
    const cells = within(screen.getByRole('grid', { name: 'plain' })).getAllByRole('gridcell');
    fireEvent.keyDown(cells[0] as HTMLElement, { key: 'ArrowRight' });
    expect(document.activeElement).toBe(cells[1]);
    expect(cells[1]?.tabIndex).toBe(0);
    expect(cells[0]?.tabIndex).toBe(-1);
  });
  it('typing 1-9 places, Backspace, Delete and 0 erase', () => {
    const { grid, onDigit, onErase } = setup({ selected: 2 });
    fireEvent.keyDown(grid, { key: '4' });
    expect(onDigit).toHaveBeenCalledWith(4);
    fireEvent.keyDown(grid, { key: 'Backspace' });
    fireEvent.keyDown(grid, { key: 'Delete' });
    fireEvent.keyDown(grid, { key: '0' });
    expect(onErase).toHaveBeenCalledTimes(3);
    fireEvent.keyDown(grid, { key: '5', ctrlKey: true });
    expect(onDigit).toHaveBeenCalledTimes(1);
  });
  it('a click selects', () => {
    const { cells, onSelect } = setup();
    fireEvent.click(cells[30] as HTMLElement);
    expect(onSelect).toHaveBeenCalledWith(30);
  });
});

describe('Board look', () => {
  it('names each square in words', () => {
    const { cells } = setup();
    expect(cells[0]?.getAttribute('aria-label')).toBe('Row 1, column 1, 5, given');
    expect(cells[2]?.getAttribute('aria-label')).toBe('Row 1, column 3, empty');
  });
  it('tints the selected square’s row, column and box, and the same digit', () => {
    const { cells } = setup({ selected: 0 });
    expect(cells[0]?.className).toContain('is-sel');
    expect(cells[8]?.className).toContain('is-peer'); // same row
    expect(cells[72]?.className).toContain('is-peer'); // same column
    expect(cells[20]?.className).toContain('is-peer'); // same box
    expect(cells[40]?.className).not.toContain('is-peer');
    // the other 5s
    const fives = values.flatMap((v, i) => (v === 5 && i !== 0 ? [i] : []));
    for (const i of fives) expect(cells[i]?.className).toContain('is-same');
  });
  it('the peer and same tints follow their Settings', () => {
    const { cells } = setup({ selected: 0, highlightPeers: false, highlightSame: false });
    expect(cells.some((c) => c.className.includes('is-peer') || c.className.includes('is-same'))).toBe(false);
  });
  it('shows a wrong digit and doesn’t tint it as the same digit', () => {
    const v = [...values];
    v[2] = 5;
    render(<Board values={v} given={given} wrong={new Set([2])} selected={0} label="w" />);
    const c = screen.getByRole('grid', { name: 'w' }).querySelector('[data-i="2"]') as HTMLElement;
    expect(c.className).toContain('is-wrong');
    expect(c.className).not.toContain('is-same');
    expect(c.getAttribute('aria-label')).toBe('Row 1, column 3, 5, yours, mistake');
  });
  it('draws full notes in a 3x3 grid, and corner and center marks', () => {
    const notes = Array.from({ length: 81 }, (_, i) => (i === 2 ? [6, 2, 4] : []));
    const corner = Array.from({ length: 81 }, (_, i) => (i === 3 ? [1, 9] : []));
    const center = Array.from({ length: 81 }, (_, i) => (i === 3 ? [5] : []));
    const { cells } = setup({ notes, corner, center });
    const n = cells[2]?.querySelectorAll('.board-notes i') ?? [];
    expect([...n].map((i) => i.textContent)).toEqual(['', '2', '', '4', '', '6', '', '', '']);
    expect(cells[3]?.querySelectorAll('.board-corner')).toHaveLength(2);
    expect(cells[3]?.querySelector('.board-corner-tl')?.textContent).toBe('1');
    expect(cells[3]?.querySelector('.board-center')?.textContent).toBe('5');
    // a placed digit hides its square's notes
    expect(cells[0]?.querySelector('.board-notes')).toBeNull();
  });
  it('lesson marks and color-blind shapes', () => {
    const { grid, cells } = setup({ marks: { 2: ['area', 'answer'], 3: 'right' }, shapes: true });
    expect(cells[2]?.className).toContain('m-area');
    expect(cells[2]?.className).toContain('m-answer');
    expect(cells[3]?.className).toContain('m-right');
    expect(grid.className).toContain('board-shapes');
  });
  it('box lines after columns 3 and 6 and rows 3 and 6', () => {
    const { cells } = setup();
    expect(cells[2]?.className).toContain('board-br');
    expect(cells[5]?.className).toContain('board-br');
    expect(cells[18]?.className).toContain('board-bb');
    expect(cells[45]?.className).toContain('board-bb');
    expect(cells[3]?.className).not.toContain('board-br');
  });
  it('read-only is one picture with a name, no buttons', () => {
    render(<Board values={values} given={given} readOnly label="Solved board" />);
    expect(screen.getByRole('img', { name: 'Solved board' })).toBeTruthy();
    expect(screen.queryAllByRole('gridcell')).toHaveLength(0);
    expect(screen.queryAllByRole('button')).toHaveLength(0);
  });
});

describe('NumberPad', () => {
  it('shows "n left" and names each key with it', () => {
    const onDigit = vi.fn();
    render(<NumberPad onDigit={onDigit} onErase={vi.fn()} counts={[2, 3, 6, 4, 3, 2, 4, 2, 0]} />);
    expect(screen.getByRole('button', { name: '1, 2 left' }).textContent).toBe('12 left');
    const nine = screen.getByRole('button', { name: '9, none left' });
    expect(nine.getAttribute('aria-disabled')).toBe('true');
    fireEvent.click(nine);
    expect(onDigit).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: '3, 6 left' }));
    expect(onDigit).toHaveBeenCalledWith(3);
  });
  it('hides the counts (and the dimming) when the Setting is off', () => {
    render(<NumberPad onDigit={vi.fn()} onErase={vi.fn()} counts={[0, 3, 6, 4, 3, 2, 4, 2, 0]} showCounts={false} />);
    const one = screen.getByRole('button', { name: '1' });
    expect(one.textContent).toBe('1');
    expect(one.getAttribute('aria-disabled')).toBeNull();
    expect(document.querySelectorAll('.number-pad-key small')).toHaveLength(0);
  });
  it('notes mode says so and changes the keys only', () => {
    render(<NumberPad onDigit={vi.fn()} onErase={vi.fn()} notesMode />);
    expect(screen.getByRole('group', { name: 'Number keys, notes mode' }).className).toContain('number-pad-notes');
    expect(screen.getByRole('button', { name: 'Note 5' })).toBeTruthy();
  });
  it('Erase', () => {
    const onErase = vi.fn();
    render(<NumberPad onDigit={vi.fn()} onErase={onErase} />);
    fireEvent.click(screen.getByRole('button', { name: 'Erase' }));
    expect(onErase).toHaveBeenCalled();
  });
});

describe('PlayTools', () => {
  it('Notes toggles notes mode, with an On/Off tag', () => {
    const onMode = vi.fn();
    const { rerender } = render(<PlayTools onUndo={vi.fn()} onRedo={vi.fn()} mode="off" onMode={onMode} />);
    const notes = screen.getByRole('button', { name: /Notes/ });
    expect(notes.getAttribute('aria-pressed')).toBe('false');
    expect(notes.textContent).toContain('Off');
    fireEvent.click(notes);
    expect(onMode).toHaveBeenCalledWith('notes');
    rerender(<PlayTools onUndo={vi.fn()} onRedo={vi.fn()} mode="notes" onMode={onMode} />);
    expect(screen.getByRole('button', { name: /Notes/ }).getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(screen.getByRole('button', { name: /Notes/ }));
    expect(onMode).toHaveBeenLastCalledWith('off');
  });
  it('the marks style has Corner and Center instead', () => {
    const onMode = vi.fn();
    render(<PlayTools onUndo={vi.fn()} onRedo={vi.fn()} noteStyle="marks" mode="corner" onMode={onMode} />);
    expect(screen.queryByRole('button', { name: /Notes/ })).toBeNull();
    expect(screen.getByRole('button', { name: 'Corner' }).getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(screen.getByRole('button', { name: 'Center' }));
    expect(onMode).toHaveBeenCalledWith('center');
  });
  it('Hint shows the hints left and is off at 0; Undo off when there’s nothing to undo', () => {
    render(
      <PlayTools
        onUndo={vi.fn()}
        onRedo={vi.fn()}
        canUndo={false}
        mode="off"
        onMode={vi.fn()}
        hintsLeft={0}
        onHint={vi.fn()}
      />,
    );
    expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Hint, 0 left' }).disabled).toBe(true);
    expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Undo' }).disabled).toBe(true);
    expect(screen.queryByRole('button', { name: 'Auto-notes' })).toBeNull();
  });
});
