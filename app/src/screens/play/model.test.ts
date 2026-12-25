import { describe, expect, it } from 'vitest';
import {
  MAIN,
  S,
  T,
  candidates,
  freshSpot,
  hasSpot,
  hintName,
  playCheck,
  playEnter,
  playHint,
  playHintCount,
  playNoCheck,
  playHintsGiven,
  playHistory,
  savePlay,
  startPlay,
  values,
  type PlayGame,
} from '../../engine';
import { freshSave, repairBoard } from '../../save/model';
import type { LessonProgress, SaveV1 } from '../../save';
import {
  LEVELS,
  clashAt,
  countWarning,
  doneWords,
  lastPlaced,
  percentDone,
  practiceLink,
  restartPuzzle,
  restingNumber,
  wrongSquares,
} from './model';

const prefs = { auto: false, marks: false };

async function withWrongDigit() {
  const g = await startPlay(0, 0, 'coach', prefs);
  const i = g.given.findIndex((n) => !n);
  const wrong = ((g.solution[i] ?? 1) % 9) + 1;
  return playEnter({ ...g, selected: i, paused: false }, wrong, prefs, 0);
}

/** One number in the first empty square of the first Easy puzzle that clashes with no given: right, or wrong. */
async function oneGuess(right: boolean) {
  const g = await startPlay(0, 0, 'coach', prefs);
  const i = g.given.findIndex((n) => !n);
  const fits = values(candidates(g.given)[i] ?? 0);
  const d = right ? g.solution[i] : fits.find((n) => n !== g.solution[i]);
  if (!d) throw new Error('no wrong number fits');
  return { i, g: playEnter({ ...g, selected: i, paused: false }, d, prefs, 0) };
}
/** Everything a player can see or hear of the game, less the number they put in. */
const seen = (g: PlayGame, i: number) => ({
  message: g.message,
  marks: g.marks,
  hint: g.hint,
  ask: g.ask,
  hintsUsed: playHintCount(g),
  wrong: [...wrongSquares(g, false)],
  board: g.data.b.map((n, j) => (j === i ? 'x' : n)),
});

describe('Hint with Show mistakes off asks before it checks (A4, owner Q4)', () => {
  it('a right guess and a wrong one get the same question, and nothing is checked or counted', async () => {
    const right = await oneGuess(true),
      wrong = await oneGuess(false);
    expect(right.g.data.b[right.i]).not.toBe(wrong.g.data.b[wrong.i]);
    const a = playHint(right.g, prefs, 0, true),
      b = playHint(wrong.g, prefs, 0, true);
    expect(seen(a, right.i)).toEqual(seen(b, wrong.i));
    expect(a.message).toBe('Check your numbers? This shows which ones are wrong.');
    expect(a.ask).toBe('check');
    expect(a.marks).toEqual({});
    expect(a.data.hints).toEqual([]);
    expect(b.data.hints).toEqual([]);
    // Not now: the same quiet line for both, still nothing counted
    const a2 = playNoCheck(a),
      b2 = playNoCheck(b);
    expect(seen(a2, right.i)).toEqual(seen(b2, wrong.i));
    expect(a2.message).toBe('');
    expect(b2.data.hints).toEqual([]);
  });
  it('Yes on a wrong number shows it and counts as help', async () => {
    const { g, i } = await oneGuess(false);
    const checked = playHint(playHint(g, prefs, 0, true), prefs, 0, true);
    expect(checked.ask).toBeUndefined();
    expect(checked.message).toBe('One of your numbers isn’t right. Fix it and the coach can help again.');
    expect(checked.marks.bad).toEqual([i]);
    expect([...wrongSquares(checked, false)]).toEqual([i]);
    expect(checked.data.hints).toEqual([{ t: S.SCAN, tier: 0 }]);
    // erasing it leaves nothing unchecked: the next Hint goes straight to the coach
    const erased = playEnter(checked, 0, prefs, 1);
    expect(playHint(erased, prefs, 1, true).hint).toBe(1);
  });
  it('Yes on right numbers says so and goes on with the hint; it counts as help too', async () => {
    const { g } = await oneGuess(true);
    const checked = playCheck(playHint(g, prefs, 0, true), prefs, 0);
    expect(checked.message).toMatch(/^All your numbers are right\. /);
    expect(checked.hint).toBe(1);
    expect(checked.data.hints.map((h) => h.tier)).toEqual([0, 1]);
    // the next rung needs no new check
    expect(playHint(checked, prefs, 0, true).hint).toBe(2);
  });
  it('a number put in after a check is asked about again', async () => {
    const { g } = await oneGuess(true);
    const checked = playCheck(playHint(g, prefs, 0, true), prefs, 0);
    const j = checked.given.findIndex((n, k) => !n && !checked.data.b[k]);
    const more = playEnter({ ...checked, selected: j }, checked.solution[j] ?? 1, prefs, 1);
    expect(playHint(more, prefs, 1, true).ask).toBe('check');
  });
  it('mistakes shown: Hint names a wrong number straight away, as before', async () => {
    const raw = playHint(await withWrongDigit(), prefs, 0);
    expect(raw.ask).toBeUndefined();
    expect(raw.marks.bad).toHaveLength(1);
  });
});

