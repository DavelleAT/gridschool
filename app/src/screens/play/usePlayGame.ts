// The puzzle in play: loaded from the save, changed through the engine, saved back after every change, with the
// clock. Mirrors the live app's js/play.js (startGame, persistGame, enter, giveHint, the undo/redo actions, the
// press-and-hold, the timer and its saves on hide and leave).
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  playEnter,
  playHint,
  playHistory,
  playWhy,
  savePlay,
  startPlay,
  type PlayGame,
  type PlayPreferences,
} from '../../engine';
import {
  getSaveStore,
  markPractice,
  readPlayGame,
  recordSolve,
  setPlayGame,
  useSave,
  useSaveStatus,
  useSettings,
  type Recipe,
} from '../../save';
import { announce, placedLine } from '../../ui/announce';
import { feedback } from '../../ui/feedback';
import { setHapticsEnabled } from '../../ui/haptics';
import { setSoundEnabled } from '../../ui/sound';
import type { BoardFlash } from '../../ui/board/Board';
import { fromSave, playPrefs, quietMistakeHint, tipSeen, toSave } from './model';

/** How the puzzle opens: resume (Continue, Start: the clock runs) or paused (a reload, as the live app opens it). */
export type OpenIntent = 'resume' | 'paused';

const PERSIST_TICKS = 15;

export type NoteModeChoice = 'off' | 'notes' | 'corner' | 'center';

export interface PlayApi {
  game: PlayGame | null;
  /** loading: the puzzle is on its way; none: no puzzle open at this difficulty */
  phase: 'loading' | 'ready' | 'none';
  prefs: PlayPreferences;
  /** this tab saves and the puzzle is open and running: moves are taken */
  canAct: boolean;
  flash: BoardFlash | null;
  /** the coach's "why" words for a digit you placed (a coached game) */
  why: string;
  select: (i: number) => void;
  digit: (n: number) => void;
  /** press and hold a digit: a note in digits mode, a digit in notes mode (the other kind, without switching) */
  hold: (n: number) => void;
  erase: () => void;
  hint: () => void;
  explain: () => void;
  setNoteMode: (mode: NoteModeChoice) => void;
  undo: () => void;
  redo: () => void;
  pause: () => void;
  resume: () => void;
  /** save now, paused (leaving the puzzle) */
  leave: () => void;
  /** a new puzzle (the open one at that difficulty ends); it opens with the clock running */
  startFresh: (recipe: Recipe) => void;
}

