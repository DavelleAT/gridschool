// A puzzle: the board from edge to edge, one line of words under it, and the number pad. The top bar has the way out, the
// mistakes once there are any, the clock and Pause. With a coach the lightbulb is the hint, and its key names the next
// step (Hint, Where?, Show me, Do it); what a hint says goes on the line, what it means on the board (hintView.ts).
import { useCallback, useEffect, useEffectEvent, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { DownloadError } from '../states/DownloadError';
import { announce } from '../../ui/announce';
import { PLAY_HINTS, playHintCount } from '../../engine';
import { RESTORE_MESSAGES, useSaveStatus, useSettings } from '../../save';
import { navigate } from '../../shell/router';
import { requestTitleFocus, takeTitleFocus } from '../../shell/focus';
import { IconButton } from '../../ui/IconButton';
import { IconClose, IconPause } from '../../ui/icons';
import { Board } from '../../ui/board/Board';
import { finishedNumbers } from '../../ui/board/boardLogic';
import { NumberPad } from '../../ui/board/NumberPad';
import { puzzleTools } from '../../ui/board/puzzleTools';
import { PuzzlePad } from '../../ui/board/Tools';
import { usePadHold } from '../../ui/board/usePadHold';
import { StageTop } from '../../ui/ScreenHeader';
import { Stage, StageMeter } from '../../ui/stage/Stage';
import { StageSide } from '../../ui/stage/StageSide';
import { useShapesTip } from '../shapesTip';
import {
  canErase,
  clashAt,
  clock,
  clockWords,
  levelName,
  maskLists,
  shownNotes,
  startNewPuzzle,
  toolMode,
  wrongSquares,
} from './model';
import { hintView } from './hintView';
import { doneOpenIntent, peekOpenIntent } from './intent';
import { PlayPaused } from './PlayPaused';
import { PlaySolved } from './PlaySolved';
import { usePlayGame } from './usePlayGame';
import type { LevelIndex } from './model';

function useOpenIntent() {
  const [first] = useState(peekOpenIntent);
  useEffect(doneOpenIntent, []);
  return first;
}

function PlayTimer({ source }: { source: ReturnType<typeof usePlayGame>['clock'] }) {
  const elapsed = useSyncExternalStore(source.subscribe, source.read);
  return (
    <span className="play-time" role="timer" aria-label={'Time ' + clockWords(elapsed)}>
      {clock(elapsed)}
    </span>
  );
}
export function PlayGame() {
  const intent = useOpenIntent();
  const [settings] = useSettings();
  const status = useSaveStatus();
  const api = usePlayGame(intent);
  const [read, setRead] = useState('');
  const { game: g, prefs } = api;
  // the first mistake shown mentions the color-blind shapes, once (E7): a wrong number as it goes in, or, with Show
  // mistakes off, the ones "Yes, check" found (Codex R7b #5). Nothing is shown before that Yes, so nothing is said
  const shapesTip = useEffectEvent(useShapesTip(!!g?.data.finished));
  useEffect(() => {
    if (api.mistake) shapesTip();
  }, [api.mistake]);

  // a puzzle that isn't there (none open at this difficulty): back to setup
  useEffect(() => {
    if (api.phase === 'none') navigate('play');
  }, [api.phase]);

  const back = useCallback(() => {
    api.leave();
    navigate('play');
  }, [api]);

  const startNew = () => {
    if (!g) return;
    api.startFresh(startNewPuzzle(g.L as LevelIndex, g.mode));
    // heard, not shown: a toast here covered the board's top rows (Codex C5)
    announce(`New ${levelName(g.L)} puzzle.`);
  };

  // keys on a laptop (the live app's table): digits, Backspace/Delete, N notes (C/N marks), H the next hint,
  // S Show me, Space pause, Ctrl/Cmd+Z undo, Shift+Ctrl/Cmd+Z or Ctrl+Y redo. Paused: Escape or Space resumes.
  const keys = useRef<(e: KeyboardEvent) => void>(() => undefined);
  const onKey = (e: KeyboardEvent) => {
    if (!g || e.defaultPrevented) return;
    const t = e.target as HTMLElement | null;
    if (t?.closest('input, textarea, select, [role="dialog"]')) return;
    const onControl = !!t?.closest('button:not(.board-cell), a, [role="radio"], [role="switch"]');
    const k = e.key;
    // a held key acts once (B15: holding H ran Hint, Where?, Show me and Do it in one press); Undo and Redo repeat
    // A held Enter or Space on a focused button doesn't press it again either (Codex #2: a held Enter on Hint went on to
    // "Yes, check", then played a move)
    if (e.repeat && !((e.ctrlKey || e.metaKey) && /^[zy]$/i.test(k))) {
      if (k === ' ' || k === 'Enter') e.preventDefault();
      return;
    }
    if (g.paused && !g.data.finished) {
      if (k === 'Escape' || (k === ' ' && !onControl)) {
        e.preventDefault();
        api.resume();
      }
      return;
    }
    if (g.data.finished) return;
    if ((e.ctrlKey || e.metaKey) && !e.altKey) {
      if (/^z$/i.test(k)) {
        e.preventDefault();
        if (e.shiftKey) api.redo();
        else api.undo();
      } else if (/^y$/i.test(k) && e.ctrlKey && !e.metaKey) {
        e.preventDefault();
        api.redo();
      }
      return;
    }
    if (e.altKey) return;
    if (/^[1-9]$/.test(k)) {
      e.preventDefault();
      api.digit(Number(k), true);
    } else if (k === 'Backspace' || k === 'Delete') {
      e.preventDefault();
      api.erase();
    } else if (k === ' ' && !onControl) {
      e.preventDefault();
      api.pause();
    } else if (/^[hs]$/i.test(k) && g.mode === 'coach') {
      if (k.toLowerCase() === 'h' || PLAY_HINTS[g.hint] === 'Show me') {
        e.preventDefault();
        api.hint();
      }
    } else if (prefs.marks && /^[cn]$/i.test(k)) {
      const m = k.toLowerCase() === 'c' ? 'corner' : 'center';
      api.setNoteMode(g.markMode === m ? 'off' : m);
    } else if (!prefs.marks && /^n$/i.test(k)) api.setNoteMode(g.noteMode ? 'off' : 'notes');
  };
  useEffect(() => {
    keys.current = onKey;
  });
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      keys.current(e);
    };
    document.addEventListener('keydown', on);
    return () => {
      document.removeEventListener('keydown', on);
    };
  }, []);

  // focus: the title on arrival; pausing moves to Paused's title, resuming back to Pause
  const wasPaused = useRef<boolean | null>(null);
  const paused = !!g?.paused && !g.data.finished;
  useEffect(() => {
    if (!g) return;
    if (wasPaused.current === null) {
      wasPaused.current = paused;
      takeTitleFocus();
      return;
    }
    if (wasPaused.current === paused) return;
    wasPaused.current = paused;
    if (paused) {
      requestTitleFocus();
    } else document.querySelector<HTMLElement>('.play-pause-btn')?.focus();
  }, [g, paused]);

  const hold = usePadHold(api.hold);
  const givens = useMemo(() => g?.given.map(Boolean) ?? [], [g?.given]);
  const data = g?.data;
  const marks = useMemo(
    () => (prefs.marks && data ? { corner: maskLists(data.corner), center: maskLists(data.center) } : {}),
    [prefs.marks, data],
  );

  if (api.phase === 'failed') return <DownloadError what="your puzzle" retry={api.retry} />;
  if (!g) return <PlayLoading />;

  const { b, finished } = g.data;
  if (finished) return <PlaySolved game={g} onNew={startNew} />;
  if (paused) return <PlayPaused game={g} onLeave={back} onResume={api.resume} onRestart={api.restart} />;

  const coached = g.mode === 'coach';
  const wrong = wrongSquares(g, settings.showMistakes);
  const sel = g.selected;
  const hint = hintView(g);
  // a wrong number you're on: the ones it clashes with look at it, and the line says so
  const clash = wrong.has(sel) ? clashAt(g, sel) : null;
  const mode = toolMode(g, prefs);
  const canAct = api.canAct;
  const hintsUsed = playHintCount(g);
  // Show mistakes off: "Check your numbers?" with Yes and Not now (A4)
  const checking = g.ask === 'check';
  const rung = PLAY_HINTS[g.hint] ?? 'Hint';
  const elsewhere = status.writer === 'elsewhere';
  const words = elsewhere ? RESTORE_MESSAGES.otherTab : api.why || api.nudge || g.message || clash?.words || '';
  // With Show mistakes off, offering "Why" only under right numbers would give the answer away (Codex C2)
  const whyAvailable = coached && settings.showMistakes && !words && sel >= 0 && !!b[sel] && !g.given[sel];
  const doHint = { label: rung, onClick: api.hint };

  return (
    <Stage>
      <h1 id="screen-title" className="sr-only" tabIndex={-1}>
        {levelName(g.L)} puzzle
      </h1>
      <StageTop
        leading={
          <IconButton label="Leave puzzle" onClick={back}>
            <IconClose />
          </IconButton>
        }
      >
        <StageMeter>
          {settings.showMistakes && g.data.mistakes ? (
            <span>
              {g.data.mistakes} {g.data.mistakes === 1 ? 'mistake' : 'mistakes'}
            </span>
          ) : null}
          {settings.showTimer ? <PlayTimer source={api.clock} /> : null}
          <IconButton label="Pause" onClick={api.pause} className="play-pause-btn">
            <IconPause />
          </IconButton>
        </StageMeter>
      </StageTop>
      <Board
        values={b}
        given={givens}
        notes={maskLists(shownNotes(g, prefs))}
        {...marks}
        wrong={wrong}
        clash={clash}
        {...(hint ?? {})}
        selected={sel < 0 ? null : sel}
        onSelect={(i) => {
          // the board is in use again: long words give the pad back
          setRead(words);
          api.select(i);
        }}
        onDigit={(n) => {
          api.digit(n, true);
        }}
        onErase={api.erase}
        slide
        highlightPeers={settings.highlightPeers && !hint}
        highlightSame={settings.highlightMatching && !hint}
        shapes={settings.colorBlindShapes}
        flash={api.flash}
      />
      <StageSide
        words={words}
        read={read}
        onRead={setRead}
        link={whyAvailable ? { label: 'Why is this number here?', onClick: api.explain } : null}
        ask={
          elsewhere
            ? [{ label: 'Use this tab', onClick: status.takeOver }]
            : checking
              ? [
                  { label: 'Not now', onClick: api.noCheck },
                  { label: 'Yes, check', onClick: api.hint },
                ]
              : null
        }
        next={g.hint && !api.why && !api.nudge ? doHint : null}
      >
        <PuzzlePad
          hold={hold}
          tools={puzzleTools({
            undo: api.undo,
            redo: api.redo,
            canUndo: !!g.undo.length,
            canRedo: !!g.redo.length,
            marks: prefs.marks,
            mode,
            setMode: api.setNoteMode,
            off: !canAct,
            ...(coached
              ? {
                  hint: {
                    ...doHint,
                    shortcut: g.hint === 2 ? 'S H' : 'H',
                    ...(hintsUsed
                      ? { say: `${rung}, ${String(hintsUsed)} ${hintsUsed === 1 ? 'hint' : 'hints'} used` }
                      : {}),
                  },
                }
              : {}),
          })}
        >
          <NumberPad
            mode={mode}
            finished={finishedNumbers(b, wrong)}
            onDigit={api.digit}
            onErase={api.erase}
            eraseDisabled={!canAct || !canErase(g, prefs)}
          />
        </PuzzlePad>
      </StageSide>
    </Stage>
  );
}

function PlayLoading() {
  return (
    <Stage>
      <h1 id="screen-title" className="sr-only" tabIndex={-1}>
        Play
      </h1>
      <p className="play-loading" role="status">
        Getting your puzzle…
      </p>
    </Stage>
  );
}