describe('a wrong-number warning is help (Codex C3)', () => {
  it('is kept once, survives Undo, the save and a backup repair, and names no skill', async () => {
    const warned = countWarning(playHint(await withWrongDigit(), prefs, 0));
    expect(warned.data.hints).toEqual([{ t: S.SCAN, tier: 0 }]);
    expect(countWarning(warned).data.hints).toHaveLength(1);
    expect(playHistory(warned, 'undo').data.hints).toHaveLength(1);
    const g = await startPlay(0, 0, 'coach', prefs, savePlay(warned));
    expect(g.data.hints).toHaveLength(1);
    expect(repairBoard(savePlay(warned).data)?.hints).toHaveLength(1);
    expect(playHintsGiven(warned)).toEqual([]);
  });
  it('asking the coach on a right board adds nothing', async () => {
    const g = await startPlay(0, 0, 'coach', prefs);
    expect(countWarning(g)).toBe(g);
  });
});

describe('the hints a solve used (P2, P5)', () => {
  const withHints = (hints: PlayGame['data']['hints']) =>
    startPlay(0, 0, 'coach', prefs).then((g) => {
      g.data.hints = hints;
      return g;
    });
  it('names each hinted technique once, in order; only Hint presses count, not their later rungs', async () => {
    const g = await withHints([
      { t: S.POINTING, tier: 1, n: 2 },
      { t: S.POINTING, tier: 2, n: 2 },
      { t: S.NAKED_SUBSET, tier: 1, n: 2 },
      { t: S.POINTING, tier: 1, n: 2 },
      { t: S.SCAN, tier: 1 },
    ]);
    expect(playHintsGiven(g).map((h) => h.name)).toEqual(['pointing pair', 'naked pair', 'scanning']);
    expect(hintName(S.NAKED_SINGLE)).toBe('naked single');
    expect(hintName(S.XWING)).toBe('X-Wing');
  });
  it('a Hint press keeps a pair’s size so its name is right', async () => {
    let g = await startPlay(0, 0, 'coach', prefs);
    g = playHint({ ...g, paused: false }, prefs, 0);
    expect(g.data.hints).toHaveLength(1);
    expect(playHintsGiven(g)).toHaveLength(1);
  });
});

describe('the best before a solve, kept with the puzzle (P3)', () => {
  const board = (was: unknown) => ({ b: Array.from({ length: 81 }, () => 0), was });
  it('a time or null stays; anything else goes', () => {
    expect(repairBoard(board(303))?.was).toBe(303);
    expect(repairBoard(board(null))?.was).toBeNull();
    expect(repairBoard(board('5:03'))).not.toHaveProperty('was');
    expect(repairBoard(board(-1))).not.toHaveProperty('was');
  });
});

describe('R18: the start button reads right for every level', () => {
  it('says "an" before Easy and Expert, "a" before Medium and Hard', () => {
    expect(LEVELS.map((l) => `Start ${l.article} ${l.name} puzzle`)).toEqual([
      'Start an Easy puzzle',
      'Start a Medium puzzle',
      'Start a Hard puzzle',
      'Start an Expert puzzle',
    ]);
  });
});

