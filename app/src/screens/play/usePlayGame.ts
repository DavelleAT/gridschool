// The puzzle in play: loaded from the save, changed through the engine, saved back after every change, with the
// clock. Mirrors the live app's js/play.js (startGame, persistGame, enter, giveHint, the undo/redo actions, the
// press-and-hold, the timer and its saves on hide and leave).
import { useCallback, useEffect, useRef, useState } from 'react';
import { download } from '../../shell/download';
import {
  playEnter,
  playHint,
  playHistory,
  playNoCheck,
  playWhy,
  savePlay,
  startExtraPlay,
  startPlay,
  startSkillPlay,
  wholeSecs,
  type PlayGame,
  type PlayPreferences,
} from '../../engine';
import {
  getSaveStore,
  keepOwnSolve,
  markPractice,
  readPlayGame,
  recordExtraSolve,
  recordSkillSolve,
  recordSolve,
  setExtraGame,
  setPlayGame,
  setSkillGame,
  useSave,
  useSaveStatus,
  useSettings,
  type Recipe,
  type SaveV1,
} from '../../save';
import { solving as solvingMotion } from '../../motion';
import { announce, placedLine } from '../../ui/announce';
import { feedback } from '../../ui/feedback';
import type { BoardFlash } from '../../ui/board/Board';
import { doneUnits, numbersOf, type UnitName } from '../../ui/board/boardLogic';
import { countWarning, fromSave, fullWords, lastPlaced, playPrefs, tipSeen, toSave, whyWrong } from './model';
import { solveOf } from '../dare/dareModel';
import { savedExtra } from './extraPuzzle';
import { savedSkill } from './skillPuzzle';
import { idOf } from '../learn/model';

/** How the puzzle opens: resume (Continue, Start: the clock runs) or paused (a reload, as the live app opens it). */
export type OpenIntent = 'resume' | 'paused';

const PERSIST_TICKS = 15;
/** How long the last number placed stays outlined on coming back (Board.css, board-last). */
const LAST_MS = 2000;
const PICK_FIRST = 'Tap a square first.';

export type NoteModeChoice = 'off' | 'notes' | 'corner' | 'center';

const finishes = (units: readonly UnitName[]) =>
  units.length ? `That finishes ${units.map((u) => 'a ' + u).join(' and ')}.` : '';

/** Which puzzle a page plays: the level's, the one for a skill, or one from elsewhere by its name. */
export type Which = 'level' | 'skill' | { extra: string };
/** Which one that is in the save: a level's by its place in the library, a skill's by its numbers. */
const placeOf = (g: PlayGame): string =>
  g.extra !== undefined
    ? `x:${g.extra}`
    : g.skill === undefined
      ? `${String(g.L)}:${String(g.s)}`
      : `${idOf(g.skill)}:${g.given.join('')}`;
/** The one to open; '' for none. */
function openAt(s: SaveV1, skill: boolean, extra: string | null): string {
  if (extra !== null) return savedExtra(s, extra) ? `x:${extra}` : '';
  if (skill) {
    const p = savedSkill(s);
    return p ? `${p.id}:${p.text}` : '';
  }
  const cur = s.play.cur[s.play.level] ?? -1;
  return cur < 0 ? '' : `${String(s.play.level)}:${String(cur)}`;
}
async function load(s: SaveV1, skill: boolean, extra: string | null, prefs: PlayPreferences): Promise<PlayGame> {
  if (extra !== null) {
    const p = savedExtra(s, extra);
    if (!p) throw new Error('No such puzzle');
    const puzzle = { given: p.board, solution: p.solution };
    return startExtraPlay(extra, puzzle, p.game?.mode ?? s.play.mode, prefs, p.game ? fromSave(p.game) : undefined);
  }
  if (skill) {
    const p = savedSkill(s);
    if (!p) throw new Error('No puzzle for a skill');
    return startSkillPlay(p.t, p.given, p.game?.mode ?? s.play.mode, prefs, p.game ? fromSave(p.game) : undefined);
  }
  const { level } = s.play;
  const saved = readPlayGame(s, level);
  const cur = s.play.cur[level] ?? 0;
  return startPlay(level, cur, saved?.mode ?? s.play.mode, prefs, saved ? fromSave(saved) : undefined);
}
/** Its game, into the save, while the puzzle is still there: one that was quit or replaced never comes back. */
const keep = (g: PlayGame, saved: ReturnType<typeof toSave>): Recipe =>
  g.extra !== undefined
    ? setExtraGame(g.extra, saved, Date.now())
    : g.skill !== undefined
      ? setSkillGame(idOf(g.skill), g.given.join(''), saved)
      : (s) => (s.play.cur[g.L] === g.s ? setPlayGame(g.L, g.s, saved)(s) : s);
