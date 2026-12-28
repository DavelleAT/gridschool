// Use it: a whole puzzle with this skill in it, on the puzzle screen. The board, one line of words, and the number pad
// with Undo, Redo, Notes (which rubs notes out) and Hint. Three mistakes or fewer, and no Show me, and it counts. Full
// notes has its own: every note in a box, on the question screen. Every word and rule is the engine's; the board is saved
// as the live app saves it (apply:<id>:<board>), and a counted solve is recorded (markApplied, mastery).
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  APPLY_MAX_MISTAKES,
  IDS,
  ORDER,
  PLAY_HINTS,
  S,
  applyIndex,
  applyIsSolved,
  applyMet,
  applySessionKey,
  changedUseIt,
  hasSpot,
  nextApplyIndex,
  nextToMaster,
  pool,
  questionHint,
  revealUseItNotes,
  spotDone,
  startUseIt,
  submitUseItNotes,
  updateUseIt,
  useItCreditText as creditText,
  useItPad as padPress,
  useItSubline as subline,
  values,
  type LessonProgress,
  type Question,
  type Technique,
  type UseItBoard,
  type UseItNotes,
  type UseItSession,
} from '../../engine';
import {
  RESTORE_MESSAGES,
  getSaveStore,
  markPractice,
  useSave,
  useSaveActions,
  useSaveStatus,
  useSettings,
  type Recipe,
  type SaveV1,
} from '../../save';
import { requestTitleFocus, takeTitleFocus } from '../../shell/focus';
import { hrefFor } from '../../shell/router';
import { announce, placedLine } from '../../ui/announce';
import { Board, type BoardFlash } from '../../ui/board/Board';
import { doneUnits, finishedNumbers, numbersOf } from '../../ui/board/boardLogic';
import { NumberPad } from '../../ui/board/NumberPad';
import { puzzleTools } from '../../ui/board/puzzleTools';
import { PuzzlePad } from '../../ui/board/Tools';
import { usePadHold } from '../../ui/board/usePadHold';
import { usePuzzleKeys } from '../../ui/board/usePuzzleKeys';
import { solving } from '../../motion';
import { Dialog } from '../../ui/Dialog';
import { feedback } from '../../ui/feedback';
import { motionOn } from '../../ui/motion';
import { endWinSound } from '../../ui/sound';
import { IconChevron } from '../../ui/icons';
import { StageTop } from '../../ui/ScreenHeader';
import { SkillPic } from '../../ui/SkillPic';
import { SolvedStage } from '../../ui/stage/SolvedStage';
import { Stage, StageMeter, type StageButton } from '../../ui/stage/Stage';
import { StageSide } from '../../ui/stage/StageSide';
import { useWakeLock } from '../../ui/useWakeLock';
import { useShapesTip } from '../shapesTip';
import { SoundOnce } from '../SoundOnce';
import { AskStage } from './AskStage';
import type { StageProps } from './Lesson';
import { changeLesson, idOf, lessonHref, lessonOf, nameOf, setSession, spotName, spotOf } from './model';
import { RestPage } from './RestPage';
import { CloseLesson, StageTitle } from './TeachParts';
import {
  isKeptResult,
  keepUseIt,
  openUseItIndex,
  practicedMove,
  restoreUseIt,
  travelUseIt,
  type KeptUseIt,
} from './useItSave';
import { triedNumber, puzzleBoard, puzzleHint, puzzleWords } from './useItView';

function keptAt(s: SaveV1, t: Technique, idx: number): KeptUseIt | undefined {
  const p = pool(t, 'apply')[idx];
  return p ? (s.learn.sessions[applySessionKey(t, p)] as KeptUseIt | undefined) : undefined;
}

/** The open puzzle (useItSave.ts): one kept solved shows again; otherwise the next unsolved once it's solved. */
const openIndex = (s: SaveV1, t: Technique): number => openUseItIndex(t, lessonOf(s, t), (k) => keptAt(s, t, k));

const load = (t: Technique, idx: number): UseItSession => restoreUseIt(t, idx, keptAt(getSaveStore().get(), t, idx));