describe('Paused', () => {
  const given = [1, 2, 0, 0, ...Array<number>(77).fill(3)];
  it('says how much is done, and 100% only when it all is', () => {
    expect(percentDone(given, given)).toBe(0);
    expect(percentDone([1, 2, 9, 0, ...given.slice(4)], given)).toBe(50);
    expect(percentDone([1, 2, 9, 9, ...given.slice(4)], given)).toBe(100);
    const long = Array<number>(81).fill(0);
    expect(percentDone([0, ...Array<number>(80).fill(1)], long)).toBe(98);
  });
  it('rests the number with the most left to place', () => {
    expect(restingNumber([0, 1, 1, 2, 2, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8, 9, 9])).toBe(3);
    expect(restingNumber([])).toBe(1);
  });
  it('a full board says only that: not 100% done, and not which number is one short', async () => {
    const g = await startPlay(0, 0, 'coach', prefs);
    const at = g.given.indexOf(0);
    expect(doneWords(g.given, g.given)).toBe('0% done');
    expect(
      doneWords(
        g.solution.map((n, i) => (i === at ? 0 : n)),
        g.given,
      ),
    ).toMatch(/^9\d% done$/);
    const rests = [1, 2, 3, 4, 5, 6, 7, 8, 9].map((d) => {
      const b = g.solution.map((n, i) => (i === at ? d : n));
      expect(doneWords(b, g.given)).toBe('Board full');
      return restingNumber(b);
    });
    expect(new Set(rests).size).toBe(1);
  });
  it('Start over drops this puzzle’s saved game and nothing else', () => {
    const s = freshSave();
    const games = { 'play:0:4': {}, 'play:1:0': {} } as unknown as SaveV1['play']['games'];
    const next = restartPuzzle(0, 4)({ ...s, play: { ...s.play, cur: [4, 0, -1, -1], games } });
    expect(Object.keys(next.play.games)).toEqual(['play:1:0']);
    expect(next.play.cur).toEqual([4, 0, -1, -1]);
  });
});

describe('the last number placed, read from the undo steps the save has always kept', () => {
  const at = async () => {
    const g = await startPlay(0, 0, 'coach', prefs);
    const [a = 0, b = 0] = g.given.flatMap((n, i) => (n ? [] : [i]));
    const right = (i: number) => g.solution[i] ?? 0;
    const put = (x: PlayGame, i: number, n: number) => playEnter({ ...x, selected: i }, n, prefs, 0);
    return { g, a, b, right, put };
  };
  const reopened = (g: PlayGame) =>
    startPlay(g.L, g.s, g.mode, prefs, JSON.parse(JSON.stringify(savePlay(g))) as never);

  it('the same for a right number, a wrong one and one put over another, after a reload too', async () => {
    const { g, a, right, put } = await at();
    const wrong = (right(a) % 9) + 1;
    expect(lastPlaced(g)).toBeNull();
    for (const x of [put(g, a, right(a)), put(g, a, wrong), put(put(g, a, wrong), a, right(a))]) {
      expect(lastPlaced(x)).toBe(a);
      expect(lastPlaced(await reopened(x))).toBe(a);
    }
  });
  it('nothing after a note, an erase, an undo, or an undo and a redo of some of it', async () => {
    const { g, a, b, right, put } = await at();
    const one = put(g, a, right(a));
    const two = put(one, b, right(b));
    expect(lastPlaced({ ...put({ ...one, noteMode: true }, b, 5) })).toBeNull();
    expect(lastPlaced(put(one, a, 0))).toBeNull();
    const undone = playHistory(two, 'undo');
    expect(lastPlaced(undone)).toBeNull();
    expect(lastPlaced(await reopened(undone))).toBeNull();
    expect(lastPlaced(playHistory(playHistory(undone, 'undo'), 'redo'))).toBeNull();
    // a number after an undo is a new last one
    expect(lastPlaced(put(undone, b, right(b)))).toBe(b);
  });
  it('nothing when the save doesn’t say: no undo steps, or a board that changed by more', async () => {
    const { g, a, b, right, put } = await at();
    const two = put(put(g, a, right(a)), b, right(b));
    expect(lastPlaced({ ...two, undo: [] })).toBeNull();
    expect(lastPlaced({ ...two, undo: two.undo.slice(0, 1) })).toBeNull();
  });
});

