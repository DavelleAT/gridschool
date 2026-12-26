// A puzzle: the board from edge to edge, one line of words under it, and the number pad. The top bar has the way out, the
// mistakes once there are any, the clock and Pause. With a coach the lightbulb is the hint, and its key names the next
// step (Hint, Where?, Show me, Do it); what a hint says goes on the line, what it means on the board (hintView.ts). On
// your own that key is Coach, which brings one in.
import { useCallback, useEffect, useEffectEvent, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { DownloadError } from '../states/DownloadError';
import { Waiting } from '../states/Waiting';
import { announce } from '../../ui/announce';
import { PLAY_HINTS, playHintCount, type PlayGame as Game } from '../../engine';
import {
  RESTORE_MESSAGES,
  getSaveStore,
  readExtra,
  useSave,
  useSaveStatus,
  useSettings,
  type Recipe,
} from '../../save';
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
import { usePuzzleKeys } from '../../ui/board/usePuzzleKeys';
import { StageTop } from '../../ui/ScreenHeader';
import { useWakeLock } from '../../ui/useWakeLock';
import { Stage, StageMeter } from '../../ui/stage/Stage';
import { StageSide } from '../../ui/stage/StageSide';
import { DareEnd } from '../dare/DareEnd';
import { isReplay, rivalOf, timeOf, timeWords } from '../dare/dareModel';
import { useShapesTip } from '../shapesTip';
import {
  canErase,
  clock,
  clockWords,
  fullWords,
  levelName,
  maskLists,
  shownNotes,
  startNewPuzzle,
  toolMode,
  whyWrong,
  wrongSquares,
} from './model';
import { hintView } from './hintView';
import { doneOpenIntent, peekOpenIntent } from './intent';
import { PlayPaused } from './PlayPaused';
import { PlaySolved } from './PlaySolved';
import { usePlayGame, type PlayApi, type Which } from './usePlayGame';
import type { LevelIndex } from './model';
import { extraTitle } from './extraPuzzle';
import { placeIn, placeInText } from './openPuzzle';
import { newSkillPuzzle, skillPuzzleName } from './skillPuzzle';
import { useNewPuzzle } from './useNewPuzzle';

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

/** "Hard puzzle", "X-Wing puzzle" for a skill's own, or "Puzzle of the day". */
const nameOfPuzzle = (g: Game): string => {
  const extra = g.extra === undefined ? null : readExtra(getSaveStore().get(), g.extra);
  if (extra) return extraTitle(extra);
  return g.skill === undefined ? `${levelName(g.L)} puzzle` : skillPuzzleName(g.skill);
};

/** The line under the board, about the square or the hint you're on. */
const wordsOf = (g: Game, { why, nudge }: PlayApi, showMistakes: boolean) =>
  why || nudge || g.message || whyWrong(g, g.selected, showMistakes)?.words || '';
/** "Why is this number here?", for a number you placed, not one the coach put in: you've just read why. With Show
 *  mistakes off, offering it only under right numbers would give the answer away (Codex C2). */
const canAskWhy = (g: Game, showMistakes: boolean) =>
  g.mode === 'coach' &&
  showMistakes &&
  g.selected >= 0 &&
  !!g.data.b[g.selected] &&
  !g.given[g.selected] &&
  !g.data.reasons[g.selected]?.told;

/** The square you picked, on the board as it was then: a number put in since makes it another one. */
const pickOf = (b: readonly number[], i: number) => `${b.join('')}:${String(i)}`;

/** One that came from a friend ends with both times, or with yours to send back. Your own, and the day's, end as any does. */
function ExtraSolved({ game }: { game: Game }) {
  const { startNew, asking } = useNewPuzzle();
  const dare = useSave((s) => {
    if (rivalOf(s, game)) return true;
    return !s.app.welcomed || (readExtra(s, game.extra ?? '')?.kind === 'sent' && !isReplay(s, game));
  });
  const End = dare ? DareEnd : PlaySolved;
  return (
    <>
      <End game={game} onNew={startNew} />
      {asking}
    </>
  );
}

export function PlayGame({ which = 'level' }: { which?: Which }) {
  const intent = useOpenIntent();
  const [settings] = useSettings();
  const status = useSaveStatus();
  const api = usePlayGame(intent, which);
  const [read, setRead] = useState('');
  const [picked, setPicked] = useState('');
  const { game: g, prefs } = api;
  useWakeLock(api.canAct);
  // the first mistake shown mentions the color-blind shapes, once (E7): a wrong number as it goes in, or, with Show
  // mistakes off, the ones "Yes, check" found (Codex R7b #5). Nothing is shown before that Yes, so nothing is said
  const about = g ? wordsOf(g, api, settings.showMistakes) : '';
  // a full board with a wrong number says so, until you pick one of your right ones: then it's Why, as on any board
  const full = g ? fullWords(g, settings.showMistakes) : '';
  const whyAvailable =
    !!g && !about && canAskWhy(g, settings.showMistakes) && (!full || picked === pickOf(g.data.b, g.selected));
  const said = about || (whyAvailable ? '' : full);
  // the tip waits until you've left the wrong number, so it never talks over "is not right"
  const onWrong = !!g && wrongSquares(g, settings.showMistakes).has(g.selected);
  const tip = useShapesTip(!!g && !g.paused && !g.data.finished && !said && !whyAvailable && !onWrong);
  const mention = useEffectEvent(tip.mention);
  useEffect(() => {
    if (api.mistake) mention();
  }, [api.mistake]);

  // a puzzle that isn't there (none open at this difficulty or for a skill, or one that has ended): back to setup
  const welcomed = useSave((s) => s.app.welcomed);
  // someone new, here by a friend's link: Welcome comes first, with this puzzle on it
  const away = welcomed || typeof which === 'string' ? 'play' : 'welcome';
  useEffect(() => {
    if (api.phase === 'none') navigate(away);
  }, [api.phase, away]);
  const rival = useSave((s) => (g ? rivalOf(s, g) : undefined));

  const back = useCallback(() => {
    api.leave();
    navigate(away);
  }, [api, away]);

  // once it's gone there's nothing to play here, so the page goes to Play by itself (above)
  const quit = (change: Recipe) => {
    const name = g ? placeInText(getSaveStore().get(), placeIn(g)) : '';
    if (api.quit(change)) announce(`Quit ${name}.`, { carry: true });
  };

  const startNew = () => {
    if (!g) return;
    // a coach brought in was for that puzzle only: the next one is as Play is set
    const mode = g.mode === 'coach' ? getSaveStore().get().play.mode : g.mode;
    api.startFresh(
      g.skill === undefined
        ? startNewPuzzle(g.L as LevelIndex, mode)
        : newSkillPuzzle(getSaveStore().get(), g.skill, mode),
    );
    // heard, not shown: a toast here covered the board's top rows (Codex C5)
    announce(`New ${nameOfPuzzle(g)}.`);
  };

  // keys on a laptop: N notes (C and N with corner and center notes), H the next hint, S Show me, Space pause. Paused:
  // Escape or Space resumes. While "Check your numbers?" is open only its two buttons answer it
  const stopped = !g || g.paused || !!g.data.finished;
  usePuzzleKeys({
    off: stopped || !!g.ask,
    digit: (d) => {
      api.digit(d, true);
    },
    erase: api.erase,
    undo: api.undo,
    redo: api.redo,
    more: (k, onControl) => {
      if (!g || g.data.finished) return null;
      if (g.paused) return k === 'Escape' || (k === ' ' && !onControl) ? api.resume : null;
      if (g.ask) return null;
      if (k === ' ') return onControl ? null : api.pause;
      if (g.mode === 'coach' && (k === 'h' || (k === 's' && PLAY_HINTS[g.hint] === 'Show me'))) return api.hint;
      if (prefs.marks && (k === 'c' || k === 'n')) {
        const m = k === 'c' ? 'corner' : 'center';
        return () => {
          api.setNoteMode(g.markMode === m ? 'off' : m);
        };
      }
      return k === 'n'
        ? () => {
            api.setNoteMode(g.noteMode ? 'off' : 'notes');
          }
        : null;
    },
  });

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

  if (api.phase === 'failed') return <DownloadError what="your puzzle" retry={api.retry} leave />;
  if (!g) return <PlayLoading />;

  const { b, finished } = g.data;
  if (finished) return g.extra === undefined ? <PlaySolved game={g} onNew={startNew} /> : <ExtraSolved game={g} />;
  if (paused) return <PlayPaused game={g} onLeave={back} onResume={api.resume} onQuit={quit} />;

  const coached = g.mode === 'coach';
  const wrong = wrongSquares(g, settings.showMistakes);
  const sel = g.selected;
  const hint = hintView(g);
  // a wrong number you're on, with a coach: the ones it clashes with look at it, and the line says so
  const clash = whyWrong(g, sel, settings.showMistakes);
  const mode = toolMode(g, prefs);
  const canAct = api.canAct;
  const hintsUsed = playHintCount(g);
  // Show mistakes off: "Check your numbers?" with Yes and Not now (A4)
  const checking = g.ask === 'check';
  const rung = PLAY_HINTS[g.hint] ?? 'Hint';
  const elsewhere = status.writer === 'elsewhere';
  const words = elsewhere ? RESTORE_MESSAGES.otherTab : said || tip.line;
  const doHint = { label: rung, onClick: api.hint };

  return (
    <Stage className={rival ? 'dare-play' : ''}>
      <h1 id="screen-title" className="sr-only" tabIndex={-1}>
        {nameOfPuzzle(g)}
        {rival ? (
          <>
            . Beat {rival.name ? `${rival.name}’s ` : ''}
            {timeWords(rival.secs)}
          </>
        ) : null}
      </h1>
      <StageTop
        leading={
          <IconButton label="Leave puzzle" onClick={back}>
            <IconClose />
          </IconButton>
        }
      >
        {rival ? (
          <span className="dare-beat" aria-hidden="true">
            Beat <b>{timeOf(rival.secs)}</b>
          </span>
        ) : null}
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
          setPicked(pickOf(b, i));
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
        last={api.last}
      />
      <StageSide
        words={words}
        read={read}
        onRead={setRead}
        link={whyAvailable && !elsewhere ? { label: 'Why is this number here?', onClick: api.explain } : null}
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
              : { coach: api.bringCoach }),
          })}
        >
          <NumberPad
            mode={mode}
            finished={finishedNumbers(b, wrong)}
            dimFinished={!!settings.dimFinished}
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
      <Waiting>Getting your puzzle…</Waiting>
    </Stage>
  );
}
