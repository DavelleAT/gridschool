// A puzzle (D-screens playfull, paused, Solved): the board is the hero and Play stays quiet while you play. The
// header has back, the level, the clock and pause; under it the mistakes count and New (always behind a dialog).
// With a coach, the coach card sits above the tools and its button names the next rung of the ladder (Hint,
// Where?, Show me, Do it). Tools: Undo, Redo, Notes (or Corner and Center), Auto, Hint; Erase is on the keys.
// Laptops: the board on the left, the coach, tools and keys beside it. Phones held sideways: the same, sized to
// the window's height.
import { useCallback, useEffect, useRef, useState } from 'react';
import { PLAY_HINTS, playHintCount } from '../../engine';
import { RESTORE_MESSAGES, useSaveStatus, useSettings } from '../../save';
import { navigate } from '../../shell/router';
import { requestTitleFocus, takeTitleFocus } from '../../shell/focus';
import { Banner } from '../../ui/Card';
import { Button } from '../../ui/Button';
import { Dialog } from '../../ui/Dialog';
import { IconButton } from '../../ui/IconButton';
import {
  IconAuto,
  IconBack,
  IconCenter,
  IconCorner,
  IconHint,
  IconNotes,
  IconPause,
  IconRedo,
  IconRefresh,
  IconUndo,
} from '../../ui/icons';
import { Board } from '../../ui/board/Board';
import { remainingCounts } from '../../ui/board/boardLogic';
import { NumberPad } from '../../ui/board/NumberPad';
import { ToolRow, type ToolItem } from '../../ui/board/Tools';
import { Pip } from '../../ui/pip/Pip';
import { useToast } from '../../ui/useToast';
import {
  autoOn,
  canErase,
  clock,
  clockWords,
  coachMarks,
  coachQuiet,
  doneWords,
  filledOf,
  levelName,
  maskLists,
  noteDigit,
  shownNotes,
  startNewPuzzle,
  toolMode,
  wrongSquares,
} from './model';
import { takeOpenIntent } from './intent';
import { PlayPaused } from './PlayPaused';
import { PlaySolved, PlaySolvedLine } from './PlaySolved';
import { usePlayGame } from './usePlayGame';
import { usePadHold } from './usePadHold';
import type { LevelIndex } from './model';
import type { PlayGame as Game } from '../../engine';

const COACH_IDLE = 'Stuck? I can point you to the next step.';

function useOpenIntent() {
  const [first] = useState(takeOpenIntent);
  return first;
}

