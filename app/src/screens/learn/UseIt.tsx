// Use it (D-screens "useit" and "practicedone"): a whole puzzle with this skill in it. Wrong digits so far (of 3)
// and which puzzle on one line, the board, the coach card with the hint ladder (Hint, Where?, Show me, Do it), the
// Notes tool (on: a tap on a note erases it) and the number keys. No proof gate: you just solve it. Solved, the
// card says whether it counts (3 wrong digits or fewer), with the stats and what's next. Notes (the first lesson)
// has its own Use it: write every note in a box, then Check. Every word and rule is the engine's; the board is
// saved as the live app saves it (apply:<id>:<board>), and a counted solve is recorded (markApplied, mastery).
import { useEffect, useState, useSyncExternalStore } from 'react';
import {
  APPLY_MAX_MISTAKES,
  ORDER,
  applyIndex,
  applyIsSolved,
  applyMet,
  applyNeed,
  applySessionKey,
  hasSpot,
  nextApplyIndex,
  nextToMaster,
  pool,
  questionHint,
  revealUseItNotes,
  S,
  spotDone,
  startUseIt,
  submitUseItNotes,
  updateUseIt,
  changedUseIt,
  useItIntro as introLine,
  useItPad as padPress,
  useItSolvedSummary as solvedSummary,
  useItTidyTip as tidyTip,
  values,
  type Question,
  type Technique,
  type UseItBoard,
  type UseItNotes,
  type UseItSession,
} from '../../engine';
import { hrefFor } from '../../shell/router';
import { getSaveStore, markPractice, useSave, useSaveActions, useSettings, type Recipe, type SaveV1 } from '../../save';
import { announce, placedLine } from '../../ui/announce';
import { Button } from '../../ui/Button';
import { usePadHold } from '../../ui/board/usePadHold';
import { CoachCard, FinishedCard } from '../../ui/Card';
import { Dialog } from '../../ui/Dialog';
import { IconButton } from '../../ui/IconButton';
import { IconBack, IconChevron, IconHint, IconNotes, IconRedo, IconRefresh, IconUndo } from '../../ui/icons';
import { NumberPad } from '../../ui/board/NumberPad';
import { ToolRow } from '../../ui/board/Tools';
import { doneUnits, remainingCounts } from '../../ui/board/boardLogic';
import { triedClash } from './useItClash';
import type { BoardFlash } from '../../ui/board/Board';
import { feedback } from '../../ui/feedback';
import { useShapesTip } from '../shapesTip';
import { useToast } from '../../ui/useToast';
import type { StageProps } from './Lesson';
import { LessonHeader } from './LessonHeader';
import { LessonBoard } from './lessonBoard';
import { MasterySolve } from './MasterySolve';
import { playShot, type PlayShot } from './playShot';
import { changeLesson, idOf, lessonHref, lessonOf, setSession, spotOf } from './model';
import { QuestionView } from './QuestionView';
import {
  isKeptResult,
  keepUseIt,
  openUseItIndex,
  practicedMove,
  restoreUseIt,
  travelUseIt,
  type KeptUseIt,
} from './useItSave';
import type { AnyView } from './viewProps';

const LADDER = ['Hint', 'Where?', 'Show me', 'Do it'];

function keptAt(s: SaveV1, t: Technique, idx: number): KeptUseIt | undefined {
  const p = pool(t, 'apply')[idx];
  return p ? (s.learn.sessions[applySessionKey(t, p)] as KeptUseIt | undefined) : undefined;
}

/** The open puzzle (useItSave.ts): a kept Solved card shows again; otherwise the next unsolved once it's solved. */
const openIndex = (s: SaveV1, t: Technique): number => openUseItIndex(t, lessonOf(s, t), (k) => keptAt(s, t, k));

const load = (t: Technique, idx: number): UseItSession => restoreUseIt(t, idx, keptAt(getSaveStore().get(), t, idx));

// A hint is never cut on a phone with room (R1): the coach line clamps (with More) only on a short window, where D4's
// one-line coach keeps the board big.
const SHORT = '(max-height: 700px)';
const shortNow = () => typeof window.matchMedia === 'function' && window.matchMedia(SHORT).matches;
function useShortWindow() {
  return useSyncExternalStore(
    (cb) => {
      if (typeof window.matchMedia !== 'function') return () => undefined;
      const mq = window.matchMedia(SHORT);
      mq.addEventListener('change', cb);
      return () => {
        mq.removeEventListener('change', cb);
      };
    },
    shortNow,
    () => false,
  );
}