describe('what counts as wrong', () => {
  it('Show mistakes off marks nothing, not even two of a number in a row', async () => {
    const g = await startPlay(0, 0, 'coach', prefs);
    const i = g.given.findIndex((n) => !n);
    const d = g.given.find((n, k) => n && Math.floor(k / 9) === Math.floor(i / 9)) ?? 0;
    const bad = playEnter({ ...g, selected: i, paused: false }, d, prefs, 0);
    expect([...wrongSquares(bad, false)]).toEqual([]);
    expect([...wrongSquares(bad, true)]).toEqual([i]);
  });
  it('a clash names only numbers that are right', async () => {
    const g = await startPlay(0, 0, 'coach', prefs);
    const [i = 0, j = 0] = g.given.flatMap((n, k) => (n ? [] : [k]));
    const free = values(candidates(g.given)[i] ?? 0).find((n) => n !== g.solution[i]) ?? 0;
    const b = g.data.b.map((n, k) => (k === i ? free : n));
    expect(clashAt({ ...g, data: { ...g.data, b } }, i)).toMatchObject({ at: i, by: [] });
    // two wrong ones that see each other don't blame each other
    const both = b.map((n, k) => (k === j ? free : n));
    if (g.solution[j] !== free) expect(clashAt({ ...g, data: { ...g.data, b: both } }, i).by).not.toContain(j);
  });
});

describe('Solved after a hint: what to practice', () => {
  const withLessons = (lessons: Record<string, object>, up?: string): SaveV1 => {
    const s = freshSave();
    const full = Object.fromEntries(
      Object.entries(lessons).map(([k, v]) => [
        k,
        {
          stage: 'learn',
          step: 0,
          attempts: [],
          mastered: false,
          applied: false,
          passed: false,
          seen: true,
          recent: [],
          ...v,
        },
      ]),
    );
    return {
      ...s,
      learn: { ...s.learn, lessons: full as Record<string, LessonProgress>, last: up ? { id: up, up } : null },
    };
  };

  const hinted = async (...skills: (typeof S)[keyof typeof S][]) => {
    const g = await startPlay(0, 0, 'coach', prefs);
    g.data.hints = skills.map((t) => ({ t, tier: 1 }));
    return g;
  };
  const done = { mastered: true, passed: true, learned: true, stage: 'done' };

  it('nothing without a hint, and nothing for a skill not reached yet', async () => {
    expect(practiceLink(withLessons({ nakedsingle: done }), await hinted())).toBeNull();
    expect(practiceLink(withLessons({ scan: done }), await hinted(S.NAKED_SINGLE))).toBeNull();
  });
  // round 5a: a hint for a skill you haven't had yet used to be skipped, and the row named a later one
  it('only the first skill a hint was needed for: nothing when it isn’t one you’ve had, whatever came after', async () => {
    const s = withLessons({ nakedsingle: done });
    expect(practiceLink(s, await hinted(S.XWING, S.NAKED_SINGLE))).toBeNull();
    expect(practiceLink(s, await hinted(S.NAKED_SINGLE, S.XWING))?.t).toBe(S.NAKED_SINGLE);
  });
  it('named as the button does it', async () => {
    const s = withLessons({ nakedsingle: done });
    expect(practiceLink(s, await hinted(S.NAKED_SINGLE))).toEqual({
      t: S.NAKED_SINGLE,
      href: '#/learn/nakedsingle/spot',
      label: `Practice ${(T[S.NAKED_SINGLE]?.name ?? '').toLowerCase()}`,
    });
    expect(practiceLink(withLessons({ xwing: done }), await hinted(S.XWING))?.label).toMatch(/^Practice X-Wing/);
  });
  // R4-C8: Naked singles' Spot practice ends after two found; the link opened the "that's enough" card
  it('not mastered, no Spot practice, or Spot practice used up: the lesson’s own practice', async () => {
    const own = { href: '#/learn/nakedsingle/practice' };
    const learned = withLessons({ nakedsingle: { learned: true, stage: 'drill' } });
    expect(practiceLink(learned, await hinted(S.NAKED_SINGLE))).toMatchObject(own);
    const spent = withLessons({ nakedsingle: { ...done, spot: { ...freshSpot(), got: 2 } } });
    expect(practiceLink(spent, await hinted(S.NAKED_SINGLE))).toMatchObject(own);
    const t = MAIN.find((k) => !hasSpot(k));
    if (t === undefined) throw new Error('every skill has Spot practice');
    const id = T[t]?.id ?? '';
    const g = await hinted();
    g.data.hints = [{ t, tier: 1 }];
    expect(practiceLink(withLessons({ [id]: done }), g)?.href).toBe(`#/learn/${id}/practice`);
  });
});
