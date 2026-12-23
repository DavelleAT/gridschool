// A puzzle (D-screens playfull, paused, Solved): the board is the hero and Play stays quiet while you play. The
// header has back, the level, the clock with the mistakes under it, New (always behind a dialog) and pause.
// With a coach, the coach card sits above the tools and its button names the next rung of the ladder (Hint,
// Where?, Show me, Do it). Tools: Undo, Redo, Notes (or Corner and Center), Auto, Hint; Erase is on the keys.
// Laptops: the board on the left, the coach, tools and keys beside it. Phones held sideways: the same, sized to
// the window's height.
import { useCallback, useEffect, useEffectEvent, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { DownloadError } from '../states/DownloadError';
import { announce } from '../../ui/announce';
import { PLAY_HINTS, playHintCount, units } from '../../engine';
import { useSaveStatus, useSettings } from '../../save';
import { navigate } from '../../shell/router';
import { requestTitleFocus, takeTitleFocus } from '../../shell/focus';
import { Button } from '../../ui/Button';
import { Dialog } from '../../ui/Dialog';
import { IconButton } from '../../ui/IconButton';
import {
  IconBack,
  IconCenter,
  IconCorner,
  IconHint,
  IconNotes,
  IconPause,
  IconRedo,
  IconNewPuzzle,
  IconUndo,
} from '../../ui/icons';
import { Board } from '../../ui/board/Board';
import { remainingCounts } from '../../ui/board/boardLogic';
import { NumberPad } from '../../ui/board/NumberPad';
import { ToolRow, type ToolItem } from '../../ui/board/Tools';
import { LivePip } from '../../ui/pip/LivePip';
import { Pip } from '../../ui/pip/Pip';
import { Roll } from '../../ui/Roll';
import { useShapesTip } from '../shapesTip';
import { useToast } from '../../ui/useToast';
import {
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
import { unionOutline } from '../learn/viewProps';
import { doneOpenIntent, peekOpenIntent } from './intent';
import { PlayOtherTab } from './OtherTab';
import { PlayPaused } from './PlayPaused';
import { PlaySolved, PlaySolvedLine } from './PlaySolved';
import { noteLine, usePlayGame } from './usePlayGame';
import { usePadHold } from '../../ui/board/usePadHold';
import type { LevelIndex } from './model';
import type { PlayGame as Game } from '../../engine';

const COACH_IDLE = 'Stuck? I can point you to the next step.';

function useOpenIntent() {
  const [first] = useState(peekOpenIntent);
  useEffect(doneOpenIntent, []);
  return first;
}

function PlayTimer({ source }: { source: ReturnType<typeof usePlayGame>['clock'] }) {
  const elapsed = useSyncExternalStore(source.subscribe, source.read);
  return (
    <span className="play-timer" role="timer" aria-label={'Time ' + clockWords(elapsed)}>
      <Roll text={clock(elapsed)} />
    </span>
  );
}
export function PlayGame() {
  const intent = useOpenIntent();
  const toast = useToast();
  const [settings] = useSettings();
  const status = useSaveStatus();
  const [confirm, setConfirm] = useState(false);
  const [resultsHidden, setResultsHidden] = useState(false);
  const api = usePlayGame(intent, confirm, toast);
  const { game: g, prefs } = api;
  // the first mistake shown mentions the color-blind shapes, once (E7): a wrong number as it goes in, or, with Show
  // mistakes off, the ones "Yes, check" turned red (Codex R7b #5). Nothing is shown before that Yes, so nothing is said
  const mistake = api.note?.kind === 'wrong' ? api.note : null;
  const checked = !!g?.marks.bad?.length && !g.data.finished;
  const shapesTip = useEffectEvent(useShapesTip());
  useEffect(() => {
    if (mistake || checked) shapesTip();
  }, [mistake, checked]);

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
    // heard, not shown: a toast here covered the board's top rows (Codex C5)
    announce(`New ${levelName(g.L)} puzzle. Good luck!`);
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
  const givens = useMemo(() => g?.given.map(Boolean) ?? [], [g?.given]);
  const data = g?.data;
  const marks = useMemo(
    () => (prefs.marks && data ? { corner: maskLists(data.corner), center: maskLists(data.center) } : {}),
    [prefs.marks, data],
  );

  if (api.phase === 'failed') return <DownloadError what="your puzzle" retry={api.retry} />;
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
  // Undo, Redo, Notes (or Corner and Center). Hint is the coach's button alone and Auto-notes lives in Settings (D10)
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
    tools.push({
      id: 'notes',
      label: 'Notes',
      icon: <IconNotes />,
      onClick: () => {
        toggle('notes');
      },
      pressed: notesOn,
      tag: notesOn ? 'On' : 'Off',
      disabled: !canAct,
    });
  }
  const hintsUsed = playHintCount(g);
  // Show mistakes off: "Check your numbers?" with Yes on the coach's button and Not now under the line (A4)
  const asking = g.ask === 'check';
  const rung = asking ? 'Yes, check' : (PLAY_HINTS[g.hint] ?? 'Hint');
  const counts = remainingCounts(g.data.b, wrong);
  const sameDigit = noteDigit(g);
  const why = api.why;
  const said = api.note ? noteLine(api.note) : '';
  const message = why || said || g.message;
  // pointing on every hint step, at what it marks; else watching the selected square
  const pose = why || g.hint >= 1 ? 'pointing' : 'idle';
  const marked = !why && g.hint >= 2;
  const watch = (
    <LivePip
      pose={pose}
      size={coached ? 52 : 44}
      target={
        pose === 'pointing' && marked ? '.play-board .board-cell:is(.m-answer, .m-key, .m-area)' : '.play-board .is-sel'
      }
      cue={`${String(g.selected)}:${String(g.hint)}`}
    />
  );
  // With Show mistakes off, offering "Why" only under right numbers would give the answer away (Codex C2)
  const whyAvailable =
    coached &&
    settings.showMistakes &&
    !why &&
    !g.message &&
    g.selected >= 0 &&
    !!g.data.b[g.selected] &&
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
          {/* the clock and the mistakes stack on the right (the Alive direction, screen change 1) */}
          <span className="play-clock">
            {settings.showTimer ? <PlayTimer source={api.clock} /> : null}
            {settings.showMistakes ? (
              <span className="play-mistakes">
                {String(g.data.mistakes)} {g.data.mistakes === 1 ? 'mistake' : 'mistakes'}
              </span>
            ) : null}
          </span>
          {/* where the head breaks onto two lines when it's narrow (B9) */}
          <span className="play-head-break" aria-hidden="true" />
          {finished ? null : (
            <IconButton label="New puzzle" onClick={askNew} className="play-new-btn" disabled={!status.canSave}>
              <IconNewPuzzle />
            </IconButton>
          )}
          {finished ? null : (
            <IconButton label="Pause" onClick={api.pause} className="play-pause-btn">
              <IconPause />
            </IconButton>
          )}
        </header>
        <PlayOtherTab />
        <Board
          className="play-board"
          values={g.data.b}
          given={givens}
          notes={maskLists(notes)}
          {...marks}
          wrong={wrong}
          marks={coachMarks(g)}
          overlay={<LookOutline game={g} />}
          selected={finished || g.selected < 0 ? null : g.selected}
          onSelect={api.select}
          onDigit={api.digit}
          onErase={api.erase}
          highlightPeers={settings.highlightPeers && !quiet}
          highlightSame={settings.highlightMatching && !quiet && (!!g.data.b[g.selected] || sameDigit > 0)}
          shapes={settings.colorBlindShapes}
          flash={api.flash}
          clash={api.clash}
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
                {watch}
                <div className="play-coach-text">
                  <p className={'play-coach-line' + (message ? '' : ' is-idle')}>{message || COACH_IDLE}</p>
                  {asking ? (
                    <button type="button" className="play-coach-why" onClick={api.noCheck}>
                      Not now
                    </button>
                  ) : null}
                  {whyAvailable ? (
                    <button type="button" className="play-coach-why" onClick={api.explain}>
                      Why is this number here?
                    </button>
                  ) : null}
                </div>
                <Button
                  size="sm"
                  variant="white"
                  block={false}
                  className="play-hint-btn"
                  onClick={api.hint}
                  haptic
                  disabled={!api.canAct}
                  aria-keyshortcuts={g.hint === 2 ? 'S H' : 'H'}
                  {...(hintsUsed && !asking
                    ? {
                        'aria-label': `${rung}, ${String(hintsUsed)} ${hintsUsed === 1 ? 'hint' : 'hints'} used`,
                      }
                    : {})}
                >
                  {asking ? null : <IconHint />}
                  {rung}
                </Button>
              </section>
            ) : (
              // on your own: Pip and one quiet line under the board (empty until there's something to say)
              <div className="play-buddy">
                {watch}
                <p className="play-buddy-line">{said}</p>
              </div>
            )}
            <ToolRow className="play-tools" items={tools} />
            {/* a read-only tab: the keys are off until "Use this tab" */}
            <fieldset className="play-pad" disabled={!status.canSave} {...pad}>
              <NumberPad
                className="play-keys"
                onDigit={api.digit}
                onErase={api.erase}
                counts={counts}
                showCounts={settings.numbersLeft && !notesOn}
                notesMode={notesOn}
                eraseDisabled={!api.canAct || !canErase(g, prefs)}
              />
            </fieldset>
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
        { label: 'Yes, new puzzle', destructive: true, onClick: onNew },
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

/**
 * Where the coach says to look (Where? and Show me), outlined in blue so it stands apart from the box lines (C7):
 * violet belongs to lessons (the Alive direction, section 13). The first hint only lights the area.
 */
function LookOutline({ game }: { game: Game }) {
  const area = new Set(game.data.finished ? [] : (game.marks.outline ?? []).flatMap((u) => units[u] ?? []));
  return area.size ? (
    <svg className="board-overlay play-look" viewBox="0 0 9 9" aria-hidden="true">
      <path d={unionOutline(area)} />
    </svg>
  ) : null;
}