export default function UseIt(props: StageProps) {
  const { t, readOnly } = props;
  const { update } = useSaveActions();
  const [idx, setIdx_] = useState(() => openIndex(getSaveStore().get(), t));
  // moving to another puzzle lets go of this one's solved board (it was kept only for a reload)
  const setIdx = (k: number) => {
    const p = pool(t, 'apply')[idx];
    if (!readOnly && p && isKeptResult(keptAt(getSaveStore().get(), t, idx)))
      update(setSession(applySessionKey(t, p), undefined));
    requestTitleFocus();
    setIdx_(k);
  };
  // the puzzle shown is the one saved as open (applyIdx)
  useEffect(() => {
    if (readOnly) return;
    update(changeLesson(t, (L) => (applyIndex(t, L) === idx && L.applyIdx === idx ? L : { ...L, applyIdx: idx })));
  }, [t, idx, readOnly, update]);
  return <UseItPuzzle key={idx} {...props} idx={idx} setIdx={setIdx} />;
}

type PuzzleProps = StageProps & { idx: number; setIdx: (k: number) => void };

function UseItPuzzle(props: PuzzleProps) {
  const { t, idx } = props;
  const [session, setSession_] = useState<UseItSession>(() => load(t, idx));
  if ('empty' in session)
    return (
      <RestPage
        t={t}
        title="No puzzle here yet"
        line=""
        main={{
          label: 'Practice a round',
          onClick: () => {
            props.go('drill');
          },
        }}
      />
    );
  if ('multi' in session) return <NotesPuzzle {...props} session={session} setSession={setSession_} />;
  return <BoardPuzzle {...props} session={session} setSession={setSession_} />;
}

type LessonChange = { applied?: boolean; applyDone?: string[]; mastered?: boolean };

/** Saves the puzzle (or drops it once solved) and the lesson fields a solve changes. */
function storeSession(t: Technique, s: UseItSession, lesson?: LessonChange): Recipe {
  return (save) => {
    if ('empty' in s) return save;
    let next = setSession(applySessionKey(t, s.p), keepUseIt(s))(save);
    if (lesson) {
      next = changeLesson(t, (L) => {
        let n = L;
        if (lesson.applied && !L.applied) n = { ...n, applied: true };
        if (lesson.applyDone && lesson.applyDone.join() !== (L.applyDone ?? []).join())
          n = { ...n, applyDone: [...lesson.applyDone] };
        if (lesson.mastered && !L.mastered) n = { ...n, mastered: true, cheer: true };
        return n;
      })(next);
    }
    return next;
  };
}

/** What's next once a puzzle is solved (the live app's applyNext), Start over first when it didn't count. */
function useNext(
  { t, idx, setIdx, go }: PuzzleProps,
  restart?: () => void,
): { main: StageButton; other?: StageButton; spot: boolean } {
  const L = useSave((s) => lessonOf(s, t));
  const spotSaved = useSave((s) => spotOf(s, t));
  const lessons = useSave((s) => s.learn.lessons);
  const spot = hasSpot(t) && !spotDone(t, spotSaved);
  const ps = pool(t, 'apply');
  const more = ps.some((p, j) => j !== idx && !applyIsSolved(L, p))
    ? {
        label: 'Next puzzle',
        onClick: () => {
          setIdx(nextApplyIndex(t, L, 'unsolved'));
        },
      }
    : null;
  const learn = { label: 'Back to Learn', href: hrefFor('learn') };
  const ways = (...list: (StageButton | null)[]) => {
    const [main = learn, other] = list.filter((x) => x !== null);
    return { main, ...(other ? { other } : {}), spot };
  };
  if (restart) return ways({ label: 'Start over', onClick: restart }, more);
  if (!L.mastered)
    return ways(
      applyMet(t, L)
        ? {
            label: 'Practice a round',
            onClick: () => {
              go('drill');
            },
          }
        : null,
      more,
    );
  if (L.cheer)
    return ways({
      label: 'See your new skill',
      onClick: () => {
        go('done');
      },
    });
  // the next skill not mastered yet (C13); itself when every skill is (R4-C9)
  const next = nextToMaster(t, (k) => !!lessons[idOf(k)]?.mastered);
  return ways(next === t ? learn : { label: 'Next skill', href: lessonHref(next) }, more);
}