export function usePlayGame(intent: OpenIntent, hold: boolean, notify: (message: string) => void): PlayApi {
  const status = useSaveStatus();
  const [settings] = useSettings();
  const level = useSave((s) => s.play.level);
  const cur = useSave((s) => s.play.cur[s.play.level] ?? -1);
  const prefs = playPrefs(settings);
  const prefsRef = useRef(prefs);
  const notifyRef = useRef(notify);
  const canSave = status.canSave;
  const canSaveRef = useRef(canSave);
  const showMistakesRef = useRef(settings.showMistakes);
  useEffect(() => {
    showMistakesRef.current = settings.showMistakes;
    prefsRef.current = prefs;
    notifyRef.current = notify;
    canSaveRef.current = canSave;
  });

  const [game, setGameState] = useState<PlayGame | null>(null);
  const [phase, setPhase] = useState<PlayApi['phase']>('loading');
  const [flash, setFlash] = useState<BoardFlash | null>(null);
  const [why, setWhy] = useState('');
  const gameRef = useRef<PlayGame | null>(null);
  const intentRef = useRef<OpenIntent>(intent);
  const flashId = useRef(0);

  useEffect(() => {
    setSoundEnabled(settings.sound);
    setHapticsEnabled(settings.haptics);
  }, [settings.sound, settings.haptics]);

  const persist = useCallback((g: PlayGame | null) => {
    if (!g || !getSaveStore().getStatus().canSave) return;
    getSaveStore().update(setPlayGame(g.L, g.s, toSave(savePlay(g))));
  }, []);

  const setGame = useCallback((g: PlayGame | null) => {
    gameRef.current = g;
    setGameState(g);
  }, []);

  // ---------------------------------------------------------------- load (and again when this tab takes over)
  useEffect(() => {
    if (cur < 0) return;
    let live = true;
    const s = getSaveStore().get();
    const saved = readPlayGame(s, level);
    // the same puzzle loading again (this tab lost or took the claim): keep what's on screen, board or Paused
    const shown = gameRef.current;
    const pause = shown && shown.L === level && shown.s === cur ? shown.paused : intentRef.current === 'paused';
    void startPlay(level, cur, saved?.mode ?? s.play.mode, prefsRef.current, saved ? fromSave(saved) : undefined).then(
      (g) => {
        if (!live) return;
        if (!g.data.finished) g.paused = pause;
        // the intent is for this opening only
        if (canSave) intentRef.current = 'paused';
        setGame(g);
        setPhase('ready');
        // a saved game that didn't fit its puzzle starts fresh, and that is saved (the live startGame)
        persist(g);
      },
    );
    return () => {
      live = false;
    };
  }, [level, cur, canSave, persist, setGame]);

  // ---------------------------------------------------------------- the clock
  // It runs while the puzzle is on screen, open, not paused, this tab saves, and no dialog is up.
  const running = !!game && !game.paused && !game.data.finished && canSave && !hold;
  const lastTick = useRef(0);
  const ticks = useRef(0);
  const tick = useCallback(
    (hiding = false) => {
      const now = Date.now();
      const dt = Math.max(0, now - lastTick.current);
      lastTick.current = now;
      const g = gameRef.current;
      if (!g || g.paused || g.data.finished || (document.hidden && !hiding)) return null;
      const next = { ...g, elapsed: g.elapsed + dt };
      setGame(next);
      return next;
    },
    [setGame],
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
      if (!document.hidden) lastTick.current = Date.now();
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
  }, [running, tick, persist]);

  // leaving the puzzle (another tab, the back button): it's kept, paused
  const leave = useCallback(() => {
    const g = gameRef.current;
    if (!g) return;
    const next = g.data.finished ? g : { ...g, paused: true };
    gameRef.current = next;
    persist(next);
  }, [persist]);
  useEffect(() => leave, [leave]);

  // ---------------------------------------------------------------- moves
  const commit = useCallback(
    (move: PlayGame) => {
      const prev = gameRef.current;
      const store = getSaveStore();
      const solving = !!move.data.finished && !!prev && !prev.data.finished && store.getStatus().canSave;
      // the best before this solve stays with the puzzle, so its Solved card can say what it beat (P3)
      const next = solving ? { ...move, data: { ...move.data, was: store.get().stats.best[move.L] ?? null } } : move;
      setGame(next);
      persist(next);
      if (solving) {
        store.update(recordSolve(next.L, next.elapsed / 1000, next.data.hints.length > 0));
        store.update(markPractice('play'));
        store.update(tipSeen);
        feedback('solved');
      }
    },
    [persist, setGame],
  );
  const showMistakes = settings.showMistakes;
  const afterEntry = useCallback(
    (next: PlayGame) => {
      if (next.placed < 0) return;
      const i = next.placed,
        wrong = next.data.b[i] !== next.solution[i] && showMistakes;
      flashId.current++;
      // a wrong digit, with Show mistakes on: red, a little shake, and a buzz
      setFlash({ cell: i, kind: wrong ? 'shake' : 'pop', id: flashId.current });
      if (!next.data.finished) feedback(wrong ? 'wrong' : 'place');
      // heard too (audit D1); with Show mistakes off, only that it went in
      announce(placedLine(next.data.b[i] ?? 0, wrong ? `Mistakes: ${String(next.data.mistakes)}.` : null));
    },
    [showMistakes],
  );

  const select = useCallback(
    (i: number) => {
      const g = gameRef.current;
      if (!g || g.data.finished || g.paused) return;
      setGame({ ...g, selected: i });
      setWhy('');
    },
    [setGame],
  );
  const enter = useCallback(
    (n: number, held = false) => {
      const g = gameRef.current;
      if (!g || !canSaveRef.current || g.paused || g.data.finished) return;
      const p = prefsRef.current;
      let src = g;
      if (held) src = p.marks ? { ...g, markMode: g.markMode ? null : g.lastMark } : { ...g, noteMode: !g.noteMode };
      let next = playEnter(src, n, p, Date.now());
      if (held) next = { ...next, noteMode: g.noteMode, markMode: g.markMode };
      setWhy('');
      if (next.toast) {
        // auto-notes refusing an erase: nothing changed, a short note says why
        notifyRef.current(next.toast);
        setGame(next);
        return;
      }
      commit(next);
      afterEntry(next);
    },
    [afterEntry, commit, setGame],
  );
  const hint = useCallback(() => {
    const g = gameRef.current;
    if (!g || !canSaveRef.current) return;
    const next = quietMistakeHint(playHint(g, prefsRef.current, Date.now()), showMistakesRef.current);
    if (next === g) return;
    setWhy('');
    commit(next);
    if (next.message) announce(next.message);
    if (next.placed >= 0) {
      flashId.current++;
      setFlash({ cell: next.placed, kind: 'pop', id: flashId.current });
      feedback('place');
    }
  }, [commit]);
  const explain = useCallback(() => {
    const g = gameRef.current;
    if (!g) return;
    const text = playWhy(g)?.text ?? 'Select a number you placed to see the logic behind it.';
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
      setGame(next);
      persist(next);
    },
    [persist, setGame, tick],
  );
  const startFresh = useCallback((recipe: Recipe) => {
    if (!getSaveStore().getStatus().canSave) return;
    intentRef.current = 'resume';
    // the old puzzle stops here: its clock can't save it back after the recipe drops it
    gameRef.current = null;
    setGameState(null);
    setWhy('');
    setPhase('loading');
    getSaveStore().update(recipe);
  }, []);

  return {
    game: cur < 0 ? null : game,
    phase: cur < 0 ? 'none' : phase,
    prefs,
    canAct: canSave && !!game && !game.paused && !game.data.finished,
    flash,
    why,
    select,
    digit: (n) => {
      enter(n);
    },
    hold: (n) => {
      enter(n, true);
      getSaveStore().update(tipSeen);
    },
    erase: () => {
      enter(0);
    },
    hint,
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
  };
}
