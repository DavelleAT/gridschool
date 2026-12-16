// Restore checks an open Play puzzle against its puzzle's givens before anything is replaced (Codex R1 #8): a board
// Play would throw away when it opens it refuses the code instead of restoring as a success that loses the game.
import { describe, expect, it } from 'vitest';
import {
  applySessionKey,
  buildLearnTask,
  lessonSteps,
  nextPractice,
  questionAnswer,
  submitQuestion,
  playEnter,
  playPuzzle,
  pool,
  resumePractice,
  resumeWarmStep,
  savePlay,
  savePractice,
  saveWarmStep,
  startPlay,
  startPractice,
  startUseIt,
  tIndex,
} from '../../engine';
import { SaveStore, memoryAdapter, playGameKey, readPlayGame, type SaveV1 } from '../../save';
import { backupPayload, makeBackupCode } from '../../save/backup';
import { freshSave } from '../../save/model';
import { lessonOf } from '../learn/model';
import { gamesOpen, restoreOpens, roundsOpen } from './restoreCheck';

const noNotes = () => Array.from({ length: 81 }, () => 0);
function withGame(b: number[]): SaveV1 {
  const s = freshSave();
  const game = {
    data: {
      b,
      notes: noNotes(),
      corner: noNotes(),
      center: noNotes(),
      removed: noNotes(),
      proven: noNotes(),
      mistakes: 0,
      log: [],
      hints: [],
      last: null,
      reasons: {},
    },
    undo: [],
    redo: [],
    noteMode: false,
    markMode: null,
    lastMark: 'center',
    elapsed: 5,
    uses: null,
    mode: 'coach',
    paused: false,
    hint: 0,
  };
  return { ...s, play: { ...s.play, n: [1, 0, 0, 0], cur: [0, -1, -1, -1], games: { [playGameKey(0, 0)]: game } } };
}

describe('Restore checks open Play puzzles against their givens (Codex R1 #8)', () => {
  it('a board that doesn’t fit its puzzle (81 zeros) is refused before anything changes', async () => {
    const store = new SaveStore({ adapter: memoryAdapter() });
    const r = await store.checkRestore(await makeBackupCode(withGame(noNotes())), 'home', gamesOpen);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.message).toBe('That code didn’t work. Copy the whole thing, starting with GS.');
  });

  it('a board that fits comes over, and Play opens it as it was', async () => {
    const { given } = await playPuzzle(0, 0);
    const b = [...given];
    const empty = b.indexOf(0);
    b[empty] = 7;
    const store = new SaveStore({ adapter: memoryAdapter() });
    const r = await store.checkRestore(await makeBackupCode(withGame(b)), 'home', gamesOpen);
    if (!r.ok) throw new Error(r.message);
    const saved = readPlayGame(r.pending, 0);
    if (!saved) throw new Error('no game');
    const g = await startPlay(0, 0, 'coach', undefined, saved as never);
    expect(g.data.b[empty]).toBe(7);
    expect(g.elapsed).toBe(5);
  });
});

describe('Restore only counts and offers Use it boards the lesson resumes (Codex re-review #8)', () => {
  const XWING = tIndex('xwing'),
    NOTES = tIndex('notes');
  const first = (t: number) => {
    const p = pool(t as never, 'apply')[0];
    if (!p) throw new Error('no Use it puzzle');
    return { p, key: applySessionKey(t as never, p) };
  };
  const withSessions = (sessions: Record<string, unknown>): SaveV1 => {
    const s = freshSave();
    return { ...s, learn: { ...s.learn, sessions } };
  };
  const check = async (sessions: Record<string, unknown>) =>
    new SaveStore({ adapter: memoryAdapter() }).checkRestore(
      await makeBackupCode(withSessions(sessions)),
      'home',
      restoreOpens,
    );

  it('an X-Wing board of 81 zeros (the lesson would start it fresh, without the coach flag) is refused', async () => {
    const { key } = first(XWING);
    const r = await check({
      [key]: { b: '0'.repeat(81), m: [], order: [], mistakes: 0, hints: 3, hint: 0, told: true },
    });
    expect(r.ok).toBe(false);
  });

  it('a board for a puzzle no lesson has, or in the other kind of session, is refused', async () => {
    const { p } = first(XWING);
    expect((await check({ ['apply:xwing:zzzzzz']: { b: p.b, hints: 1 } })).ok).toBe(false);
    // an X-Wing session saved as a Notes one, a Notes session saved as a board
    expect((await check({ [first(XWING).key]: { cell: 0, hints: 1, hint: 0, notesBy: {} } })).ok).toBe(false);
    expect((await check({ [first(NOTES).key]: { b: first(NOTES).p.b, hints: 1 } })).ok).toBe(false);
  });

  it('a board that fits comes over, is counted, and the lesson resumes it with the coach flag', async () => {
    const { key } = first(XWING);
    const fresh = startUseIt(XWING as never, 0);
    if (!('b' in fresh)) throw new Error('no board');
    const empty = fresh.b.findIndex((n) => !n);
    const b = [...fresh.b];
    b[empty] = fresh.sol[empty] ?? 0;
    const saved = { b: b.join(''), m: [], order: [empty], mistakes: 0, hints: 3, hint: 0, told: true as const };
    const r = await check({ [key]: saved });
    if (!r.ok) throw new Error(r.message);
    expect(r.inCode.open).toBe(1);
    const back = startUseIt(XWING as never, 0, r.pending.learn.sessions[key] as never);
    expect('b' in back && back.b[empty]).toBe(b[empty]);
    expect('told' in back && back.told).toBe(true);
  });

  it('a Notes board that fits comes over too', async () => {
    const { key } = first(NOTES);
    const r = await check({ [key]: { cell: -1, hints: 1, hint: 0, notesBy: {}, told: true } });
    expect(r.ok).toBe(true);
  });
});