/** A puzzle at a level has a best time; no other does. */
const atLevel = (g: PlayGame): boolean => g.skill === undefined && g.extra === undefined;

function createClock() {
  let elapsed = 0;
  const listeners = new Set<() => void>();
  return {
    read: () => elapsed,
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    set(ms: number) {
      elapsed = ms;
      for (const listener of listeners) listener();
    },
  };
}

export interface PlayApi {
  clock: ReturnType<typeof createClock>;
  game: PlayGame | null;
  /** loading: the puzzle is on its way; none: no puzzle open at this difficulty */
  phase: 'loading' | 'ready' | 'none' | 'failed';
  retry: () => void;
  prefs: PlayPreferences;
  /** this tab saves and the puzzle is open and running: moves are taken */
  canAct: boolean;
  flash: BoardFlash | null;
  /** you've just come back to the puzzle: the square of the last number placed, for a moment */
  last: number | null;
  /** a short line about the last key: what to do first, or why nothing changed ('' for none) */
  nudge: string;
  /** a wrong number just went in, or a check just showed one: its id, 0 before any */
  mistake: number;
  /** the coach's "why" words for a digit you placed (a coached game) */
  why: string;
  select: (i: number) => void;
  /** `typed`: from the keyboard, so your square stays picked for the arrow keys */
  digit: (n: number, typed?: boolean) => void;
  /** press and hold a digit: a note in digits mode, a digit in notes mode (the other kind, without switching) */
  hold: (n: number) => void;
  erase: () => void;
  hint: () => void;
  /** On my own: a coach from here on, in this puzzle only. Its numbers, notes, steps and time stay. */
  bringCoach: () => void;
  /** No to the coach's "Check your numbers?" */
  noCheck: () => void;
  explain: () => void;
  setNoteMode: (mode: NoteModeChoice) => void;
  undo: () => void;
  redo: () => void;
  pause: () => void;
  resume: () => void;
  /** save now, paused (leaving the puzzle) */
  leave: () => void;
  /** a new puzzle (the open one in its place ends); it opens with the clock running. Its numbers may still be on
   *  their way */
  startFresh: (recipe: Recipe | Promise<Recipe>) => void;
  /** it goes, for good, by this change (quitPlace); false: this tab can't save, or it's another one now, and nothing
   *  changed */
  quit: (change: Recipe) => boolean;
}

