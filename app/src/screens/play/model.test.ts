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
  playStuckOn,
  savePlay,
  startPlay,
  values,
  type PlayGame,
} from '../../engine';
import { freshSave, repairBoard } from '../../save/model';
import type { LessonProgress, SaveV1 } from '../../save';
import { freshLessonFor } from '../learn/fresh';
import { LEVELS, PAUSE_TIPS, countWarning, pauseTip, stuckLink, wrongSquares } from './model';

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
  it('Yes on a wrong number shows it (red) and counts as help', async () => {
    const { g, i } = await oneGuess(false);
    const checked = playHint(playHint(g, prefs, 0, true), prefs, 0, true);
    expect(checked.ask).toBeUndefined();
    expect(checked.message).toBe('One of your numbers isn’t right (red). Fix it and the coach can help again.');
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
    expect(playStuckOn(warned)).toBeNull();
  });
  it('asking the coach on a right board adds nothing', async () => {
    const g = await startPlay(0, 0, 'coach', prefs);
    expect(countWarning(g)).toBe(g);
  });
});

describe('the Solved card’s hints and practice (P2, P5)', () => {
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
  it('practice goes to the hardest technique hinted, and nothing without hints', async () => {
    expect(
      playStuckOn(
        await withHints([
          { t: S.NAKED_SUBSET, tier: 1, n: 2 },
          { t: S.SCAN, tier: 1 },
        ]),
      ),
    ).toBe(S.NAKED_SUBSET);
    expect(playStuckOn(await withHints([]))).toBeNull();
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

describe('R17: the paused tip is only about a learned skill', () => {
  const learned = (...ids: string[]) =>
    Object.fromEntries(ids.map((id) => [id, { ...freshLessonFor(), mastered: true }]));
  it('shows nothing with no skill learned, even on Easy', () => {
    expect(pauseTip(0, {})).toBe('');
  });
  it('shows the level’s tip when its skill is learned, else the hardest learned one before it', () => {
    expect(pauseTip(0, learned('hiddensingle'))).toBe(PAUSE_TIPS[0].text);
    expect(pauseTip(3, learned('hiddensingle', 'nakedsubset'))).toBe(PAUSE_TIPS[1].text);
    expect(pauseTip(1, learned('xywing'))).toBe('');
  });
});

describe('C1: after a Play win, what you needed a hint for', () => {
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

  it('a skill not taught yet points at the next lesson, never at Spot drills', () => {
    // Scanning mastered; the hint was for Naked singles, which comes later on the path
    const s = withLessons({ scan: { mastered: true, passed: true, learned: true, stage: 'done' } });
    const link = stuckLink(s, S.NAKED_SINGLE);
    expect(link.href).not.toMatch(/spot/);
    expect(link.href).toBe('#/learn/notes');
    expect(link.line).toBe('Comes later. Your next lesson: Full notes');
  });

  it('when that skill is the next lesson, it opens it', () => {
    const s = withLessons({ scan: { mastered: true, passed: true, learned: true, stage: 'done' } });
    expect(stuckLink(s, S.NOTES)).toEqual({ href: '#/learn/notes', line: 'Your next lesson' });
  });

  it('a skill watched but not mastered still goes to its lesson, not Spot', () => {
    // open on the path (Elimination done): a stored pointer to a locked skill doesn't count (R4-C5)
    const s = withLessons(
      {
        elim: { mastered: true, passed: true, learned: true, stage: 'done' },
        nakedsingle: { learned: true, stage: 'drill' },
      },
      'nakedsingle',
    );
    expect(stuckLink(s, S.NAKED_SINGLE)).toEqual({ href: '#/learn/nakedsingle', line: 'Your next lesson' });
  });

  // R4-C8: Naked singles' Spot practice ends after two found; the link opened the "that's enough" card
  it('a mastered skill whose Spot practice has ended goes to the lesson’s Watch, not Spot', () => {
    const s = withLessons({
      nakedsingle: { mastered: true, passed: true, learned: true, stage: 'done', spot: { ...freshSpot(), got: 2 } },
    });
    expect(stuckLink(s, S.NAKED_SINGLE)).toEqual({
      href: '#/learn/nakedsingle/watch',
      line: 'Look at the lesson again',
    });
  });

  it('a mastered skill with no Spot practice goes to the lesson’s Watch', () => {
    const t = MAIN.find((k) => !hasSpot(k));
    if (t === undefined) throw new Error('every skill has Spot practice');
    const id = T[t]?.id ?? '';
    const s = withLessons({ [id]: { mastered: true, passed: true, learned: true, stage: 'done' } });
    expect(stuckLink(s, t)).toEqual({ href: `#/learn/${id}/watch`, line: 'Look at the lesson again' });
  });

  it('a mastered skill with Spot practice goes to Spot practice, as before', () => {
    const s = withLessons({ nakedsingle: { mastered: true, passed: true, learned: true, stage: 'done' } });
    expect(stuckLink(s, S.NAKED_SINGLE)).toEqual({
      href: '#/learn/nakedsingle/spot',
      line: 'Practice what you got stuck on',
    });
  });
});