export default function UseIt(props: StageProps) {
  const { t, readOnly } = props;
  const { update } = useSaveActions();
  const [idx, setIdx_] = useState(() => openIndex(getSaveStore().get(), t));
  // moving to another puzzle lets go of this one's Solved card (it was kept only for a reload)
  const setIdx = (k: number) => {
    const p = pool(t, 'apply')[idx];
    if (!readOnly && p && isKeptResult(keptAt(getSaveStore().get(), t, idx)))
      update(setSession(applySessionKey(t, p), undefined));
    setIdx_(k);
  };
  // the puzzle shown is the one saved as open (applyIdx)
  useEffect(() => {
    if (readOnly) return;
    update(changeLesson(t, (L) => (applyIndex(t, L) === idx && L.applyIdx === idx ? L : { ...L, applyIdx: idx })));
  }, [t, idx, readOnly, update]);
  return (
    <div className="lesson-page lesson-useit">
      <UseItPuzzle key={idx} {...props} idx={idx} setIdx={setIdx} />
    </div>
  );
}

type PuzzleProps = StageProps & { idx: number; setIdx: (k: number) => void };

function UseItPuzzle(props: PuzzleProps) {
  const { t, idx } = props;
  const [session, setSession_] = useState<UseItSession>(() => load(t, idx));
  if ('empty' in session) {
    return (
      <>
        <LessonHeader t={t} stage="apply" />
        <FinishedCard counts={false} title="No puzzle here yet" line="">
          <div className="q-done-act">
            <Button
              onClick={() => {
                props.go('drill');
              }}
            >
              Practice a round
            </Button>
          </div>
        </FinishedCard>
      </>
    );
  }
  if ('multi' in session) return <NotesPuzzle {...props} session={session} setSession={setSession_} />;
  return <BoardPuzzle {...props} session={session} setSession={setSession_} />;
}