// ---------------------------------------------------------------- a whole puzzle

/** The solve that masters a skill: every number jumps, then its Mastered screen, as the solve's two chords lead into
 *  Mastered's own. */
const TO_MASTERED_MS = 1200;
/** With nothing moving there's only the solved board to see. */
const TO_MASTERED_STILL_MS = 1500;
const ALL = Array.from({ length: 81 }, (_, i) => i);

/** The square that finished it. */
const lastOf = (s: UseItBoard) => (s.placed >= 0 ? s.placed : (s.order.at(-1) ?? s.given.lastIndexOf(0)));

function BoardPuzzle(props: PuzzleProps & { session: UseItBoard; setSession: (s: UseItSession) => void }) {
  const { t, go, readOnly, session: s, setSession: set, idx, setIdx } = props;
  const { update } = useSaveActions();
  const status = useSaveStatus();
  const [settings] = useSettings();
  const lessons = useSave((x) => x.learn.lessons);
  useWakeLock(!readOnly && !s.done);
  const L = useSave((x) => lessonOf(x, t));
  // it takes the place of the line that's there when nothing has happened
  const tip = useShapesTip(!s.msg && !s.done);
  const [flash, setFlash] = useState<BoardFlash | null>(null);
  const [read, setRead] = useState('');
  const [asking, setAsking] = useState(false);
  // the solve that masters the skill is still jumping
  const [leaving, setLeaving] = useState(false);
  // Undo and Redo, as Play has (design review M3): the boards before each move, for this visit. Mistakes and hints stay
  // counted whatever is undone (travelUseIt), so undo is never a way round the three-mistake rule.
  const [past, setPast] = useState<UseItBoard[]>([]);
  const [future, setFuture] = useState<UseItBoard[]>([]);

  const toMastered = useRef(go);
  useEffect(() => {
    toMastered.current = go;
  });
  useEffect(() => {
    if (!leaving) return;
    const id = window.setTimeout(
      () => {
        requestTitleFocus();
        toMastered.current('done');
      },
      motionOn() ? TO_MASTERED_MS : TO_MASTERED_STILL_MS,
    );
    return () => {
      window.clearTimeout(id);
      endWinSound();
    };
  }, [leaving]);

  const put = (next: UseItBoard, lesson?: LessonChange, more?: Recipe) => {
    set(next);
    if (readOnly) return;
    update((x) => {
      const s1 = storeSession(t, next, lesson)(x);
      return more ? more(s1) : s1;
    });
  };
  const travel = (to: UseItBoard | undefined, back: boolean) => {
    if (!to || readOnly || s.done) return;
    setPast(back ? past.slice(0, -1) : [...past, s]);
    setFuture(back ? [s, ...future] : future.slice(1));
    put(travelUseIt(s, to));
  };
  // updateUseIt and useItPad: a solve that counts is recorded (markApplied); any solve is a practice day
  const after = (r: { board: UseItBoard; lesson: LessonChange; practiced: boolean }) => {
    if (r.board.b.join() !== s.b.join() || r.board.m.join() !== s.m.join()) {
      setPast([...past, s].slice(-200));
      setFuture([]);
    }
    put(
      r.board,
      r.practiced && r.board.counted ? r.lesson : undefined,
      r.practiced
        ? markPractice('lesson', true)
        : practicedMove(s, r.board)
          ? markPractice('lesson', false)
          : undefined,
    );
    if (!r.practiced) return;
    const masters = !!r.board.counted && !!r.lesson.mastered && !L.mastered;
    solving(lastOf(r.board), masters);
    feedback('solved', { n: r.board.b[lastOf(r.board)] });
    requestTitleFocus();
    if (masters) {
      setFlash((f) => ({ cell: r.board.placed, kind: 'right', id: (f?.id ?? 0) + 1, sweep: ALL }));
      setLeaving(true);
    }
  };
  const restart = () => {
    setPast([]);
    setFuture([]);
    setFlash(null);
    put(startUseIt(t, idx) as UseItBoard);
  };

  // held: the other thing once, without switching (placing, it rubs out that note; rubbing out, it places the number), as
  // Play's hold does
  const press = (d: number, held = false) => {
    if (readOnly || s.done || (held && t === S.SCAN)) return;
    const was = s.mistakes;
    const r = padPress(held ? { ...s, mode: s.mode === 'erase' ? 'place' : 'erase' } : s, d, L);
    if (held) r.board = { ...r.board, mode: s.mode };
    if ('toast' in r && r.toast) {
      // it's on the line under the board; this is for a screen reader
      announce(r.toast);
      set(r.board);
      return;
    }
    if (r.board.mistakes > was) {
      const m = r.board.mistakes;
      feedback('wrong', { n: d });
      tip.mention();
      announce(
        placedLine(
          d,
          m > APPLY_MAX_MISTAKES
            ? `${String(m)} mistakes. This one won’t count.`
            : `Mistakes: ${String(m)} of ${String(APPLY_MAX_MISTAKES)}.`,
        ),
      );
      setFlash((f) => ({ cell: s.sel, kind: 'wrong', id: (f?.id ?? 0) + 1 }));
    } else if (r.board.placed >= 0 && r.board.placed !== s.placed) {
      // only a right number is placed here
      const units = doneUnits(r.board.b, r.board.placed);
      // the solve has its own sound and haptic (after), so this tap stays one
      if (!r.practiced) feedback(units.length ? 'unit' : 'right', { n: d, row: numbersOf(r.board.b, units) });
      announce(placedLine(d, null) + (r.board.msg ? '. ' + r.board.msg.text : ''));
      setFlash((f) => ({
        cell: r.board.placed,
        kind: 'right',
        id: (f?.id ?? 0) + 1,
        sweep: units.flatMap((u) => u.cells),
      }));
    }
    after(r);
  };
  const tried = triedNumber(s);
  const erase = s.mode === 'erase' && t !== S.SCAN;
  const sel = s.sel >= 0 && !s.b[s.sel];
  const canErase = !readOnly && sel && (!!tried || !!s.m[s.sel]);
  const rubOut = () => {
    if (!canErase) return;
    feedback('place');
    // a wrong number was never on the board
    if (tried) put({ ...s, msg: null });
    else after(updateUseIt(s, { type: 'clear', cell: s.sel }, L));
  };
  const hint = () => {
    if (readOnly || s.done) return;
    const r = updateUseIt(s, { type: 'hint' }, L);
    const put_ = r.board.msg?.did?.put;
    if (put_) {
      r.board.sel = put_[0];
      setFlash((f) => ({ cell: put_[0], kind: 'right', id: (f?.id ?? 0) + 1 }));
    }
    after(r);
  };
  const setNotes = (on: boolean) => {
    put({ ...s, mode: on ? 'erase' : 'place', msg: tried ? null : s.msg });
  };
  const undo = () => {
    travel(past.at(-1), true);
  };
  const redo = () => {
    travel(future[0], false);
  };
  const rung = PLAY_HINTS[s.hint] ?? 'Hint';
  const off = readOnly || s.done;
  usePuzzleKeys({
    off,
    digit: (d) => {
      press(d);
    },
    erase: rubOut,
    undo,
    redo,
    more: (k) => {
      if (off) return null;
      if (k === 'h' || (k === 's' && rung === 'Show me')) return hint;
      return k === 'n' && t !== S.SCAN
        ? () => {
            setNotes(!erase);
          }
        : null;
    },
  });
  const hold = usePadHold((d) => {
    press(d, true);
  });
  const given = useMemo(() => s.given.map(Boolean), [s.given]);

  if (s.done && !leaving) return <Solved {...props} given={given} restart={restart} />;

  const marks = puzzleHint(s);
  const words =
    status.writer === 'elsewhere' ? RESTORE_MESSAGES.otherTab : s.done ? '' : tip.line || puzzleWords(s, byId(lessons));
  const doHint = { label: rung, onClick: hint };
  const many = pool(t, 'apply').length;
  const started = changedUseIt(s);
  const another = () => {
    setIdx((idx + 1) % many);
  };
  return (
    <Stage>
      <StageTitle name={`${nameOf(t)}: Use it`} />
      <StageTop leading={<CloseLesson />}>
        <StageMeter>
          {s.mistakes ? (
            <span>
              {s.mistakes > APPLY_MAX_MISTAKES
                ? `${String(s.mistakes)} mistakes`
                : `${String(s.mistakes)} of ${String(APPLY_MAX_MISTAKES)} mistakes`}
            </span>
          ) : null}
          {!s.done && started ? (
            // it asks first: Undo can't bring the board back after (A15)
            <button
              type="button"
              className="ui-word-btn"
              disabled={readOnly}
              onClick={() => {
                setAsking(true);
              }}
            >
              Start over
            </button>
          ) : !s.done && many > 1 ? (
            <button type="button" className="ui-word-btn" onClick={another}>
              Another puzzle
            </button>
          ) : null}
        </StageMeter>
      </StageTop>
      <Board
        given={given}
        notes={s.m.map((x, i) => (s.b[i] || t === S.SCAN ? [] : values(x)))}
        {...puzzleBoard(s)}
        selected={s.sel < 0 || s.done ? null : s.sel}
        onSelect={(i) => {
          if (off) return;
          setRead(words);
          // a wrong number goes when its square is left, and so do the words about it
          set({ ...s, sel: i, placed: -1, msg: tried && i !== s.sel ? null : s.msg });
        }}
        onDigit={press}
        onErase={rubOut}
        slide
        highlightPeers={settings.highlightPeers && !marks}
        highlightSame={settings.highlightMatching && !marks}
        shapes={settings.colorBlindShapes}
        flash={flash}
        label="Puzzle"
      />
      <StageSide
        words={words}
        read={read}
        onRead={setRead}
        ask={status.writer === 'elsewhere' ? [{ label: 'Use this tab', onClick: status.takeOver }] : null}
        next={s.hint ? doHint : null}
      >
        <PuzzlePad
          hold={hold}
          tools={puzzleTools({
            undo,
            redo,
            canUndo: !!past.length,
            canRedo: !!future.length,
            mode: erase ? 'notes' : 'off',
            setMode: (m) => {
              setNotes(m === 'notes');
            },
            off,
            hint: { ...doHint, shortcut: s.hint === 2 ? 'S H' : 'H' },
          }).filter((x) => x.id !== 'notes' || t !== S.SCAN)}
        >
          <NumberPad
            mode={erase ? 'notes' : 'off'}
            {...(erase ? { label: 'Number keys, erasing notes', say: 'Erase note ' } : {})}
            {...(erase ? {} : { finished: finishedNumbers(s.b), dimFinished: !!settings.dimFinished })}
            on={erase && sel ? new Set(values(s.m[s.sel] ?? 0)) : undefined}
            enabled={erase && !sel ? new Set() : null}
            eraseDisabled={!canErase}
            onDigit={press}
            onErase={rubOut}
          />
        </PuzzlePad>
      </StageSide>
      <Dialog
        open={asking}
        title="Start this puzzle over?"
        onClose={() => {
          setAsking(false);
        }}
        actions={[
          {
            label: 'Keep going',
            onClick: () => {
              setAsking(false);
            },
          },
          ...(many > 1 ? [{ label: 'Another puzzle', variant: 'quiet' as const, onClick: another }] : []),
          {
            label: 'Start over',
            variant: 'quiet',
            onClick: () => {
              setAsking(false);
              restart();
            },
          },
        ]}
      >
        <p>Your numbers and notes go back to the start. Undo can’t bring them back.</p>
      </Dialog>
    </Stage>
  );
}