export function PlayGame() {
  const { intent, toast: openToast } = useOpenIntent();
  const toast = useToast();
  const [settings, setSettings] = useSettings();
  const status = useSaveStatus();
  const [confirm, setConfirm] = useState(false);
  const [resultsHidden, setResultsHidden] = useState(false);
  const api = usePlayGame(intent, confirm, toast);
  const { game: g, prefs } = api;

  useEffect(() => {
    if (openToast) toast(openToast);
  }, [openToast, toast]);

  // a puzzle that isn't there (none open at this difficulty): back to setup
  useEffect(() => {
    if (api.phase === 'none') navigate('play');
  }, [api.phase]);

  const back = useCallback(() => {
    api.leave();
    navigate('play');
  }, [api]);

  const askNew = () => {
    setConfirm(true);
  };
  const startOver = () => {
    if (!g) return;
    setConfirm(false);
    api.startFresh(startNewPuzzle(g.L as LevelIndex, g.mode));
    setResultsHidden(false);
    toast(`New ${levelName(g.L)} puzzle. Good luck!`);
  };

  const toggleAuto = () => {
    const on = !settings.autoNotes;
    setSettings({ autoNotes: on });
    toast(on ? 'Auto-notes on: every possible digit is penciled in.' : 'Auto-notes off.', <IconAuto />);
  };

  // keys on a laptop (the live app's table): digits, Backspace/Delete, N notes (C/N marks), H the next hint,
  // S Show me, Space pause, Ctrl/Cmd+Z undo, Shift+Ctrl/Cmd+Z or Ctrl+Y redo. Paused: Escape or Space resumes.
  const keys = useRef<(e: KeyboardEvent) => void>(() => undefined);
  const onKey = (e: KeyboardEvent) => {
    if (!g || confirm || e.defaultPrevented) return;
    const t = e.target as HTMLElement | null;
    if (t?.closest('input, textarea, select, [role="dialog"]')) return;
    const onControl = !!t?.closest('button:not(.board-cell), a, [role="radio"], [role="switch"]');
    const k = e.key;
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
      api.digit(Number(k));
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

  // focus: the title on arrival; pausing moves to the paused card's title, resuming back to Pause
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

  const pad = usePadHold(api.hold);

  if (!g) return <PlayLoading />;

  const name = levelName(g.L);
  if (g.data.finished && !resultsHidden)
    return (
      <PlaySolved
        game={g}
        onClose={() => {
          setResultsHidden(true);
        }}
        onNew={startOver}
      />
    );
  if (paused)
    return (
      <>
        <PlayPaused game={g} showTimer={settings.showTimer} onResume={api.resume} onNew={askNew} />
        <NewDialog
          open={confirm}
          game={g}
          onKeep={() => {
            setConfirm(false);
            api.resume();
          }}
          onNew={startOver}
          onClose={() => {
            setConfirm(false);
          }}
        />
      </>
    );

  const finished = !!g.data.finished;
  const coached = g.mode === 'coach' && !finished;
  const wrong = wrongSquares(g, settings.showMistakes);
  const notes = shownNotes(g, prefs);
  const quiet = coachQuiet(g);
  const marksStyle = prefs.marks;
  const mode = toolMode(g, prefs);
  const notesOn = mode !== 'off';
  const canAct = api.canAct;
  const toggle = (m: 'notes' | 'corner' | 'center') => {
    api.setNoteMode(mode === m ? 'off' : m);
  };
  // Undo, Redo, Notes (or Corner and Center), Auto, and with a coach Hint, named for the ladder's next rung
  const tools: ToolItem[] = [
    { id: 'undo', label: 'Undo', icon: <IconUndo />, onClick: api.undo, disabled: !canAct || !g.undo.length },
    { id: 'redo', label: 'Redo', icon: <IconRedo />, onClick: api.redo, disabled: !canAct || !g.redo.length },
  ];
  if (marksStyle)
    tools.push(
      {
        id: 'corner',
        label: 'Corner',
        icon: <IconCorner />,
        onClick: () => {
          toggle('corner');
        },
        pressed: mode === 'corner',
        ariaLabel: 'Corner marks',
        disabled: !canAct,
      },
      {
        id: 'center',
        label: 'Center',
        icon: <IconCenter />,
        onClick: () => {
          toggle('center');
        },
        pressed: mode === 'center',
        ariaLabel: 'Center marks',
        disabled: !canAct,
      },
    );
  else {
    tools.push(
      {
        id: 'notes',
        label: 'Notes',
        icon: <IconNotes />,
        onClick: () => {
          toggle('notes');
        },
        pressed: notesOn,
        tag: notesOn ? 'On' : 'Off',
        disabled: !canAct,
      },
      {
        id: 'auto',
        label: 'Auto',
        icon: <IconAuto />,
        onClick: toggleAuto,
        pressed: autoOn(settings),
        ariaLabel: 'Auto-notes',
        disabled: !canAct,
      },
    );
  }
  // the tag counts the hints used so far (the live app has no limit, so there is no "left")
  const hintsUsed = playHintCount(g);
  if (coached)
    tools.push({
      id: 'hint',
      label: PLAY_HINTS[g.hint] ?? 'Hint',
      icon: <IconHint />,
      onClick: api.hint,
      disabled: !canAct,
      ...(hintsUsed
        ? {
            tag: String(hintsUsed),
            ariaLabel: `${PLAY_HINTS[g.hint] ?? 'Hint'}, ${String(hintsUsed)} ${hintsUsed === 1 ? 'hint' : 'hints'} used`,
          }
        : {}),
    });
  const counts = remainingCounts(g.data.b, wrong);
  const sameDigit = noteDigit(g);
  const why = api.why;
  const message = why || g.message;
  const pose = why ? 'pointing' : g.hint >= 3 ? 'pointing' : g.hint >= 1 ? 'thinking' : 'idle';
  const whyAvailable =
    coached &&
    !why &&
    !g.message &&
    g.selected >= 0 &&
    !!g.data.reasons[g.selected] &&
    g.data.b[g.selected] === g.solution[g.selected] &&
    !g.given[g.selected];

  return (
    <div className={'play-game' + (coached ? ' play-coached' : ' play-solo')}>
      <div className="play-main">
        <header className="play-head">
          <IconButton label="Back to Play" onClick={back}>
            <IconBack />
          </IconButton>
          <span className="play-level-chip">{name}</span>
          <h1 id="screen-title" className="sr-only" tabIndex={-1}>
            {name} puzzle
          </h1>
          {settings.showTimer ? (
            <span
              className="play-timer"
              role="timer"
              aria-label={'Time ' + clockWords(Math.floor(g.elapsed / 60000) * 60000)}
            >
              {clock(g.elapsed)}
            </span>
          ) : (
            <span className="play-timer" />
          )}
          {finished ? null : (
            <IconButton label="Pause" onClick={api.pause} className="play-pause-btn">
              <IconPause />
            </IconButton>
          )}
        </header>
        <div className="play-meta">
          <span className="play-mistakes">
            {settings.showMistakes ? `Mistakes ${String(g.data.mistakes)}` : 'Mistakes hidden'}
          </span>
          {finished ? null : (
            <button type="button" className="play-new-btn" onClick={askNew} disabled={!status.canSave}>
              <IconRefresh />
              New
            </button>
          )}
        </div>
        {status.writer === 'elsewhere' ? (
          <div className="play-other-tab">
            <Banner>{RESTORE_MESSAGES.otherTab}</Banner>
            <Button size="sm" variant="white" block={false} onClick={status.takeOver}>
              Use this tab
            </Button>
          </div>
        ) : null}
        <Board
          className="play-board"
          values={g.data.b}
          given={g.given.map(Boolean)}
          notes={maskLists(notes)}
          {...(marksStyle ? { corner: maskLists(g.data.corner), center: maskLists(g.data.center) } : {})}
          wrong={wrong}
          marks={coachMarks(g)}
          selected={finished || g.selected < 0 ? null : g.selected}
          onSelect={api.select}
          onDigit={api.digit}
          onErase={api.erase}
          highlightPeers={settings.highlightPeers && !quiet}
          highlightSame={settings.highlightMatching && !quiet && (!!g.data.b[g.selected] || sameDigit > 0)}
          shapes={settings.colorBlindShapes}
          flash={api.flash}
          label={finished ? 'Solved board' : 'Sudoku board'}
        />
      </div>
      <div className="play-side">
        {finished ? (
          <PlaySolvedLine
            game={g}
            onShow={() => {
              setResultsHidden(false);
            }}
            onNew={startOver}
          />
        ) : (
          <>
            {coached ? (
              <section className="play-coach" aria-label="Coach">
                <Pip pose={pose} size={52} />
                <div className="play-coach-text">
                  <p className="play-coach-line" role="status">
                    {message || COACH_IDLE}
                  </p>
                  {whyAvailable ? (
                    <button type="button" className="play-coach-why" onClick={api.explain}>
                      Why is this digit here?
                    </button>
                  ) : null}
                </div>
                <Button
                  size="sm"
                  variant="white"
                  block={false}
                  onClick={api.hint}
                  disabled={!api.canAct}
                  aria-keyshortcuts={g.hint === 2 ? 'S H' : 'H'}
                >
                  {PLAY_HINTS[g.hint]}
                </Button>
              </section>
            ) : null}
            <ToolRow className="play-tools" items={tools} />
            <div className="play-pad" {...pad}>
              <NumberPad
                className="play-keys"
                onDigit={api.digit}
                onErase={api.erase}
                counts={counts}
                showCounts={settings.numbersLeft && !notesOn}
                notesMode={notesOn}
                eraseDisabled={!api.canAct || !canErase(g, prefs)}
              />
            </div>
          </>
        )}
      </div>
      <NewDialog
        open={confirm}
        game={g}
        onKeep={() => {
          setConfirm(false);
        }}
        onNew={startOver}
        onClose={() => {
          setConfirm(false);
        }}
      />
    </div>
  );
}

function NewDialog({
  open,
  game,
  onKeep,
  onNew,
  onClose,
}: {
  open: boolean;
  game: Game;
  onKeep: () => void;
  onNew: () => void;
  onClose: () => void;
}) {
  const { filled, total } = filledOf(game.data.b, game.given);
  const done = doneWords(filled, total);
  const name = levelName(game.L);
  return (
    <Dialog
      open={open}
      title="Start a new puzzle?"
      onClose={onClose}
      actions={[
        { label: 'Keep playing', onClick: onKeep },
        { label: 'Yes, start over', onClick: onNew },
      ]}
    >
      {done === 'just started'
        ? `You just started your ${name} puzzle. Starting a new one ends it.`
        : `Your ${name} puzzle is ${done}. Starting a new one ends it.`}
    </Dialog>
  );
}

function PlayLoading() {
  return (
    <div className="play-loading" role="status">
      <h1 id="screen-title" className="sr-only" tabIndex={-1}>
        Play
      </h1>
      <Pip pose="thinking" size={76} />
      <p>Getting your puzzle…</p>
    </div>
  );
}