/** Saves the puzzle (or drops it once solved) and the lesson fields a solve changes. */
function storeSession(
  t: Technique,
  s: UseItSession,
  lesson?: { applied?: boolean; applyDone?: string[]; mastered?: boolean },
): Recipe {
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

/** Mistakes, which puzzle, and the arrows to the others. */
function PuzzleMeta({ t, idx, setIdx, mistakes }: PuzzleProps & { mistakes: number | null }) {
  const L = useSave((s) => lessonOf(s, t));
  const ps = pool(t, 'apply');
  const n = ps.length;
  const solved = ps.filter((p) => applyIsSolved(L, p)).length;
  const need = applyNeed(t);
  return (
    <div className="use-meta">
      {mistakes === null ? null : (
        <span className={'lesson-micro' + (mistakes > APPLY_MAX_MISTAKES ? ' use-over' : '')}>
          {/* past the limit, not "4 of 3" (design review M12): a tang chip that keeps to one line (re-check N4); the
              finished card says how to count it, and screen readers hear it here */}
          {mistakes > APPLY_MAX_MISTAKES ? (
            <>
              {`${String(mistakes)} mistakes`}
              <span className="sr-only">. This one won’t count.</span>
            </>
          ) : (
            `Mistakes: ${String(mistakes)} of ${String(APPLY_MAX_MISTAKES)}`
          )}
        </span>
      )}
      {n > 1 ? (
        <span className="use-nav">
          <IconButton
            label="Previous puzzle"
            onClick={() => {
              setIdx((idx - 1 + n) % n);
            }}
          >
            <IconBack />
          </IconButton>
          {/* one solve is enough (C29): the arrows show others to pick from, not a count to work through */}
          <span
            className="lesson-micro"
            aria-label={`Puzzle ${idx + 1} of ${n}, ${solved} solved` + (need === 1 ? '. Solve any one.' : '')}
          >
            {need === 1 ? 'Solve any one' : `Puzzle ${String(idx + 1)} of ${String(n)}`}
          </span>
          <IconButton
            label="Next puzzle"
            onClick={() => {
              setIdx((idx + 1) % n);
            }}
          >
            <IconChevron />
          </IconButton>
        </span>
      ) : (
        <span className="lesson-micro">Puzzle 1 of 1</span>
      )}
    </div>
  );
}

interface NextAction {
  label: string;
  onClick: () => void;
}

/** What's next once a puzzle is solved (the live app's applyNext), Start over first when it didn't count. */
function useNext({ t, idx, setIdx, go }: PuzzleProps, restart?: () => void) {
  const L = useSave((s) => lessonOf(s, t));
  const spot = useSave((s) => spotOf(s, t));
  const lessons = useSave((s) => s.learn.lessons);
  const ps = pool(t, 'apply');
  const more = ps.some((p, j) => j !== idx && !applyIsSolved(L, p));
  const out: NextAction[] = [];
  if (restart) out.push({ label: 'Start over', onClick: restart });
  else if (L.mastered) {
    // the next skill not mastered yet (C13); itself when every skill is (R4-C9: "Next skill" then reopened this
    // skill's Mastered page), so Back to Learn, as Mastered says
    const next = nextToMaster(t, (k) => !!lessons[idOf(k)]?.mastered);
    // one way on once mastered (D11): the arrows above the board still reach the other puzzles
    out.push(
      L.cheer
        ? {
            label: 'See your new skill',
            onClick: () => {
              go('done');
            },
          }
        : next === t
          ? {
              label: 'Back to Learn',
              onClick: () => (window.location.hash = hrefFor('learn')),
            }
          : {
              label: 'Next skill',
              onClick: () => (window.location.hash = lessonHref(next)),
            },
    );
    return { actions: out, spot: hasSpot(t) && !spotDone(t, spot) };
  } else if (applyMet(t, L))
    out.push({
      label: 'Practice a round',
      onClick: () => {
        go('drill');
      },
    });
  if (more)
    out.push({
      label: 'Next puzzle',
      onClick: () => {
        setIdx(nextApplyIndex(t, L, 'unsolved'));
      },
    });
  return { actions: out, spot: hasSpot(t) && !spotDone(t, spot) };
}

function SpotLink({ t }: { t: Technique }) {
  return (
    <p className="q-done-look">
      <a className="q-skip-btn" href={lessonHref(t, 'spot')}>
        Spot practice
      </a>
    </p>
  );
}

function NextActions(props: PuzzleProps & { restart?: () => void }) {
  const { actions, spot } = useNext(props, props.restart);
  return (
    <>
      <div className="q-done-act">
        {actions.map((a, k) => (
          <Button key={a.label} variant={k === 0 ? 'sun' : 'white'} onClick={a.onClick}>
            {a.label}
          </Button>
        ))}
      </div>
      {spot ? <SpotLink t={props.t} /> : null}
    </>
  );
}

// ---------------------------------------------------------------- a whole puzzle

function boardViewOf(s: UseItBoard): AnyView {
  const M = s.msg?.marks ?? {};
  return {
    clash: triedClash(s),
    b: s.b,
    m: s.t === S.SCAN ? s.b.map(() => 0) : s.m.map((x, i) => (s.b[i] ? 0 : x)),
    given: s.given,
    corner: null,
    center: null,
    key: (M.key ?? []).filter((i): i is number => i !== undefined),
    answer: M.answer,
    picked: [],
    outline: M.outline ?? [],
    links: M.links ?? [],
    ruled: M.ruled,
    red: M.red,
    marked: M.stale,
    bad: M.bad,
    miss: M.miss,
    badNotes: M.badNotes,
    markBad: M.markBad,
    missingNotes: M.missingNotes,
    ghost: null,
    active: s.done ? -1 : s.sel,
    shade: [],
  };
}

function BoardPuzzle(props: PuzzleProps & { session: UseItBoard; setSession: (s: UseItSession) => void }) {
  const { t, readOnly, session: s, setSession: set, idx } = props;
  const { update } = useSaveActions();
  const [settings] = useSettings();
  const save = useSave((x) => x);
  const L = useSave((x) => lessonOf(x, t));
  const toast = useToast();
  const shapesTip = useShapesTip();
  const [flash, setFlash] = useState<BoardFlash | null>(null);
  const short = useShortWindow();
  const [cheered, setCheered] = useState(false);
  // the play screen as the last number went in: the solve that masters a skill moves on from it (D6)
  const [shot, setShot] = useState<PlayShot | null>(null);
  const [askRestart, setAskRestart] = useState(false);
  // Undo and Redo, as Play has (design review M3): the boards before each move, for this visit. Wrong digits and
  // hints stay counted whatever is undone (travelUseIt), so undo is never a way round the three-wrong-digits rule.
  const [past, setPast] = useState<UseItBoard[]>([]);
  const [future, setFuture] = useState<UseItBoard[]>([]);
  const remember = (next: UseItBoard) => {
    if (next.b.join() === s.b.join() && next.m.join() === s.m.join()) return;
    setPast((p) => [...p, s].slice(-200));
    setFuture([]);
  };
  const travel = (to: UseItBoard, from: 'past' | 'future') => {
    if (from === 'past') {
      setPast((p) => p.slice(0, -1));
      setFuture((f) => [s, ...f]);
    } else {
      setFuture((f) => f.slice(1));
      setPast((p) => [...p, s]);
    }
    put(travelUseIt(s, to));
  };

  const put = (next: UseItBoard, lesson?: Parameters<typeof storeSession>[2], more?: Recipe) => {
    set(next);
    if (readOnly) return;
    update((x) => {
      const s1 = storeSession(t, next, lesson)(x);
      return more ? more(s1) : s1;
    });
  };
  // updateUseIt and useItPad: a solve that counts is recorded (markApplied); any solve is a practice day
  const after = (r: { board: UseItBoard; lesson: Parameters<typeof storeSession>[2] & object; practiced: boolean }) => {
    remember(r.board);
    const solvedNow = r.practiced;
    const mastersNow = solvedNow && !!r.board.counted && !!r.lesson.mastered && !L.mastered;
    if (mastersNow) setShot(playShot(r.board.placed));
    put(
      r.board,
      solvedNow && r.board.counted ? r.lesson : undefined,
      solvedNow ? markPractice('lesson', true) : practicedMove(s, r.board) ? markPractice('lesson', false) : undefined,
    );
    if (solvedNow) {
      // a solve that masters the skill has its own sound too, when the sticker lands (MasterySolve)
      feedback('solved');
      setCheered(true);
    }
  };
  const restart = () => {
    const fresh = startUseIt(t, idx) as UseItBoard;
    setPast([]);
    setFuture([]);
    put(fresh);
  };

  // held: the other thing once, without switching (place mode rubs out that note, erase mode places the digit), as
  // Play's hold does and live Use it did
  const press = (d: number, held = false) => {
    if (readOnly || s.done || (held && t === S.SCAN)) return;
    const was = s.mistakes;
    const src: UseItBoard = held ? { ...s, mode: s.mode === 'erase' ? 'place' : 'erase' } : s;
    const r = padPress(src, d, L);
    if (held) r.board = { ...r.board, mode: s.mode };
    if ('toast' in r && r.toast) {
      toast(r.toast);
      set(r.board);
      return;
    }
    if (r.board.mistakes > was) {
      feedback('wrong');
      shapesTip();
      const m = r.board.mistakes;
      announce(
        placedLine(
          d,
          m > APPLY_MAX_MISTAKES
            ? `${String(m)} mistakes. This one won’t count.`
            : `Mistakes: ${String(m)} of ${String(APPLY_MAX_MISTAKES)}.`,
        ),
      );
      if (s.sel >= 0) setFlash({ cell: s.sel, kind: 'wrong', id: Date.now() });
    } else if (r.board.placed >= 0 && r.board.placed !== s.placed) {
      // only a right number is placed here
      const units = doneUnits(r.board.b, r.board.placed);
      // the solve has its own sound and haptic (after), so this tap stays one
      if (!r.practiced) feedback(units.length ? 'unit' : 'right');
      announce(placedLine(d, null) + (r.board.msg ? '. ' + r.board.msg.text : ''));
      setFlash({ cell: r.board.placed, kind: 'right', id: Date.now(), sweep: units.flatMap((u) => u.cells) });
    }
    after(r);
  };

  const hold = usePadHold((d) => {
    press(d, true);
  });

  if (s.done) {
    const sum = solvedSummary(t, s, L);
    const ok = s.counted !== false;
    // until you've seen the new skill, the solve that mastered it keeps its own card (D6)
    if (ok && L.mastered && L.cheer)
      return (
        <MasterySolve
          t={t}
          view={boardViewOf(s)}
          stats={sum.stats}
          shot={shot}
          head={
            <>
              <LessonHeader t={t} stage="apply" />
              <PuzzleMeta {...props} mistakes={s.mistakes} />
            </>
          }
        >
          <NextActions {...props} />
        </MasterySolve>
      );
    return (
      <div className="use-finish">
        <div>
          <LessonHeader t={t} stage="apply" />
          <PuzzleMeta {...props} mistakes={s.mistakes} />
          <div className="use-done-board" inert>
            <LessonBoard view={boardViewOf(s)} label="Finished board" readOnly />
          </div>
        </div>
        <div className={'use-done' + (cheered ? ' is-new' : '')}>
          <FinishedCard
            counts={ok}
            title={ok ? sum.title : 'You finished it'}
            line={ok ? 'That one counts.' : 'Nice work getting to the end.'}
          >
            <div className="use-stats">
              {sum.stats.map((x, k) => (
                <div
                  key={x.label}
                  className={
                    'use-fig use-fig-' + String(k) + (ok ? '' : ' is-again') + (x.value === 0 ? ' is-zero' : '')
                  }
                >
                  <b>{x.value}</b>
                  <span>{x.label}</span>
                </div>
              ))}
            </div>
            {sum.message ? <p className="use-next-line">{sum.message}</p> : null}
            <NextActions {...props} {...(ok ? {} : { restart })} />
          </FinishedCard>
        </div>
      </div>
    );
  }

  const erase = s.mode === 'erase' && t !== S.SCAN;
  const sel = s.sel >= 0 && !s.b[s.sel];
  const M = s.msg?.marks ?? {};
  const pointing = !!(M.key?.length || M.answer?.length);
  const tidy = tidyTip(s, Object.fromEntries(ORDER.map((k) => [k, lessonOf(save, k)])));
  // the rung before Show me says what it costs (fix T10, owner: Hint and Where? still count), under the button, where
  // the card's More never hides it (C5)
  const cost = s.hint === 2 && !s.told ? 'Won’t count' : '';
  const wrongMsg = s.msg?.tone === 'try' && !!s.msg.marks.bad?.length;
  const over = s.mistakes > APPLY_MAX_MISTAKES;
  // the first mistake says once what the limit does (R17), in the chip's terms: "Mistakes: 1 of 3" allows 3 (C11)
  const limit =
    s.mistakes === 1 && wrongMsg ? ` A ${String(APPLY_MAX_MISTAKES + 1)}th mistake and this one won’t count.` : '';
  // the mistake past the limit says so on screen, and so does the resting line after it (C11). "Won’t count" comes
  // first: a short phone shows the coach's first line only, and the rest waits behind More (Codex R5 #1)
  const crossed =
    wrongMsg && s.mistakes === APPLY_MAX_MISTAKES + 1 ? `Won’t count: that’s ${String(s.mistakes)} mistakes. ` : '';
  const line = s.msg
    ? crossed + s.msg.text + limit
    : over
      ? `Won’t count: more than ${String(APPLY_MAX_MISTAKES)} mistakes. You can still finish it.`
      : tidy || introLine(t);
  // watching the selected square; pointing at what a hint marks
  const pose = s.msg
    ? s.msg.tone === 'try'
      ? 'thinking'
      : /^Done/.test(s.msg.text)
        ? 'cheering'
        : 'pointing'
    : 'idle';
  const v = boardViewOf(s);
  const rejected = !!v.clash?.length;
  return (
    <div className="use-wide">
      <div className="use-board-col">
        <LessonHeader t={t} stage="apply" />
        <PuzzleMeta {...props} mistakes={s.mistakes} />
        <div className="use-board-fit">
          <LessonBoard
            view={v}
            label="Puzzle"
            flash={flash}
            highlightPeers={!pointing && settings.highlightPeers}
            highlightSame={!pointing && settings.highlightMatching}
            shapes={settings.colorBlindShapes}
            onSelect={(i) => {
              if (!readOnly) set({ ...s, sel: i, placed: -1 });
            }}
            onDigit={press}
          />
        </div>
      </div>
      <div className="use-side">
        <CoachCard
          {...(short ? { clamp: 3 } : {})}
          pose={pose}
          target={
            pose === 'pointing' && pointing
              ? '.use-wide .board-cell:is(.m-answer, .m-key, .m-area)'
              : '.use-wide .board-cell.is-sel'
          }
          cue={`${String(s.sel)}:${String(s.hint)}`}
          kicker={s.hint > 0 ? 'Hint' : 'Coach'}
          line={line}
          {...(cost ? { actionNote: cost } : {})}
          action={{
            label: LADDER[s.hint] ?? 'Hint',
            ...(s.hint ? {} : { icon: <IconHint /> }),
            onClick: () => {
              if (readOnly) return;
              after(updateUseIt(s, { type: 'hint' }, L));
            },
          }}
        />
        <ToolRow
          className="use-tools"
          items={[
            {
              id: 'undo',
              label: 'Undo',
              icon: <IconUndo />,
              disabled: readOnly || !past.length,
              onClick: () => {
                const to = past.at(-1);
                if (to) travel(to, 'past');
              },
            },
            {
              id: 'redo',
              label: 'Redo',
              icon: <IconRedo />,
              disabled: readOnly || !future.length,
              onClick: () => {
                const to = future[0];
                if (to) travel(to, 'future');
              },
            },
            ...(t === S.SCAN
              ? []
              : [
                  {
                    id: 'notes',
                    label: 'Notes',
                    icon: <IconNotes />,
                    pressed: erase,
                    tag: erase ? 'On' : 'Off',
                    ariaLabel: 'Notes: erase a note',
                    onClick: () => {
                      put({ ...s, mode: erase ? 'place' : 'erase', msg: rejected ? null : s.msg });
                    },
                  },
                ]),
            {
              id: 'restart',
              label: 'Start over',
              icon: <IconRefresh />,
              // it asks first: Undo can't bring the board back after (A15)
              onClick: () => {
                setAskRestart(true);
              },
              disabled: readOnly || !changedUseIt(s),
            },
          ]}
        />
        <div {...hold}>
          <NumberPad
            notesMode={erase}
            label={erase ? 'Erase a note' : 'Place a number'}
            counts={remainingCounts(s.b)}
            showCounts={settings.numbersLeft && !erase}
            on={erase && sel ? new Set(values(s.m[s.sel] ?? 0)) : undefined}
            enabled={erase && !sel ? new Set() : null}
            eraseDisabled={readOnly || !sel || (!rejected && !s.m[s.sel])}
            onDigit={press}
            onErase={() => {
              if (readOnly || !sel) return;
              feedback('place');
              if (rejected) {
                put({ ...s, msg: null });
                return;
              }
              after(updateUseIt(s, { type: 'clear', cell: s.sel }, L));
            }}
          />
        </div>
      </div>
      <Dialog
        open={askRestart}
        title="Start this puzzle over?"
        onClose={() => {
          setAskRestart(false);
        }}
        actions={[
          {
            label: 'Keep going',
            onClick: () => {
              setAskRestart(false);
            },
          },
          {
            label: 'Yes, start over',
            variant: 'white',
            onClick: () => {
              setAskRestart(false);
              restart();
            },
          },
        ]}
      >
        <p>Your numbers and notes go back to the start. Undo can’t bring them back.</p>
      </Dialog>
    </div>
  );
}

// ---------------------------------------------------------------- Notes: write every note in a box

function NotesPuzzle(props: PuzzleProps & { session: UseItNotes; setSession: (s: UseItSession) => void }) {
  const { t, readOnly, session: s, setSession: set } = props;
  const { update } = useSaveActions();
  const L = useSave((x) => lessonOf(x, t));
  const put = (q: Question | UseItNotes, lesson?: Parameters<typeof storeSession>[2], more?: Recipe) => {
    const next: UseItNotes = 'multi' in q ? q : { ...s, multi: q };
    set(next);
    if (readOnly) return;
    update((x) => {
      const s1 = storeSession(t, next, lesson)(x);
      return more ? more(s1) : s1;
    });
  };
  const task = s.multi;
  // Do it wrote some of the box: finished, it doesn't count, and Start over gives a clean try (A6)
  const restart = () => {
    put(startUseIt(t, props.idx) as UseItNotes);
  };
  const next = useNext(props, task.state === 'right' && s.told ? restart : undefined);
  return (
    <>
      <LessonHeader t={t} stage="apply" />
      <QuestionView
        task={task}
        readOnly={readOnly}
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
          put(
            r.session,
            r.counts ? r.lesson : undefined,
            ok ? markPractice('lesson', true) : markPractice('lesson', false),
          );
        }}
        onHint={() => {
          put(questionHint(task));
        }}
        onReveal={() => {
          put(revealUseItNotes(s), undefined, markPractice('lesson', false));
        }}
        done={next.actions.map((a, k) => ({ ...a, variant: k === 0 ? ('ink' as const) : ('white' as const) }))}
        back={{ label: 'Previous question', disabled: true, onClick: () => undefined }}
      />
      {task.state === 'right' && next.spot ? <SpotLink t={t} /> : null}
      <PuzzleMeta {...props} mistakes={null} />
    </>
  );
}
