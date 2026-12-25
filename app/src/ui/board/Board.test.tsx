import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Board, type BoardProps } from './Board';
import { NumberPad } from './NumberPad';
import { puzzleTools } from './puzzleTools';
import { ToolRow } from './Tools';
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
  it('an empty square tints its row, column and box', () => {
    const { cells } = setup({ selected: 2 });
    expect(cells[2]?.className).toContain('is-open');
    expect(cells[8]?.className).toContain('is-peer'); // same row
    expect(cells[74]?.className).toContain('is-peer'); // same column
    expect(cells[18]?.className).toContain('is-peer'); // same box
    expect(cells[40]?.className).not.toContain('is-peer');
  });
  it('a number shows what it sees, and outlines the same number elsewhere; tapping one opens no eyes', () => {
    const { cells, grid } = setup({ selected: 0 });
    expect(cells[0]?.className).toContain('is-sel');
    expect(grid.querySelectorAll('.board-beam')).toHaveLength(3);
    expect(grid.querySelector('.board-eyes')).toBeNull();
    const fives = values.flatMap((v, i) => (v === 5 && i !== 0 ? [i] : []));
    for (const i of fives) expect(cells[i]?.className).toContain('is-same');
  });
  it('opens two pairs of eyes at most, however many numbers explain a square', () => {
    const { grid, cells } = setup({ awake: [0, 1, 4, 27].map((cell) => ({ cell, at: 2 })) });
    expect(grid.querySelectorAll('.board-eyes')).toHaveLength(2);
    expect(cells[0]?.className).toContain('is-awake');
    expect(cells[27]?.className).toContain('is-lit');
  });
  it('the peer and same tints follow their Settings', () => {
    const { cells, grid } = setup({ selected: 0, highlightPeers: false, highlightSame: false });
    expect(cells.some((c) => c.className.includes('is-peer') || c.className.includes('is-same'))).toBe(false);
    expect(grid.querySelector('.board-beam')).toBeNull();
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
  it('draws full notes in a 3x3 grid, and corner and center notes', () => {
    const notes = Array.from({ length: 81 }, (_, i) => (i === 2 ? [6, 2, 4] : []));
    const corner = Array.from({ length: 81 }, (_, i) => (i === 3 ? [1, 9] : []));
    const center = Array.from({ length: 81 }, (_, i) => (i === 3 ? [5] : []));
    const { cells } = setup({ notes, corner, center });
    const n = cells[2]?.querySelectorAll('.board-notes i') ?? [];
    expect([...n].map((i) => i.textContent)).toEqual(['', '2', '', '4', '', '6', '', '', '']);
    expect(cells[3]?.querySelector('.board-corner-top')?.textContent).toBe('19');
    expect(cells[3]?.querySelector('.board-center')?.textContent).toBe('5');
    // a placed digit hides its square's notes
    expect(cells[0]?.querySelector('.board-notes')).toBeNull();
  });
  it('a picked number lights only the notes where it is written: full, corner and center', () => {
    const at = (all: Record<number, number[]>) => Array.from({ length: 81 }, (_, i) => all[i] ?? []);
    // the 5 at the top left is picked; squares 2, 5 and 7 hold a 5 in their notes, 3, 6 and 8 don't
    const { cells } = setup({
      selected: 0,
      notes: at({ 2: [4, 5], 3: [2, 4] }),
      corner: at({ 5: [1, 5], 6: [1, 9] }),
      center: at({ 7: [5, 8], 8: [2, 8] }),
    });
    const lit = (i: number) => [...(cells[i]?.querySelectorAll('.n-seen') ?? [])].map((n) => n.textContent);
    expect([2, 5, 7].map(lit)).toEqual([['5'], ['5'], ['5']]);
    expect([3, 6, 8].map(lit)).toEqual([[], [], []]);
  });
  it('a lesson’s own marks stay on their slots, written or not', () => {
    const { cells } = setup({
      selected: 0,
      notes: Array.from({ length: 81 }, (_, i) => (i === 2 ? [4] : [])),
      noteMarks: { 2: { 4: 'cut', 5: 'missing', 6: 'no' }, 3: { 5: 'missing' } },
    });
    const slots = (i: number) =>
      [...(cells[i]?.querySelectorAll('.board-notes i') ?? [])].flatMap((n, k) =>
        n.className ? [`${String(k + 1)} ${n.className} ${n.textContent}`] : [],
      );
    expect(slots(2)).toEqual(['4 n-cut 4', '5 n-missing 5', '6 n-no ']);
    expect(slots(3)).toEqual(['5 n-missing 5']);
  });
  it('lesson marks and color-blind shapes', () => {
    const { cells } = setup({ marks: { 2: ['area', 'alone'], 3: 'right' }, shapes: true });
    expect(cells[2]?.className).toContain('m-area');
    expect(cells[2]?.className).toContain('m-alone');
    expect(cells[3]?.className).toContain('m-right');
    expect(cells[3]?.querySelector('.board-shape')).toBeTruthy();
    expect(cells[2]?.querySelector('.board-shape')).toBeNull();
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
  it.each(['off', 'notes', 'corner', 'center'] as const)(
    'a finished number says so, and looks and works like any other (keys: %s)',
    (mode) => {
      const onDigit = vi.fn();
      render(<NumberPad onDigit={onDigit} onErase={vi.fn()} mode={mode} finished={new Set([9])} />);
      const nine = screen.getByRole('button', { name: '9, finished' });
      const three = screen.getByRole('button', { name: /3$/ });
      expect(nine.className).toBe(three.className);
      expect(nine.getAttribute('aria-disabled')).toBeNull();
      fireEvent.click(nine);
      expect(onDigit).toHaveBeenCalledWith(9);
    },
  );
  it('dimmed (a Setting), a finished number can’t be pressed; nothing counts what’s left', () => {
    const onDigit = vi.fn();
    render(<NumberPad onDigit={onDigit} onErase={vi.fn()} finished={new Set([9])} dimFinished />);
    const nine = screen.getByRole('button', { name: '9, finished' });
    expect(nine.className).toContain('is-spent');
    expect(nine.getAttribute('aria-disabled')).toBe('true');
    fireEvent.click(nine);
    expect(onDigit).not.toHaveBeenCalled();
    const three = screen.getByRole('button', { name: '3' });
    expect(three.textContent).toBe('3');
    fireEvent.click(three);
    expect(onDigit).toHaveBeenCalledWith(3);
  });
  it.each([
    ['notes', 'Number keys, notes on', 'Note 5'],
    ['corner', 'Number keys, corner notes on', 'Corner note 5'],
    ['center', 'Number keys, center notes on', 'Center note 5'],
  ] as const)('%s: the keys say what they write', (mode, group, key) => {
    render(<NumberPad onDigit={vi.fn()} onErase={vi.fn()} mode={mode} />);
    expect(screen.getByRole('group', { name: group }).className).toContain('number-pad-notes');
    expect(screen.getByRole('button', { name: key })).toBeTruthy();
  });
  it('a key a lesson has ruled out stays off, dimmed finished numbers or not', () => {
    const onDigit = vi.fn();
    render(<NumberPad onDigit={onDigit} onErase={vi.fn()} enabled={new Set([1])} finished={new Set([2])} />);
    const two = screen.getByRole('button', { name: '2, finished' });
    expect(two.className).toContain('is-off');
    fireEvent.click(two);
    expect(onDigit).not.toHaveBeenCalled();
  });
  it('Erase', () => {
    const onErase = vi.fn();
    render(<NumberPad onDigit={vi.fn()} onErase={onErase} />);
    fireEvent.click(screen.getByRole('button', { name: 'Erase' }));
    expect(onErase).toHaveBeenCalled();
  });
});

describe('the tools', () => {
  const tools = (over: Partial<Parameters<typeof puzzleTools>[0]> = {}) => {
    const setMode = vi.fn();
    const items = puzzleTools({
      undo: vi.fn(),
      redo: vi.fn(),
      canUndo: true,
      canRedo: true,
      mode: 'off',
      setMode,
      ...over,
    });
    render(<ToolRow items={items} />);
    return setMode;
  };
  const names = () => screen.getAllByRole('button').map((b) => b.getAttribute('aria-label') ?? b.textContent);
  it('Notes turns on and off', () => {
    let setMode = tools();
    expect(screen.getByRole('button', { name: 'Notes' }).getAttribute('aria-pressed')).toBe('false');
    fireEvent.click(screen.getByRole('button', { name: 'Notes' }));
    expect(setMode).toHaveBeenCalledWith('notes');
    cleanup();
    setMode = tools({ mode: 'notes' });
    expect(screen.getByRole('button', { name: 'Notes' }).getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(screen.getByRole('button', { name: 'Notes' }));
    expect(setMode).toHaveBeenCalledWith('off');
  });
  it('corner and center notes have a key each', () => {
    const setMode = tools({ marks: true, mode: 'corner', hint: { onClick: vi.fn() } });
    expect(names()).toEqual(['Undo', 'Redo', 'Corner notes', 'Center notes', 'Hint']);
    expect(screen.getByRole('button', { name: 'Corner notes' }).getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(screen.getByRole('button', { name: 'Center notes' }));
    expect(setMode).toHaveBeenCalledWith('center');
  });
  it('no coach, no Hint; Undo is off when there’s nothing to undo', () => {
    tools({ canUndo: false });
    expect(names()).toEqual(['Undo', 'Redo', 'Notes']);
    expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Undo' }).disabled).toBe(true);
  });
  it('On my own, Coach is where Hint sits; the second half of a double tap on it does nothing', () => {
    const coach = vi.fn();
    const hint = vi.fn();
    tools({ coach });
    expect(names()).toEqual(['Undo', 'Redo', 'Notes', 'Bring in the coach']);
    const at = (timeStamp: number) => {
      const e = new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1, clientX: 300, clientY: 500 });
      Object.defineProperty(e, 'timeStamp', { value: timeStamp });
      return e;
    };
    fireEvent(screen.getByRole('button', { name: 'Bring in the coach' }), at(1000));
    expect(coach).toHaveBeenCalledTimes(1);
    cleanup();
    tools({ hint: { onClick: hint } });
    fireEvent(screen.getByRole('button', { name: 'Hint' }), at(1150));
    expect(hint).not.toHaveBeenCalled();
    fireEvent(screen.getByRole('button', { name: 'Hint' }), at(2000));
    expect(hint).toHaveBeenCalledTimes(1);
  });
});