// Codex R1-lite review #2: Play's clock is in milliseconds (Date.now() deltas, savePlay keeps them as they are), and a
// code's open puzzle was checked as if it held seconds, under 360000: six minutes of Play refused the whole code. A
// real game from startPlay and savePlay, a correct number and Scanning mastered, with the clock at each length.
describe('R1L-C2: a long game still restores (the clock is in milliseconds)', () => {
  const MIN = 60_000;
  async function playedSave(elapsed: number): Promise<{ save: SaveV1; cell: number; n: number }> {
    const g0 = await startPlay(0, 0, 'coach');
    const cell = g0.given.indexOf(0);
    const n = g0.solution[cell] ?? 0;
    const g = playEnter({ ...g0, selected: cell }, n, { auto: false, marks: false }, 1);
    const s = freshSave();
    const saved = savePlay({ ...g, elapsed });
    const save: SaveV1 = {
      ...s,
      learn: {
        ...s.learn,
        lessons: { ...s.learn.lessons, scan: { ...s.learn.lessons.scan, mastered: true } as never },
      },
      play: { ...s.play, n: [1, 0, 0, 0], cur: [0, -1, -1, -1], games: { [playGameKey(0, 0)]: saved } },
    };
    return { save, cell, n };
  }
  /** a GS0 code for a payload, as makeBackupCode writes one */
  const gs0 = (p: unknown): string => {
    const bytes = new TextEncoder().encode(JSON.stringify(p));
    return (
      'GS0.' +
      btoa(String.fromCharCode(...bytes))
        .replace(/\+/g, '-')
        .replace(/\//g, '_')
        .replace(/=+$/, '')
    );
  };
  /** main 87ff5c2's code: the same payload without learnSessions (main's backupPayload) */
  const mainCode = (s: SaveV1): string => {
    const p = backupPayload(s);
    delete p.learnSessions;
    return gs0(p);
  };

  it.each([
    ['just under 6 minutes', 6 * MIN - 1],
    ['6 minutes', 6 * MIN],
    ['10 minutes', 10 * MIN],
    ['1 hour', 60 * MIN],
    ['10 hours', 600 * MIN],
    ['100 hours', 6000 * MIN],
  ])(
    '%s: codes from this build and from main come back, the game opens with its clock and the move',
    async (_n, ms) => {
      const { save, cell, n } = await playedSave(ms);
      for (const code of [
        await makeBackupCode(save),
        await makeBackupCode(save, { compress: false }),
        mainCode(save),
      ]) {
        const store = new SaveStore({ adapter: memoryAdapter() });
        const r = await store.checkRestore(code, 'home', restoreOpens);
        if (!r.ok) throw new Error(r.message);
        expect(r.inCode).toMatchObject({ learned: 1, open: 1 });
        expect(store.applyRestore(r).ok).toBe(true);
        const back = readPlayGame(store.get(), 0);
        if (!back) throw new Error('no game');
        const g = await startPlay(0, 0, 'coach', undefined, back as never);
        expect(g.elapsed).toBe(ms);
        expect(g.data.b[cell]).toBe(n);
        expect(store.get().learn.lessons.scan?.mastered).toBe(true);
      }
    },
  );

  it('a clock that isn’t a time (negative, not a number, endless) still refuses the code', async () => {
    const { save } = await playedSave(MIN);
    for (const elapsed of [-1, 'soon', null, Infinity]) {
      const g = save.play.games[playGameKey(0, 0)] as Record<string, unknown>;
      const payload = { ...backupPayload(save), games: { [playGameKey(0, 0)]: { ...g, elapsed } } };
      const r = await new SaveStore({ adapter: memoryAdapter() }).checkRestore(gs0(payload), 'home', restoreOpens);
      expect(r.ok).toBe(false);
    }
  });
});

// Codex R1-lite review #3: a warm-up step or a Practice round in a code that the lesson can't resume (one damaged field
// in an engine-made save) was offered and counted, then crashed the warm-up or started a fresh round. Restore now
// resumes each one through the engine first: one that would break the lesson refuses the code and the device's save
// stays; one the lesson would quietly drop (start fresh) is left out and never counted.
describe('R1L-C3: warm-ups and Practice rounds in a code are ones the lesson resumes', () => {
  const KITE = tIndex('kite') as never,
    SINGLE = tIndex('nakedsingle') as never;
  /** a device with Scanning mastered, its save on disk */
  function device() {
    const a = memoryAdapter();
    const store = new SaveStore({ adapter: a, writeDelay: 0 });
    store.update((s) => ({
      ...s,
      learn: { ...s.learn, lessons: { ...s.learn.lessons, scan: { ...lessonOf(s, 0), mastered: true } } },
    }));
    store.flush();
    return { a, store, before: a.data.get('gsnext.save') };
  }
  /** a code whose save has Kite at the warm-up, step 1, and these sessions */
  const codeWith = (sessions: Record<string, unknown>): Promise<string> => {
    const s = freshSave();
    const kite = { ...lessonOf(s, KITE), seen: true, stage: 'drill' as const, step: 1 };
    const save = { ...s, learn: { ...s.learn, lessons: { ...s.learn.lessons, kite }, sessions: {} } };
    // as a code carries them (damaged codes too: the payload is written as is)
    const p = { ...backupPayload(save), learnSessions: sessions };
    return Promise.resolve(gs0(p));
  };
  const gs0 = (p: unknown): string => {
    const bytes = new TextEncoder().encode(JSON.stringify(p));
    return (
      'GS0.' +
      btoa(String.fromCharCode(...bytes))
        .replace(/\+/g, '-')
        .replace(/\//g, '_')
        .replace(/=+$/, '')
    );
  };
  const warm = () => {
    const task = buildLearnTask(KITE, 1);
    if (!task) throw new Error('no warm-up step');
    return saveWarmStep(task, 1);
  };
  const round = () => savePractice(startPractice(SINGLE, 12345).round);
  async function refused(sessions: Record<string, unknown>) {
    const { a, store, before } = device();
    const r = await store.checkRestore(await codeWith(sessions), 'home', restoreOpens);
    expect(r.ok).toBe(false);
    expect(a.data.get('gsnext.save')).toBe(before);
    expect(store.get().learn.lessons.scan?.mastered).toBe(true);
  }
  async function leftOut(sessions: Record<string, unknown>) {
    const { store } = device();
    const r = await store.checkRestore(await codeWith(sessions), 'home', restoreOpens);
    if (!r.ok) throw new Error(r.message);
    expect(r.inCode.open).toBe(0);
    expect(store.applyRestore(r).ok).toBe(true);
    expect(Object.keys(store.get().learn.sessions).filter((k) => /^(warm|drill):/.test(k))).toEqual([]);
  }

  it('a warm-up step with one field damaged (sel as {}, notes as 5, cuts as text, no step) refuses the code', async () => {
    for (const damage of [{ sel: {} }, { notes: 5 }, { cuts: 'abc' }, { sel: null }, { step: 'one' }]) {
      await refused({ 'warm:kite': { steps: { 1: { ...warm(), ...damage } } } });
    }
    await refused({ 'warm:kite': { steps: [warm()] } });
  });

  it('a Practice round with one field damaged refuses the code', async () => {
    const r = round();
    if (!r.cur) throw new Error('no question');
    for (const damage of [{ used: 7 }, { cur: { ...r.cur, sel: {} } }, { cur: { ...r.cur, src: null } }, { i: -1 }]) {
      await refused({ 'drill:nakedsingle:drill': { ...r, ...damage } });
    }
  });

  it('a round the lesson would start fresh (an empty plan) or a warm-up step for another board: left out, not counted', async () => {
    await leftOut({ 'drill:nakedsingle:drill': { plan: [], hist: [], i: 0 } });
    await leftOut({ 'warm:kite': { steps: { 1: { ...warm(), h: 'zzz' } } } });
    await leftOut({ 'warm:kite': { steps: { 9: { ...warm(), step: 9 } } } });
  });

  it('a real warm-up step and Practice round come over, are counted, and the lesson resumes them', async () => {
    const { store } = device();
    const w = warm(),
      p = round();
    const r = await store.checkRestore(
      await codeWith({ 'warm:kite': { steps: { 1: w } }, 'drill:nakedsingle:drill': p }),
      'home',
      restoreOpens,
    );
    if (!r.ok) throw new Error(r.message);
    expect(r.inCode.open).toBe(2);
    expect(store.applyRestore(r).ok).toBe(true);
    const s = store.get();
    const back = resumeWarmStep(KITE, 1, (s.learn.sessions['warm:kite'] as { steps: Record<number, never> }).steps[1]);
    expect(back?.state).toBe(w.state);
    expect(resumePractice(SINGLE, s.learn.sessions['drill:nakedsingle:drill'] as never)?.round.task).toBeTruthy();
  });

  it('a save holding an old session the lessons ignore still makes a code that restores (it stays behind)', async () => {
    const s = freshSave();
    const save = {
      ...s,
      learn: {
        ...s.learn,
        lessons: { ...s.learn.lessons, scan: { ...lessonOf(s, 0), mastered: true } },
        // the live app's old shapes (fixtures v7-full and v4-by-id), and a good warm-up step
        sessions: { 'warm:kite': { steps: [1, 2] }, 'drill:elim:drill': { plan: [] }, 'warm:scan': {} },
      },
    };
    const r = await new SaveStore({ adapter: memoryAdapter() }).checkRestore(
      await makeBackupCode(save),
      'home',
      restoreOpens,
    );
    if (!r.ok) throw new Error(r.message);
    expect(r.inCode).toMatchObject({ learned: 1, open: 0 });
  });
});

// Codex R1-lite recheck: a Practice round whose open explanation question has its choice out of range (99) or missing
// resumed fine, was counted, and the first Check after the restore threw (no option 99 to explain). Restore now checks
// each resumed answer against the question's own options: one that doesn't fit is left out like a stale round.
describe('R1L-C7: a resumed answer must point at one of its question’s options', () => {
  const SINGLE = tIndex('nakedsingle') as never;
  /** Codex's repro: the first answer shown, on to question 2, an open explanation question */
  function roundOnQuestion2() {
    const ps = startPractice(SINGLE, 12345);
    const task = ps.round.task;
    if (!task) throw new Error('no question');
    const shown = submitQuestion(questionAnswer(task)).question;
    const next = nextPractice({ ...ps, round: { ...ps.round, task: shown } });
    const saved = savePractice(next.round);
    if (saved.cur?.src.kind !== 'explain' || saved.cur.state !== 'open') throw new Error('not an open explanation');
    return saved;
  }
  function device() {
    const a = memoryAdapter();
    const store = new SaveStore({ adapter: a, writeDelay: 0 });
    store.update((s) => ({
      ...s,
      learn: { ...s.learn, lessons: { ...s.learn.lessons, scan: { ...lessonOf(s, 0), mastered: true } } },
    }));
    store.flush();
    return { a, store };
  }
  const codeWith = (round: unknown) => {
    const s = freshSave();
    const L = {
      ...lessonOf(s, SINGLE),
      stage: 'drill' as const,
      seen: true,
      learned: true as const,
      warm: true as const,
    };
    const save = { ...s, learn: { ...s.learn, lessons: { ...s.learn.lessons, nakedsingle: L }, sessions: {} } };
    const p = { ...backupPayload(save), learnSessions: { 'drill:nakedsingle:drill': round } };
    return 'GS0.' + Buffer.from(JSON.stringify(p)).toString('base64url');
  };
  /** restore the code, then open Practice as the lesson does and press Check before picking */
  async function restoreThenCheck(round: unknown) {
    const { store } = device();
    const r = await store.checkRestore(codeWith(round), 'home', restoreOpens);
    if (!r.ok) throw new Error(r.message);
    expect(store.applyRestore(r).ok).toBe(true);
    const s = store.get();
    const L = lessonOf(s, SINGLE);
    const ps =
      resumePractice(SINGLE, s.learn.sessions['drill:nakedsingle:drill'] as never, L, s.learn.how.drill) ??
      startPractice(SINGLE, 1, L, s.learn.how.drill);
    const task = ps.round.task;
    if (!task) throw new Error('no question');
    return { open: r.inCode.open, kept: !!s.learn.sessions['drill:nakedsingle:drill'], checked: submitQuestion(task) };
  }

  it('choice 99 or no choice: left out, not counted, and the first Check after the restore works', async () => {
    const saved = roundOnQuestion2();
    const cur = saved.cur as unknown as Record<string, unknown>;
    const missing = { ...cur };
    delete missing.choice;
    for (const bad of [{ ...cur, choice: 99 }, missing, { ...cur, choice: -1 }, { ...cur, choice: 1.5 }]) {
      const r = await restoreThenCheck({ ...saved, cur: bad });
      expect(r.open).toBe(0);
      expect(r.kept).toBe(false);
      expect(r.checked.question.issue).toMatch(/first\.$/);
    }
  });

  it('the control: no choice yet (null) comes over, is counted, and Check asks for an answer', async () => {
    const r = await restoreThenCheck(roundOnQuestion2());
    expect(r.open).toBe(1);
    expect(r.kept).toBe(true);
    expect(r.checked.question.issue).toBe('Pick an answer first.');
  });

  it('a real choice comes over and Check checks it', async () => {
    const saved = roundOnQuestion2();
    const r = await restoreThenCheck({ ...saved, cur: { ...saved.cur, choice: 0 } });
    expect(r.kept).toBe(true);
    expect(r.checked.question.state === 'open' ? r.checked.question.issue : '').toBe('');
  });

  it('a yes/no or order answer that isn’t one of the options, or a square off the board, is left out too', async () => {
    const saved = roundOnQuestion2();
    for (const damage of [{ yes: 7 }, { pick: 999 }, { cell: 81, digit: 5 }, { digit: 12 }]) {
      const r = await restoreThenCheck({ ...saved, cur: { ...saved.cur, ...damage } });
      expect(r.kept).toBe(false);
    }
  });

  it('a refused code still leaves the device save as it was (a damaged warm-up beside the bad round)', async () => {
    const { a, store } = device();
    const before = a.data.get('gsnext.save');
    const saved = roundOnQuestion2();
    const s = freshSave();
    const p = {
      ...backupPayload(s),
      learnSessions: {
        'drill:nakedsingle:drill': { ...saved, cur: { ...saved.cur, choice: 99 } },
        'warm:kite': { steps: { 1: { step: 1, h: 'x', sel: {} } } },
      },
    };
    const r = await store.checkRestore(
      'GS0.' + Buffer.from(JSON.stringify(p)).toString('base64url'),
      'home',
      restoreOpens,
    );
    expect(r.ok).toBe(false);
    expect(a.data.get('gsnext.save')).toBe(before);
  });
});

describe('R1L-C7: every real round and warm-up step still comes over', () => {
  it('each skill’s Practice round, every question open and answered, to its end, and each warm-up step', async () => {
    const { IDS } = await import('../../engine');
    for (const id of IDS) {
      const t = tIndex(id) as never;
      const sessions: Record<string, unknown> = {};
      let ps = startPractice(t, 777);
      for (let n = 0; n < 40 && ps.round.task; n++) {
        const task = ps.round.task;
        const done = submitQuestion(questionAnswer(task)).question;
        // saved with the question open, then answered, at every question of the round
        for (const q of [task, done]) {
          sessions['drill:' + id + ':drill'] = savePractice({ ...ps.round, task: q });
          const pending = { ...freshSave(), learn: { ...freshSave().learn, sessions: { ...sessions } } };
          const back = (await roundsOpen(pending)) as SaveV1;
          expect(Object.keys(back.learn.sessions), id + ' question ' + String(n)).toContain('drill:' + id + ':drill');
        }
        ps = nextPractice({ ...ps, round: { ...ps.round, task: done } });
      }
      const steps: Record<number, unknown> = {};
      for (let step = 1; step < lessonSteps(t).length; step++) {
        const task = buildLearnTask(t, step);
        if (task) steps[step] = saveWarmStep(submitQuestion(questionAnswer(task)).question, step);
      }
      if (!Object.keys(steps).length) continue;
      const pending = { ...freshSave(), learn: { ...freshSave().learn, sessions: { ['warm:' + id]: { steps } } } };
      const back = (await roundsOpen(pending)) as SaveV1;
      expect((back.learn.sessions['warm:' + id] as { steps: object }).steps, id).toEqual(steps);
    }
  });
});
