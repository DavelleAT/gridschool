// A4 (owner Q4): with Show mistakes off, a right guess and a wrong one look and sound the same until the player says
// Yes to "Check your numbers?": the screen, what's read aloud, the sounds and the haptics.
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { candidates, playPuzzle, savePlay, solutions, startPlay, values } from '../../engine';
import { SaveStore, memoryAdapter, readPlayGame, setPlayGame } from '../../save';
import { setSaveStoreForTests } from '../../save/hooks';
import { ToastProvider } from '../../ui/Toast';
import { SHAPES_TIP, SHAPES_TIP_MS } from '../shapesTip';
import { openPuzzle } from './intent';
import { startNewPuzzle, toSave } from './model';
import { PlayGame } from './PlayGame';

const renders = vi.hoisted(() => vi.fn());
vi.mock('../../ui/board/Board', async (orig) => {
  const real = await orig<typeof import('../../ui/board/Board')>();
  return {
    ...real,
    Board: (props: React.ComponentProps<typeof real.Board>) => {
      renders();
      return <real.Board {...props} />;
    },
  };
});

it('ticks the clock without rendering the board', async () => {
  const store = new SaveStore({ adapter: memoryAdapter({}), writeDelay: 0 });
  setSaveStoreForTests(store);
  await flush();
  store.setSettings({ showTimer: true, autoNotes: true });
  store.update(startNewPuzzle(0, 'coach'));
  await startPlay(0, 0);
  openPuzzle('resume');
  render(
    <ToastProvider>
      <PlayGame />
    </ToastProvider>,
  );
  await flush();
  const timer = screen.getByRole('timer');
  const initial = timer.getAttribute('aria-label');
  renders.mockClear();
  const now = Date.now();
  let time = now;
  vi.spyOn(Date, 'now').mockImplementation(() => time);
  for (let i = 0; i < 10; i++) {
    time += 1000;
    await flush(1000);
  }
  expect(timer.getAttribute('aria-label')).not.toBe(initial);
  expect(renders).toHaveBeenCalledTimes(0);
});