const byId = (lessons: SaveV1['learn']['lessons']): Partial<Record<Technique, LessonProgress>> =>
  Object.fromEntries(ORDER.flatMap((t) => (lessons[IDS[t] ?? ''] ? [[t, lessons[IDS[t] ?? '']]] : [])));

const count = (n: number, one: string) => (n ? [`${String(n)} ${n === 1 ? one : one + 's'}`] : []);

/** Solved: what it counts for, what it took, and the way on. */
function Solved(props: PuzzleProps & { session: UseItBoard; given: readonly boolean[]; restart: () => void }) {
  const { t, session: s, given, restart } = props;
  const L = useSave((x) => lessonOf(x, t));
  const counts = s.counted !== false;
  const { main, other, spot } = useNext(props, counts ? undefined : restart);
  useEffect(takeTitleFocus, []);
  const took = [...count(s.mistakes, 'mistake'), ...count(s.hints, 'hint')].join(' and ');
  const line = counts ? (L.mastered && !L.cheer ? '' : subline(t, s, L)) : creditText(s);
  return (
    <SolvedStage
      values={s.b}
      given={given}
      last={lastOf(s)}
      close={<CloseLesson />}
      sound={<SoundOnce n={s.b[lastOf(s)]} />}
      main={main}
      other={other}
      practice={
        spot && counts && !L.cheer ? (
          <a className="stage-practice" href={lessonHref(t, 'spot')}>
            <SkillPic t={t} />
            {spotName(t)}
            <IconChevron />
          </a>
        ) : null
      }
    >
      <h1 id="screen-title" tabIndex={-1}>
        Solved
      </h1>
      {line ? <p>{line}</p> : null}
      {counts && took ? <p>{took}</p> : null}
    </SolvedStage>
  );
}