export function usePlayGame(intent: OpenIntent, which: Which = 'level'): PlayApi {
  const skill = which === 'skill',
    extra = typeof which === 'object' ? which.extra : null;
  const status = useSaveStatus();
  const [settings] = useSettings();
  const at = useSave((s) => openAt(s, skill, extra));
  const lessons = useSave((s) => s.learn.lessons);
  const prefs = playPrefs(settings, lessons);
  const prefsRef = useRef(prefs);
  const canSave = status.canSave;
  const canSaveRef = useRef(canSave);
  const showMistakesRef = useRef(settings.showMistakes);
  useEffect(() => {
    showMistakesRef.current = settings.showMistakes;
    prefsRef.current = prefs;
    canSaveRef.current = canSave;
  });

  const [game, setGameState] = useState<PlayGame | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [phase, setPhase] = useState<PlayApi['phase']>('loading');
  const [flash, setFlash] = useState<BoardFlash | null>(null);
  const [last, setLast] = useState<number | null>(null);
  const [why, setWhy] = useState('');
  const [nudge, setNudge] = useState('');
  const [mistake, setMistake] = useState(0);
  const gameRef = useRef<PlayGame | null>(null);
  const intentRef = useRef<OpenIntent>(intent);
  const flashId = useRef(0);

  const persist = useCallback((g: PlayGame | null) => {
    if (!g || !getSaveStore().getStatus().canSave) return;
    getSaveStore().update(keep(g, toSave(savePlay(g))));
  }, []);

  const [clock] = useState(createClock);
  const setGame = useCallback(
    (g: PlayGame | null) => {
      gameRef.current = g;
      clock.set(g?.elapsed ?? 0);
      setGameState(g);
    },
    [clock],
  );

  /** Back to an open puzzle: where you left off. Not over a hint, whose own outlines it would mix with. */
  const cameBack = useCallback((g: PlayGame) => {
    setLast(g.paused || g.hint || g.message ? null : lastPlaced(g));
  }, []);
  useEffect(() => {
    if (last === null) return;
    const t = window.setTimeout(() => {
      setLast(null);
    }, LAST_MS);
    return () => {
      window.clearTimeout(t);
    };
  }, [last]);

  // ---------------------------------------------------------------- load (and again when this tab takes over)
  useEffect(() => {
    if (!at) return;
    let live = true;
    // the same puzzle loading again (this tab lost or took the claim): keep what's on screen, board or Paused
    const shown = gameRef.current;
    const pause = shown && placeOf(shown) === at ? shown.paused : intentRef.current === 'paused';
    void download(load(getSaveStore().get(), skill, extra, prefsRef.current)).then(
      (g) => {
        if (!live) return;
        if (!g.data.finished) g.paused = pause;
        // the intent is for this opening only
        if (canSave) intentRef.current = 'paused';
        setGame(g);
        // what the line said was about the game before
        setWhy('');
        setNudge('');
        cameBack(g);
        setPhase('ready');
        // a saved game that didn't fit its puzzle starts fresh, and that is saved (the live startGame)
        persist(g);
      },
      () => {
        if (live) setPhase('failed');
      },
    );
    return () => {
      live = false;
    };
  }, [at, skill, extra, canSave, persist, setGame, cameBack, attempt]);

  // ---------------------------------------------------------------- the clock
  // It runs while the puzzle is on screen, open, not paused, and this tab saves.
  const running = !!game && !game.paused && !game.data.finished && canSave;
  const lastTick = useRef(0);
  const ticks = useRef(0);
  const tick = useCallback(
    (hiding = false) => {
      const now = Date.now();
      // no tick yet: the clock hasn't started
      const dt = lastTick.current ? Math.max(0, now - lastTick.current) : 0;
      lastTick.current = now;
      const g = gameRef.current;
      if (!g || g.paused || g.data.finished || (document.hidden && !hiding)) return null;
      const next = { ...g, elapsed: g.elapsed + dt };
      gameRef.current = next;
      clock.set(next.elapsed);
      return next;
    },
    [clock],
  );
  useEffect(() => {
    if (!running) return;
    lastTick.current = Date.now();
    const t = window.setInterval(() => {
      const g = tick();
      if (g && ++ticks.current % PERSIST_TICKS === 0) persist(g);
    }, 1000);
    // the game and its clock go into the save as the page hides or closes, just before the store writes and gives
    // its claim back (hunt B11: a listener of our own ran after that, so a reload lost the time since the last save)
    const offLeave = getSaveStore().onLeave(() => {
      persist(tick(true));
    });
    const onVisibility = () => {
      if (document.hidden) return;
      lastTick.current = Date.now();
      if (gameRef.current) cameBack(gameRef.current);
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      // the time up to now counts (a pause, a dialog, leaving)
      const g = tick(true);
      if (g) persist(g);
      window.clearInterval(t);
      offLeave();
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [running, tick, persist, cameBack]);

  // leaving the puzzle (another tab, the back button): it's kept, paused
  const leave = useCallback(() => {
    tick();
    const g = gameRef.current;
    if (!g) return;
    const next = g.data.finished ? g : { ...g, paused: true };
    gameRef.current = next;
    persist(next);
  }, [persist, tick]);
  useEffect(() => leave, [leave]);

  // ---------------------------------------------------------------- moves
  const commit = useCallback(
    (move: PlayGame) => {
      const prev = gameRef.current;
      const store = getSaveStore();
      const solving = !!move.data.finished && !!prev && !prev.data.finished && store.getStatus().canSave;
      // the time settles once, at the solve: the clock's last tick plus the moments since (A16)
      const now = Date.now();
      const since = solving && lastTick.current ? Math.max(0, now - lastTick.current) : 0;
      if (solving) lastTick.current = now;
      // the best before this solve stays with the puzzle, so its Solved card can say what it beat (P3)
      const next = solving
        ? {
            ...move,
            elapsed: move.elapsed + since,
            data: { ...move.data, was: store.get().stats.best[move.L] ?? null },
          }
        : move;
      if (solving) solvingMotion(next.placed);
      setGame(next);
      persist(next);
      if (solving) {
        const secs = wholeSecs(next.elapsed / 1000),
          helped = next.data.hints.length > 0;
        store.update(
          atLevel(next)
            ? recordSolve(next.L, secs, helped)
            : next.extra === undefined
              ? recordSkillSolve
              : recordExtraSolve,
        );
        store.update(keepOwnSolve(solveOf(next.given, next)));
        store.update(markPractice('play'));
        store.update(tipSeen);
        const was = next.data.was;
        feedback(atLevel(next) && !helped && (was === null || was === undefined || secs < was) ? 'best' : 'solved', {
          n: next.data.b[next.placed],
        });
      }
    },
    [persist, setGame],
  );
  const showMistakes = settings.showMistakes;
  // the ladder for a number that went in: right (green), a finished row, column or box (its numbers jump), wrong (flipped,
  // a shake, and with a coach the clash). With Show mistakes off nothing says right or wrong: the number just goes in,
  // and only a row, column or box holding 1 to 9 once each (which shows anyway) jumps
  const afterEntry = useCallback(
    (next: PlayGame, typed: boolean) => {
      if (next.placed < 0) return;
      const i = next.placed,
        d = next.data.b[i] ?? 0,
        wrong = showMistakes && d !== next.solution[i],
        units = wrong || !d ? [] : doneUnits(next.data.b, i, showMistakes ? next.solution : undefined);
      const right = showMistakes && !wrong && d > 0;
      flashId.current++;
      setFlash({
        cell: i,
        kind: wrong ? 'wrong' : right ? 'right' : 'pop',
        id: flashId.current,
        sweep: units.flatMap((u) => u.cells),
      });
      if (wrong) setMistake(flashId.current);
      // a right number stands on its own: your square lets go of it, unless you're typing
      if (right && !typed && !next.data.finished) setGame({ ...next, selected: -1 });
      // one call per tap (a solve has its own, in commit)
      if (!next.data.finished)
        feedback(wrong ? 'wrong' : units.length ? 'unit' : right ? 'right' : 'place', {
          n: d,
          row: numbersOf(next.data.b, units),
        });
      // heard too (audit D1); with Show mistakes off, only that it went in
      const line = wrong
        ? (whyWrong(next, i, showMistakes)?.words ?? fullWords(next, showMistakes))
        : [finishes(units.map((u) => u.name)), fullWords(next, showMistakes)].filter(Boolean).join(' ');
      announce(
        wrong
          ? placedLine(d, `${line ? line + ' ' : ''}Mistakes: ${String(next.data.mistakes)}.`)
          : [placedLine(d, null) + (line ? '.' : ''), line].join(' ').trim(),
      );
    },
    [setGame, showMistakes],
  );

  const select = useCallback(
    (i: number) => {
      const g = gameRef.current;
      if (!g || g.data.finished || g.paused) return;
      setGame({ ...g, selected: i });
      feedback('tap');
      setWhy('');
      setNudge('');
      setLast(null);
      setFlash(null);
      // with a coach, a wrong number says again what it clashes with
      const clash = whyWrong(g, i, showMistakes);
      if (clash) announce(clash.words);
    },
    [setGame, showMistakes],
  );
  const enter = useCallback(
    (n: number, { held = false, typed = false } = {}) => {
      const g = gameRef.current;
      // a square of the board has its own keys: they wait for the answer to "Check your numbers?" too
      if (!g || !canSaveRef.current || g.paused || g.data.finished || g.ask) return;
      const p = prefsRef.current;
      setWhy('');
      setNudge('');
      setLast(null);
      if (n && g.selected < 0) {
        setNudge(PICK_FIRST);
        announce(PICK_FIRST);
        return;
      }
      if (n && g.given[g.selected]) {
        // the puzzle's own number stays: it shakes its head
        flashId.current++;
        setFlash({ cell: g.selected, kind: 'wrong', id: flashId.current });
        return;
      }
      let src = g;
      if (held) src = p.marks ? { ...g, markMode: g.markMode ? null : g.lastMark } : { ...g, noteMode: !g.noteMode };
      let next = playEnter(src, n, p, Date.now(), !showMistakesRef.current);
      if (held) next = { ...next, noteMode: g.noteMode, markMode: g.markMode };
      if (next.toast) {
        // auto-notes refusing an erase: nothing changed, a short line says why
        setNudge(next.toast);
        announce(next.toast);
        setGame(next);
        return;
      }
      commit(next);
      afterEntry(next, typed);
    },
    [afterEntry, commit, setGame],
  );
  const hint = useCallback(() => {
    const g = gameRef.current;
    if (!g || !canSaveRef.current) return;
    // Show mistakes off: the coach asks before it checks your numbers, the same for right and wrong ones (A4)
    const hinted = playHint(g, prefsRef.current, Date.now(), !showMistakesRef.current);
    if (hinted === g) return;
    const helped = countWarning(hinted);
    // your square steps aside while the hint shows where to look; then the square it's about is picked, so its number
    // can go straight in. A wrong number is picked too, so the ones it clashes with can show it
    const bad = helped.marks.bad;
    const next = bad?.length
      ? { ...helped, selected: bad.includes(helped.selected) ? helped.selected : (bad[0] ?? -1) }
      : helped.hint && helped.shown
        ? { ...helped, selected: helped.hint === 3 && helped.shown.put ? helped.shown.put[0] : -1 }
        : helped;
    setWhy('');
    setNudge('');
    setLast(null);
    if (bad?.length) setMistake(++flashId.current);
    commit(next);
    if (next.message) announce(next.message);
    // Do it: the coach's number lands like your own right one. (placed still names your last number on the other
    // rungs, so it's the board that says whether this one put a number in)
    if (next.placed >= 0 && next.data.b[next.placed] !== g.data.b[next.placed]) {
      const units = doneUnits(next.data.b, next.placed, next.solution);
      flashId.current++;
      setFlash({ cell: next.placed, kind: 'right', id: flashId.current, sweep: units.flatMap((u) => u.cells) });
      if (!next.data.finished)
        feedback(units.length ? 'unit' : 'right', { n: next.data.b[next.placed], row: numbersOf(next.data.b, units) });
    } else setFlash(null);
  }, [commit]);
  const bringCoach = useCallback(() => {
    const g = gameRef.current;
    if (!g || !canSaveRef.current || g.paused || g.data.finished || g.mode === 'coach') return;
    const next: PlayGame = { ...g, mode: 'coach' };
    setLast(null);
    setNudge('');
    // the key turning into Hint says it all, but a new name on the button in focus isn't always read out
    announce('Hint');
    setGame(next);
    persist(next);
    feedback('place');
  }, [persist, setGame]);
  // No to "Check your numbers?": the line goes quiet, nothing is checked
  const noCheck = useCallback(() => {
    const g = gameRef.current;
    if (!g) return;
    const next = playNoCheck(g);
    if (next === g) return;
    setGame(next);
  }, [setGame]);
  const explain = useCallback(() => {
    const g = gameRef.current;
    if (!g) return;
    const text = playWhy(g, prefsRef.current)?.text ?? 'Select a number you placed to see the logic behind it.';
    setWhy(text);
    announce(text);
  }, []);
  const setNoteMode = useCallback(
    (mode: NoteModeChoice) => {
      const g = gameRef.current;
      if (!g || g.paused || g.data.finished) return;
      const next: PlayGame =
        mode === 'corner' || mode === 'center'
          ? { ...g, markMode: mode, lastMark: mode }
          : { ...g, noteMode: mode === 'notes', markMode: null };
      setGame(next);
      persist(next);
    },
    [persist, setGame],
  );
  const history = useCallback(
    (d: 'undo' | 'redo') => {
      const g = gameRef.current;
      if (!g || !canSaveRef.current) return;
      const next = playHistory(g, d);
      if (next === g) return;
      setWhy('');
      setNudge('');
      setLast(null);
      setFlash(null);
      setGame(next);
      persist(next);
    },
    [persist, setGame],
  );
  const setPaused = useCallback(
    (paused: boolean) => {
      if (paused) tick();
      const g = gameRef.current;
      if (!g || g.data.finished || g.paused === paused) return;
      const next = { ...g, paused };
      // a resumed board shows its numbers, not the last one's feedback again
      setFlash(null);
      setGame(next);
      cameBack(next);
      persist(next);
    },
    [persist, setGame, cameBack, tick],
  );
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  const startFresh = useCallback((recipe: Recipe | Promise<Recipe>) => {
    if (!getSaveStore().getStatus().canSave) return;
    intentRef.current = 'resume';
    // the old puzzle stops here: its clock can't save it back after the recipe drops it
    gameRef.current = null;
    setGameState(null);
    setWhy('');
    setNudge('');
    setLast(null);
    setFlash(null);
    setPhase('loading');
    if (typeof recipe === 'function') {
      getSaveStore().update(recipe);
      return;
    }
    recipe.then(
      (r) => {
        if (mounted.current) getSaveStore().update(r);
      },
      () => {
        if (mounted.current) setPhase('failed');
      },
    );
  }, []);

  return {
    clock,
    game: at ? game : null,
    retry: () => {
      setPhase('loading');
      setAttempt((n) => n + 1);
    },
    phase: at ? phase : 'none',
    prefs,
    canAct: canSave && !!game && !game.paused && !game.data.finished,
    flash,
    last,
    nudge,
    mistake,
    why,
    select,
    digit: (n, typed = false) => {
      enter(n, { typed });
    },
    hold: (n) => {
      enter(n, { held: true });
      getSaveStore().update(tipSeen);
    },
    erase: () => {
      enter(0);
    },
    hint,
    bringCoach,
    noCheck,
    explain,
    setNoteMode,
    undo: () => {
      history('undo');
    },
    redo: () => {
      history('redo');
    },
    pause: () => {
      setPaused(true);
    },
    resume: () => {
      setPaused(false);
    },
    leave,
    startFresh,
    quit: (change) => {
      const g = gameRef.current,
        store = getSaveStore(),
        before = store.get();
      // before the page goes: leaving it would save the game again
      gameRef.current = null;
      if (store.update(change) && store.get() !== before) return true;
      gameRef.current = g;
      return false;
    },
  };
}