const calls: string[] = [];
/** the last sound asked for, with the numbers it's about */
let played: { name: string; n?: number; row?: number[] } | null = null;
vi.mock('../../ui/sound', async (orig) => ({
  ...(await orig<typeof import('../../ui/sound')>()),
  playSound: (name: string, of: { n?: number; row?: number[] }) => {
    calls.push('sound:' + name);
    played = { name, ...of };
  },
}));
vi.mock('../../ui/haptics', async (orig) => ({
  ...(await orig<typeof import('../../ui/haptics')>()),
  buzz: (name: string) => {
    calls.push('haptic:' + name);
  },
}));

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'] });
  vi.stubGlobal(
    'matchMedia',
    vi.fn(() => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() })),
  );
  calls.length = 0;
});
afterEach(() => {
  cleanup();
  setSaveStoreForTests(null);
  document.getElementById('app-live')?.remove();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const flush = async (ms = 100) => {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
};

/** Open the first Easy puzzle (coach, Show mistakes off), put one number in its first empty square, press Hint. With
 *  `joins` it's started On my own, and the coach comes in just before Hint. */
async function guessThenHint(right: boolean, joins = false) {
  const store = new SaveStore({ adapter: memoryAdapter({}), writeDelay: 0 });
  setSaveStoreForTests(store);
  await flush();
  // matching numbers follow which number went in (a 3 or a 5), not whether it's right: off here,
  // so the two boards can be compared whole
  store.setSettings({ showMistakes: false, sound: true, haptics: true, highlightMatching: false });
  store.update(startNewPuzzle(0, joins ? 'free' : 'coach'));
  const { given } = await playPuzzle(0, 0);
  const solution = solutions(given, 1)[0] ?? [];
  const i = given.findIndex((n) => !n);
  const d = right ? solution[i] : values(candidates(given)[i] ?? 0).find((n) => n !== solution[i]);
  if (!d) throw new Error('no number to try');
  openPuzzle('resume');
  const view = render(
    <ToastProvider>
      <PlayGame />
    </ToastProvider>,
  );
  for (let k = 0; k < 50 && !view.container.querySelector('.board'); k++) await flush(100);
  if (!view.container.querySelector('.board')) throw new Error('no board: ' + view.container.innerHTML.slice(0, 300));
  await flush();
  const cells = view.container.querySelectorAll<HTMLElement>('.board .board-cell');
  fireEvent.click(cells[i] as HTMLElement);
  await flush();
  calls.length = 0;
  // the number itself is the only thing that may differ: in the square, its label and the spoken line (Codex #7)
  const num = new RegExp(`(^|[^\\d])${String(d)}(?=[^\\d]|$)`, 'g');
  const snap = () => {
    const copy = view.container.cloneNode(true) as HTMLElement;
    const cell = copy.querySelector(`.board [data-i="${String(i)}"]`);
    const digit = cell?.querySelector('.board-digit');
    if (digit) digit.textContent = '#';
    cell?.setAttribute(
      'aria-label',
      (cell.getAttribute('aria-label') ?? '').replace(`, ${String(d)}, yours`, ', #, yours'),
    );
    return {
      html: copy.innerHTML,
      live: (document.getElementById('app-live')?.textContent ?? '').replace(num, '$1#'),
      line: view.container.querySelector('.stage-words-text, .stage-voice p')?.textContent ?? '',
      calls: [...calls],
    };
  };
  fireEvent.keyDown(document.body, { key: String(d) });
  // as it goes in (the flash on), once its line is said, a while later, and while Hint asks
  const placing = snap();
  await flush(80);
  const said = snap();
  await flush(1000);
  const settled = snap();
  if (joins) {
    fireEvent.click(screen.getByRole('button', { name: 'Bring in the coach' }));
    await flush(1000);
  }
  const joined = snap();
  fireEvent.click(screen.getByRole('button', { name: /^Hint/ }));
  await flush();
  const asking = snap();
  return { d, placing, said, settled, joined, asking, store };
}

describe('Hint with Show mistakes off (A4, owner Q4)', () => {
  it.each([
    ['with a coach from the start', false],
    ['with the coach brought in after it', true],
  ])('a right guess and a wrong guess look, sound and read the same until Yes, %s', async (_, joins) => {
    const right = await guessThenHint(true, joins);
    cleanup();
    setSaveStoreForTests(null);
    document.getElementById('app-live')?.remove();
    calls.length = 0;
    const wrong = await guessThenHint(false, joins);
    expect(right.d).not.toBe(wrong.d);
    for (const k of ['placing', 'said', 'settled', 'joined', 'asking'] as const) expect(wrong[k], k).toEqual(right[k]);
    expect(right.said.live).toBe('# placed');
    expect(right.asking.line).toBe('Check your numbers? This shows which ones are wrong.');
    expect(right.asking.live).toBe('Check your numbers? This shows which ones are wrong.');
    // the mocks hear the game: the number went in with its sound and haptic
    expect(right.settled.calls).toEqual(expect.arrayContaining(['sound:place', 'haptic:tap']));
    expect(screen.getByRole('button', { name: 'Yes, check' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Not now' })).toBeTruthy();
    // nor does the save, whose record of why is only made when mistakes show
    for (const { store } of [right, wrong]) expect(readPlayGame(store.get(), 0)?.data.log).toEqual([]);
    // nothing counted yet, and Not now says nothing
    expect(readPlayGame(wrong.store.get(), 0)?.data.hints).toEqual([]);
    fireEvent.click(screen.getByRole('button', { name: 'Not now' }));
    await flush(1000);
    expect(document.querySelector('.stage-voice p')).toBeNull();
    expect(document.querySelectorAll('.board .is-wrong')).toHaveLength(0);
    expect(readPlayGame(wrong.store.get(), 0)?.data.hints).toEqual([]);
  });
});

describe('while “Check your numbers?” is open, the puzzle’s keys are off (Improve 4 review, 1)', () => {
  it.each([
    ['with a coach from the start', false],
    ['with the coach brought in', true],
  ])('no key says Yes, changes a number or closes the question, %s', async (_, joins) => {
    const { asking, store } = await guessThenHint(false, joins);
    const before = readPlayGame(store.get(), 0)?.data;
    const mine = document.querySelector<HTMLElement>('.board .is-user') as HTMLElement;
    // on the page, and on a square of the board, which has keys of its own
    for (const at of [document.body, mine])
      for (const key of ['h', 's', '1', '2', 'Backspace', 'n']) {
        fireEvent.keyDown(at, { key });
        await flush();
      }
    fireEvent.keyDown(document.body, { key: 'z', ctrlKey: true });
    await flush(1000);
    expect(document.querySelector('.stage-words-text')?.textContent).toBe(asking.line);
    expect(document.querySelectorAll('.board .is-wrong')).toHaveLength(0);
    expect(readPlayGame(store.get(), 0)?.data).toEqual(before);
    // the answers keep their own keys: Enter and Space on them aren't taken
    for (const name of ['Not now', 'Yes, check'])
      for (const key of ['Enter', ' '])
        expect(fireEvent.keyDown(screen.getByRole('button', { name }), { key }), `${name} ${key}`).toBe(true);
    // answered, the keys are back
    fireEvent.click(screen.getByRole('button', { name: 'Not now' }));
    await flush();
    fireEvent.keyDown(document.body, { key: 'h' });
    await flush();
    expect(document.querySelector('.stage-words-text')?.textContent).toBe(asking.line);
  });
});

// a row, column or box with one square left, and what's put there
describe('the last square of a row', () => {
  /** The first Easy puzzle with row 1 full but for one square, and `swap`ped numbers in it first if asked. */
  async function fillRow(showMistakes: boolean, put: 'right' | 'repeat', swap = false) {
    const store = new SaveStore({ adapter: memoryAdapter({}), writeDelay: 0 });
    setSaveStoreForTests(store);
    await flush();
    store.setSettings({ showMistakes, sound: true });
    store.update(startNewPuzzle(0, 'free'));
    const g = await startPlay(0, 0, 'free', { auto: false, marks: false });
    const [i = 0, a = 0, b = 0] = g.given.flatMap((n, k) => (n || k > 8 ? [] : [k]));
    const row = g.solution.slice(0, 9);
    if (swap) [row[a], row[b]] = [row[b] ?? 0, row[a] ?? 0];
    g.data.b = g.given.map((n, k) => (k > 8 ? n : k === i ? 0 : (row[k] ?? 0)));
    store.update(setPlayGame(0, 0, toSave(savePlay({ ...g, selected: -1 }))));
    openPuzzle('resume');
    const { container } = render(
      <ToastProvider>
        <PlayGame />
      </ToastProvider>,
    );
    for (let k = 0; k < 50 && !container.querySelector('.board'); k++) await flush(100);
    fireEvent.click(container.querySelector(`.board [data-i="${String(i)}"]`) as HTMLElement);
    const n = put === 'right' ? row[i] : row[a];
    fireEvent.keyDown(document.body, { key: String(n) });
    await flush();
    return { n, row };
  }
  it('finished, it plays its own nine numbers', async () => {
    const { n, row } = await fillRow(true, 'right');
    expect(played).toMatchObject({ name: 'unit', n, row });
  });
  it('Show mistakes off: full but with a repeat, it sounds like any number going in', async () => {
    const { n } = await fillRow(false, 'repeat');
    expect(played).toMatchObject({ name: 'place', n });
    expect(played?.row).toBeUndefined();
  });
  it('Show mistakes off: 1 to 9 once each, it sounds finished, right or not: silence would say it’s wrong', async () => {
    const { n, row } = await fillRow(false, 'right', true);
    expect(played).toMatchObject({ name: 'unit', n, row });
  });
});

describe('A16: Play settles the time once, at the solve', () => {
  it('a solve between two ticks counts the moments since the last one', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date'] });
    const store = new SaveStore({ adapter: memoryAdapter({}), writeDelay: 0 });
    setSaveStoreForTests(store);
    await flush();
    store.update(startNewPuzzle(0, 'free'));
    const g = await startPlay(0, 0, 'free', { auto: false, marks: false });
    const last = g.given.findIndex((n) => !n);
    g.data.b = g.solution.map((n, i) => (i === last ? 0 : n));
    // 10.2 seconds played before (a pause left the clock part-way through a second)
    store.update(setPlayGame(0, 0, toSave(savePlay({ ...g, elapsed: 10_200, selected: -1 }))));
    openPuzzle('resume');
    const view = render(
      <ToastProvider>
        <PlayGame />
      </ToastProvider>,
    );
    for (let k = 0; k < 50 && !view.container.querySelector('.board'); k++) await flush(100);
    // 0.9 seconds more, no tick yet: 11.1 seconds in all
    await flush(900);
    fireEvent.click(view.container.querySelector(`.board [data-i="${String(last)}"]`) as HTMLElement);
    fireEvent.keyDown(document.body, { key: String(g.solution[last]) });
    await flush();
    expect(store.get().stats.best[0]).toBe(11);
    expect(readPlayGame(store.get(), 0)?.elapsed).toBeGreaterThanOrEqual(11_000);
  });
});

/** The first Easy puzzle open with a coach, Show mistakes on, on screen. */
async function openEasy() {
  const store = new SaveStore({ adapter: memoryAdapter({}), writeDelay: 0 });
  setSaveStoreForTests(store);
  await flush();
  store.update(startNewPuzzle(0, 'coach'));
  openPuzzle('resume');
  const view = render(
    <ToastProvider>
      <PlayGame />
    </ToastProvider>,
  );
  for (let k = 0; k < 50 && !view.container.querySelector('.board'); k++) await flush(100);
  return { store, view };
}

describe('B15: a held key acts once', () => {
  it('holding H asks for one hint, not the whole ladder', async () => {
    const { store } = await openEasy();
    fireEvent.keyDown(document.body, { key: 'h' });
    for (let k = 0; k < 3; k++) fireEvent.keyDown(document.body, { key: 'h', repeat: true });
    await flush();
    expect(screen.getByRole('button', { name: 'Where?, 1 hint used' }).textContent).toBe('Where?');
    expect(readPlayGame(store.get(), 0)?.data.hints.map((h) => h.tier)).toEqual([1]);
  });
});

describe('B14: a key that does nothing says nothing', () => {
  it('typing on a given after placing a number doesn’t replay "placed" or its sound', async () => {
    const { view } = await openEasy();
    const { given } = await playPuzzle(0, 0);
    const solution = solutions(given, 1)[0] ?? [];
    const gap = given.findIndex((n) => !n),
      fixed = given.findIndex((n) => n > 0);
    const cell = (i: number) => view.container.querySelector(`.board [data-i="${String(i)}"]`) as HTMLElement;
    fireEvent.click(cell(gap));
    fireEvent.keyDown(document.body, { key: String(solution[gap]) });
    await flush();
    expect(document.getElementById('app-live')?.textContent).toMatch(/placed/);
    fireEvent.click(cell(fixed));
    await flush();
    calls.length = 0;
    const live = document.getElementById('app-live');
    let changes = 0;
    const watch = new MutationObserver(() => changes++);
    if (live) watch.observe(live, { childList: true, characterData: true, subtree: true });
    fireEvent.keyDown(document.body, { key: '5' });
    await flush();
    watch.disconnect();
    expect(calls).toEqual([]);
    expect(changes).toBe(0);
  });
});

// Codex R7b #3: a faster solve with help got the new-best screen while the save kept the old best
describe('E1: a solve with help is never shown as a new best', () => {
  /** The first Easy puzzle, one square left, 4:10 on the clock, a best of 5:03 to beat; `help` first, then solved. */
  async function solveAfter(help: 'none' | 'hint' | 'check') {
    const store = new SaveStore({ adapter: memoryAdapter({}), writeDelay: 0 });
    setSaveStoreForTests(store);
    await flush();
    store.setSettings({ showMistakes: help !== 'check' });
    store.update(startNewPuzzle(0, 'coach'));
    store.update((s) => ({ ...s, stats: { solved: [1, 0, 0, 0], best: [303, null, null, null] } }));
    const g = await startPlay(0, 0, 'coach', { auto: false, marks: false });
    const last = g.given.findIndex((n) => !n);
    const digit = g.solution[last] ?? 0;
    g.data.b = g.solution.map((n, i) => (i === last ? 0 : n));
    store.update(setPlayGame(0, 0, toSave(savePlay({ ...g, elapsed: 250_000, selected: -1 }))));
    openPuzzle('resume');
    const { container } = render(
      <ToastProvider>
        <PlayGame />
      </ToastProvider>,
    );
    for (let k = 0; k < 50 && !container.querySelector('.board'); k++) await flush(100);
    const press = async (name: RegExp) => {
      fireEvent.click(screen.getByRole('button', { name }));
      await flush();
    };
    if (help === 'hint') await press(/^Hint/);
    if (help === 'check') {
      await press(/^Hint/);
      await press(/^Yes, check/);
    }
    fireEvent.click(container.querySelector(`.board [data-i="${String(last)}"]`) as HTMLElement);
    fireEvent.keyDown(document.body, { key: String(digit) });
    await flush();
    expect(readPlayGame(store.get(), 0)?.data.finished).toBeTruthy();
    // your number is the one Solved plays last
    expect(played).toMatchObject({ name: help === 'none' ? 'best' : 'solved', n: digit });
    return {
      best: store.get().stats.best[0],
      tiers: readPlayGame(store.get(), 0)?.data.hints.map((h) => h.tier),
      celebrated: container.querySelector('.stage-time-old')?.textContent === '05:03',
      line: container.querySelector('.stage-time + p')?.textContent ?? '',
    };
  }
  it('with no help it is one, on the screen and in the save', async () => {
    const r = await solveAfter('none');
    expect(r.celebrated).toBe(true);
    expect(r.best).toBeLessThan(303);
  });
  it.each([
    ['a hint', 'hint', 1],
    ['a number check', 'check', 0],
  ] as const)('after %s Solved says so and the best stays', async (_, help, tier) => {
    const r = await solveAfter(help);
    expect(r.tiers).toContain(tier);
    expect(r.best).toBe(303);
    expect(r.celebrated).toBe(false);
    expect(r.line).toBe('No best time with a hint.');
  });
});

// Codex R7b #5: with Show mistakes off, the first mistake is the one "Yes, check" marks, and no tip came with it
describe('E7: the shapes tip with Show mistakes off', () => {
  // it's on the line under the board, once that has nothing else to say
  const line = () => document.querySelector('.stage-voice')?.textContent ?? '';
  const press = async (name: string | RegExp) => {
    fireEvent.click(screen.getByRole('button', { name }));
    await flush();
  };
  it('nothing before Yes; once after a check that finds a mistake, when the line is free; never again', async () => {
    const { store } = await guessThenHint(false);
    expect(line()).not.toContain(SHAPES_TIP);
    await press('Yes, check');
    expect(document.querySelectorAll('.board .is-wrong').length).toBeGreaterThan(0);
    // what's wrong is said first
    expect(line()).not.toBe('');
    expect(line()).not.toContain(SHAPES_TIP);
    expect(store.get().app.shapesTip).toBeUndefined();
    await press('Undo');
    expect(line()).toBe(SHAPES_TIP);
    expect(document.querySelectorAll('.ui-toast')).toHaveLength(0);
    expect(store.get().app.shapesTip).toBe(true);
    await flush(SHAPES_TIP_MS + 200);
    expect(line()).not.toContain(SHAPES_TIP);
    // the same number put in again and checked again says nothing more
    await press('Redo');
    await press(/^Hint/);
    await press('Yes, check');
    expect(document.querySelectorAll('.board .is-wrong').length).toBeGreaterThan(0);
    await press('Undo');
    expect(line()).not.toContain(SHAPES_TIP);
  });
  it('a check that finds every number right says nothing', async () => {
    const { store } = await guessThenHint(true);
    await press('Yes, check');
    await press('Undo');
    expect(line()).not.toContain(SHAPES_TIP);
    expect(store.get().app.shapesTip).toBeUndefined();
  });
});

// The owner, 12/24: "It will show mistakes, it will show that the number is wrong, it just won't tell you why."
describe('a wrong number: shown both ways, explained only with a coach', () => {
  /** The first Easy puzzle with a number its row already has put in its first empty square. */
  async function putWrong(mode: 'coach' | 'free', full = false) {
    const store = new SaveStore({ adapter: memoryAdapter({}), writeDelay: 0 });
    setSaveStoreForTests(store);
    await flush();
    store.update(startNewPuzzle(0, mode));
    const g = await startPlay(0, 0, mode, { auto: false, marks: false });
    const i = g.given.indexOf(0);
    const d = g.given.find((n, k) => n && Math.floor(k / 9) === Math.floor(i / 9)) ?? 0;
    if (full) {
      g.data.b = g.solution.map((n, k) => (k === i ? 0 : n));
      store.update(setPlayGame(0, 0, toSave(savePlay({ ...g, selected: -1 }))));
    }
    const show = async () => {
      openPuzzle('resume');
      const view = render(
        <ToastProvider>
          <PlayGame />
        </ToastProvider>,
      );
      for (let k = 0; k < 50 && !view.container.querySelector('.board'); k++) await flush(100);
    };
    const tap = async (k: number) => {
      fireEvent.click(document.querySelector(`.board [data-i="${String(k)}"]`) as HTMLElement);
      await flush();
    };
    await show();
    await tap(i);
    calls.length = 0;
    fireEvent.keyDown(document.body, { key: String(d) });
    await flush();
    const other = g.given.lastIndexOf(0);
    return { store, i, d, other, show, tap };
  }
  const line = () => document.querySelector('.stage-voice p')?.textContent ?? '';
  const heard = () => document.getElementById('app-live')?.textContent ?? '';
  /** what lights up, opens its eyes or looks along a line */
  const looking = () =>
    document.querySelectorAll('.board :is(.is-awake, .is-lit, .board-eyes, .board-beam:not(.is-off))').length;
  const flipped = (i: number) => {
    const cell = document.querySelector(`.board [data-i="${String(i)}"]`);
    return !!cell?.classList.contains('is-wrong') && !!cell.getAttribute('aria-label')?.endsWith('mistake');
  };

  it('On my own: flipped, counted, heard and felt, with no reason, now, tapped again and after a reload', async () => {
    const { i, d, other, show, tap } = await putWrong('free');
    const plain = (when: string) => {
      expect(flipped(i), when).toBe(true);
      expect(line(), when).toBe('');
      expect(looking(), when).toBe(0);
      expect(screen.getByText('1 mistake'), when).toBeTruthy();
    };
    plain('as it goes in');
    expect(calls).toEqual(['sound:wrong', 'haptic:wrong']);
    expect(heard()).toBe(`${String(d)} is not right. Mistakes: 1.`);
    await tap(other);
    const before = heard();
    await tap(i);
    plain('tapped again');
    expect(heard()).toBe(before);
    cleanup();
    await show();
    await tap(i);
    plain('after a reload');
  });
  it('With a coach: the same, and what it clashes with, said and shown', async () => {
    const { i, d, other, tap } = await putWrong('coach');
    const told = (when: string) => {
      expect(flipped(i), when).toBe(true);
      expect(line(), when).toMatch(/already sees? this square\.$/);
      expect(looking(), when).toBeGreaterThan(0);
    };
    told('as it goes in');
    expect(calls).toEqual(['sound:wrong', 'haptic:wrong']);
    expect(heard()).toBe(`${String(d)} is not right. ${line()} Mistakes: 1.`);
    await tap(other);
    await tap(i);
    told('tapped again');
    expect(heard()).toBe(line());
  });
  it('On my own, a full board says one is wrong, on the wrong one too, and never which numbers it clashes with', async () => {
    const { i, d, other, tap } = await putWrong('free', true);
    const says = 'One of your numbers isn’t right.';
    expect(line()).toBe(says);
    expect(looking()).toBe(0);
    expect(heard()).toBe(`${String(d)} is not right. ${says} Mistakes: 1.`);
    await tap(other);
    expect(line()).toBe(says);
    await tap(i);
    expect(line()).toBe(says);
    expect(looking()).toBe(0);
  });
  it('On my own, the shapes tip still waits until you leave the wrong number, so its line is heard first', async () => {
    const { store, d, other, tap } = await putWrong('free');
    expect(heard()).toContain(`${String(d)} is not right.`);
    expect(line()).not.toBe(SHAPES_TIP);
    expect(store.get().app.shapesTip).toBeUndefined();
    await tap(other);
    expect(line()).toBe(SHAPES_TIP);
    expect(store.get().app.shapesTip).toBe(true);
  });
});

// The owner, 12/24: "don't grey out a number if it's done (put that in settings so users can choose)."
describe('a finished number on the pad', () => {
  /** The first Easy puzzle, solved but for its first two gaps; `n` has all nine placed. */
  async function nearlyDone(noteStyle: 'full' | 'marks' = 'full') {
    const store = new SaveStore({ adapter: memoryAdapter({}), writeDelay: 0 });
    setSaveStoreForTests(store);
    await flush();
    store.setSettings({ noteStyle });
    store.update(startNewPuzzle(0, 'free'));
    const g = await startPlay(0, 0, 'free', { auto: false, marks: noteStyle === 'marks' });
    const [i = 0, j = 0] = g.given.flatMap((n, k) => (n ? [] : [k]));
    g.data.b = g.solution.map((n, k) => (k === i || k === j ? 0 : n));
    const n = [1, 2, 3, 4, 5, 6, 7, 8, 9].find((d) => d !== g.solution[i] && d !== g.solution[j]) ?? 0;
    store.update(setPlayGame(0, 0, toSave(savePlay({ ...g, selected: -1 }))));
    openPuzzle('resume');
    render(
      <ToastProvider>
        <PlayGame />
      </ToastProvider>,
    );
    for (let k = 0; k < 50 && !document.querySelector('.board'); k++) await flush(100);
    fireEvent.click(document.querySelector(`.board [data-i="${String(i)}"]`) as HTMLElement);
    await flush();
    const key = () => screen.getByRole('button', { name: `${String(n)}, finished` });
    const square = () => document.querySelector(`.board [data-i="${String(i)}"]`)?.getAttribute('aria-label') ?? '';
    return { store, n, key, square };
  }
  it('looks and works like any other: a tap puts it in, and it’s one of the wrong ones', async () => {
    const { n, key, square } = await nearlyDone();
    expect(key().className).toBe('number-pad-key');
    fireEvent.click(key());
    await flush();
    expect(square()).toMatch(new RegExp(`, ${String(n)}, yours, mistake$`));
  });
  it.each(['full', 'marks'] as const)(
    'with notes on it writes a note, and held down the other kind (%s)',
    async (style) => {
      const { n, key, square } = await nearlyDone(style);
      const hold = async () => {
        const at = key();
        fireEvent.pointerDown(at, { button: 0 });
        await flush(450);
        fireEvent.pointerUp(at);
        fireEvent.click(at);
        await flush();
      };
      // held with notes off: a note
      await hold();
      expect(square()).toMatch(new RegExp(`empty, .*notes? ${String(n)}$`));
      fireEvent.keyDown(document.body, { key: 'n' });
      await flush();
      // tapped with notes on: that note goes again
      fireEvent.click(key());
      await flush();
      expect(square()).toMatch(/empty$/);
      // held with notes on: the number
      await hold();
      expect(square()).toMatch(new RegExp(`, ${String(n)}, yours, mistake$`));
    },
  );
  it('Dim finished numbers changes the open puzzle right away: dimmed and off, and back', async () => {
    const { store, key, square } = await nearlyDone();
    act(() => {
      store.setSettings({ dimFinished: true });
    });
    expect(key().className).toContain('is-spent');
    expect(key().getAttribute('aria-disabled')).toBe('true');
    fireEvent.click(key());
    await flush();
    expect(square()).toMatch(/empty$/);
    act(() => {
      store.setSettings({ dimFinished: false });
    });
    expect(key().className).toBe('number-pad-key');
  });
});

it('Why is this number here? is offered for a number you put in, not for one the coach just explained (T9)', async () => {
  const store = new SaveStore({ adapter: memoryAdapter({}), writeDelay: 0 });
  setSaveStoreForTests(store);
  await flush();
  store.update(startNewPuzzle(0, 'coach'));
  const { given } = await playPuzzle(0, 0);
  const solution = solutions(given, 1)[0] ?? [];
  openPuzzle('resume');
  const show = async () => {
    cleanup();
    render(
      <ToastProvider>
        <PlayGame />
      </ToastProvider>,
    );
    await flush();
  };
  await show();
  const why = () => screen.queryByRole('button', { name: 'Why is this number here?' });
  const filled = () => readPlayGame(store.get(), 0)?.data.b.filter(Boolean).length;
  const before = given.filter(Boolean).length;
  for (let k = 0; k < 4; k++) {
    fireEvent.keyDown(document.body, { key: 'h' });
    await flush();
  }
  expect(filled()).toBe(before + 1);
  expect(why()).toBeNull();
  // your own next one has it
  const b = readPlayGame(store.get(), 0)?.data.b ?? [];
  const coach = b.findIndex((n, i) => n && !given[i]);
  const mine = b.indexOf(0);
  const square = (i: number) => document.querySelector(`.board-cell[data-i="${String(i)}"]`) ?? document.body;
  fireEvent.click(square(mine));
  await flush(1000);
  fireEvent.keyDown(square(mine), { key: String(solution[mine]) });
  await flush();
  expect(filled()).toBe(before + 2);
  expect(why()).not.toBeNull();
  // the coach's own stays without it, after a reload too
  fireEvent.click(square(coach));
  await flush();
  expect(why()).toBeNull();
  cleanup();
  openPuzzle('resume');
  await show();
  fireEvent.click(square(coach));
  await flush();
  expect(why()).toBeNull();
});