// ---------------------------------------------------------------- Full notes: write every note in a box

function NotesPuzzle(props: PuzzleProps & { session: UseItNotes; setSession: (s: UseItSession) => void }) {
  const { t, readOnly, session: s, setSession: set, idx, setIdx } = props;
  const { update } = useSaveActions();
  const L = useSave((x) => lessonOf(x, t));
  const task = s.multi;
  useWakeLock(!readOnly && task.state !== 'right');
  const put = (q: Question | UseItNotes, lesson?: LessonChange, more?: Recipe) => {
    const next: UseItNotes = 'multi' in q ? q : { ...s, multi: q };
    set(next);
    if (readOnly) return;
    update((x) => {
      const s1 = storeSession(t, next, lesson)(x);
      return more ? more(s1) : s1;
    });
  };
  // Do it wrote some of the box: finished, it doesn't count, and Start over gives a clean try (A6)
  const restart = () => {
    put(startUseIt(t, idx) as UseItNotes);
  };
  const right = task.state === 'right';
  const { main, other } = useNext(props, right && s.told ? restart : undefined);
  const act = ({ label, onClick, href }: StageButton) => ({
    label,
    short: label === 'See your new skill' ? 'Next' : label === 'Practice a round' ? 'Practice' : label,
    onClick:
      onClick ??
      (() => {
        window.location.hash = href ?? '';
      }),
  });
  const many = pool(t, 'apply').length;
  const credit = s.told
    ? 'It doesn’t count: Do it was used. Hint and Where? are fine.'
    : L.mastered
      ? ''
      : subline(t, { counted: true, mistakes: 0 }, L);
  return (
    <AskStage
      task={task}
      id={`use:${String(idx)}`}
      name={`${nameOf(t)}: Use it`}
      steps={[]}
      count=""
      readOnly={readOnly}
      skip={
        many > 1 && !right
          ? {
              label: 'Another puzzle',
              say: 'Another puzzle',
              onClick: () => {
                setIdx((idx + 1) % many);
              },
            }
          : null
      }
      onChange={(q) => {
        put(q);
      }}
      onCheck={(q) => {
        const r = submitUseItNotes(s, q, L);
        if (r.session.multi.issue) {
          put(r.session);
          return;
        }
        const ok = r.session.multi.state === 'right';
        feedback(ok ? 'solved' : 'wrong');
        put(r.session, r.counts ? r.lesson : undefined, markPractice('lesson', ok));
      }}
      onHint={() => {
        put(questionHint(task));
      }}
      onReveal={() => {
        put(revealUseItNotes(s), undefined, markPractice('lesson', false));
      }}
      {...(right && credit ? { said: ['Right.', credit] as const } : {})}
      next={act(main)}
      other={other ? act(other) : null}
    />
  );
}
