// One question, on the lessons' own stage: the words in the green, the board, and what you answer with under it (the
// number pad, three sentences, four skills, or No and Yes). The warm-up, Practice, the level checks, Spot and Keep sharp
// all ask with it; each of them owns the question, saves it and says what comes next.
//
// - A reason takes the question's place in the green until the answer changes. A hint takes the line under it.
// - One size of words holds everything this question might say, and what's under the board keeps its height, so nothing
//   moves when an answer is checked.
// - One button helps: Hint, Where?, Show me, then Do it. It becomes Check once there's an answer, then Next. Where a
//   tap is the answer (one square, a sentence, a skill, No or Yes) there's no Check.
import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type MouseEvent,
  type ReactNode,
} from 'react';
import {
  T,
  askWords,
  chooseOption,
  chooseTechnique,
  chooseYesNo,
  explainShown,
  findOne,
  hintRungs,
  hintWords,
  notesMultiTarget,
  readyToCheck,
  rightWords,
  setDigit,
  setQuestionCell,
  shownWords,
  spotTapCount,
  spotTaps,
  S,
  toggleCut,
  toggleNote,
  toggleSel,
  values,
  wrongWhy,
  type Hint,
  type Question,
  type Technique,
  type Words,
} from '../../engine';
import { useFieldTop } from '../../shell/theme';
import { Board } from '../../ui/board/Board';
import { drop, shake } from '../../ui/board/boardMotion';
import { NumberPad } from '../../ui/board/NumberPad';
import { Button } from '../../ui/Button';
import { feedback } from '../../ui/feedback';
import { guardDoubleTap } from '../../ui/guard';
import { HapticTick } from '../../ui/HapticTick';
import { StepMarkers, type StepState } from '../../ui/Progress';
import { StageTop } from '../../ui/ScreenHeader';
import { SkillPic } from '../../ui/SkillPic';
import { Stage } from '../../ui/stage/Stage';
import { askCells, askView, isMissed, isOver, type AskBoard } from './askView';
import { keyAttr } from './lessonKeys';
import { levelOf } from './model';
import { StepLines } from './StepLines';
import { CloseLesson } from './TeachParts';
import { OtherTab } from '../OtherTab';
import { AskSay } from './AskSay';
import { wordsEver, type AskRoom } from './askRoom';
import { padSizes, tapSizes, useFitWords } from './useFitWords';
import { useKeepFocus } from './useKeepFocus';
import './LessonPlayer.css';
import './AskStage.css';

const RUNGS: Record<Hint, string> = { look: 'Hint', why: 'Hint', area: 'Where?', one: 'Show me' };

export interface AskNext {
  label: string;
  /** on the pad's tenth key, and beside Try another */
  short: string;
  onClick: () => void;
}
/** What Spot and Keep sharp put around their question. */
export interface AskSpot {
  /** Beside the x: "Speed 2". */
  label?: string | undefined;
  /** Top right: the clock while it runs, or the skill's pattern. */
  side?: ReactNode;
  /** Under the words: how close you are to your best time. */
  pace?: ReactNode;
  /** Said when it's right, in place of "Right." and the reason: your time. */
  said?: Words | undefined;
  /** What else the words may say, so one size holds it all. */
  ever?: readonly Words[];
  /** Over the board just solved, once you press Next: the next speed, and whether you want it. */
  offer?: { words: Words; view: AskBoard; stay: AskNext; start: AskNext } | null;
}
export interface AskStageProps {
  task: Question;
  /** Changes with each question: its words are measured, and what you tried on it is forgotten. */
  id: string;
  /** The screen's spoken title. */
  name: string;
  /** None where there's nothing to count (Keep sharp). */
  steps: readonly StepState[];
  /** The markers' spoken words: "Question 3 of 6". */
  count: string;
  readOnly?: boolean;
  /** A round of questions (Practice with its warm-up, a level check): the board stays in one place for all of them, and
   *  the help is always top right (F7). Without it each question has its own layout, as Spot's all alike do. */
  room?: AskRoom;
  /** One try, and no hints: Not sure in their place (a level check). */
  once?: boolean;
  onChange: (task: Question) => void;
  onCheck: (task: Question) => void;
  onHint: () => void;
  onReveal: () => void;
  spot?: AskSpot;
  /** Beside the x in a round (the warm-up's); else top right, or in Spot, where the clock is, beside the help. */
  skip?: { label: string; say: string; onClick: () => void } | null;
  /** Another question like it, once this one is over. */
  onAnother?: (() => void) | null;
  /** Said when it's right, in place of the reason (Use it: what it counts for). */
  said?: Words | undefined;
  /** A second way on, beside Next, in Try another's place. */
  other?: AskNext | null;
  next: AskNext;
  close?: { label: string; onClick: () => void };
}

type Kind = 'tap' | 'pad' | 'choices' | 'yesno';
const kindOf = (q: Question): Kind =>
  q.kind === 'explain' || q.kind === 'order'
    ? 'choices'
    : q.kind === 'spot' && !spotTaps(q.x.t)
      ? 'yesno'
      : q.kind === 'find' || q.kind === 'spot'
        ? 'tap'
        : 'pad';

/** A press that brings another question, or something else to press in its place: a double tap on it is one tap. */
const onceOnly = (go: () => void) => (e: MouseEvent) => {
  guardDoubleTap(e);
  go();
};

/** What the green area says now. */
function wordsNow(q: Question): Words {
  if (q.state === 'right') return rightWords(q);
  if (isOver(q)) return shownWords(q);
  if (isMissed(q)) return wrongWhy(q).words;
  return q.hint > 0 ? hintWords(q) : askWords(q);
}
/** The answer as it stands: a wrong one that hasn't changed isn't checked twice. */
const answerOf = (q: Question) =>
  JSON.stringify([[...q.sel], q.cell, q.digit, [...q.notes], [...q.cuts], q.choice, q.pick, q.yes, notesOf(q)]);
const notesOf = (q: Question) => Object.entries(q.notesBy ?? {}).map(([i, ds]) => [i, ...ds]);

export function AskStage(props: AskStageProps) {
  const { task, id, name, steps, count, readOnly = false, once = false, room, spot, skip, onAnother, next } = props;
  const kind = kindOf(task);
  const over = isOver(task);
  const open = !over && !readOnly;
  useFieldTop();

  // squares already tried here, and the wrong answer that hasn't been changed yet
  const [local, setLocal] = useState({ id, ruled: new Set<number>(), stale: '' });
  if (local.id !== id) setLocal({ id, ruled: new Set(), stale: '' });
  const { ruled, stale } = local;

  const foot = useRef<HTMLDivElement>(null);
  const headline = useRef<HTMLDivElement>(null);
  /** the heights of a round's answers, px */
  const answers = useRef({ most: 0, pad: 0, row: 0 });
  const {
    fit,
    say,
    probe,
    board,
    every,
    room: known,
  } = useFitWords({
    of: id,
    round: room?.id,
    // on the smallest phones, words too long for their place take some of the empty room under the board: it's that much
    // lower for this question
    loosen: (short) => {
      const { most, pad, row } = answers.current;
      if (foot.current && kind !== 'choices')
        foot.current.style.minHeight = `${String(Math.max(kind === 'pad' ? pad : row, Math.floor(most - short)))}px`;
    },
    sizes: kind === 'tap' ? tapSizes : padSizes,
    // the answers keep the height they open with. A sentence that would wrap once it has the small x keeps room for it
    before: () => {
      const el = foot.current;
      if (!el) return;
      if (room) {
        // what the tallest answers of the round take, measured once
        const all = [...el.querySelectorAll<HTMLElement>('.ask-foot-probe > *')];
        if (all.length) {
          const tall = (kinds: string) =>
            Math.ceil(Math.max(0, ...all.filter((e) => e.matches(kinds)).map((e) => e.getBoundingClientRect().height)));
          answers.current = { most: tall('*'), pad: tall('.ask-foot-pad'), row: tall('.ask-foot-row') };
        }
        el.style.minHeight = `${String(answers.current.most)}px`;
        return;
      }
      el.style.minHeight = '';
      delete el.dataset.tight;
      const tall = () => [...el.querySelectorAll<HTMLElement>('.ask-choice')].map((c) => c.offsetHeight).join();
      const plain = tall();
      el.dataset.tight = '';
      if (tall() === plain) delete el.dataset.tight;
      // rounded up: a part of a pixel less later would move the board
      el.style.minHeight = `${String(Math.ceil(el.getBoundingClientRect().height))}px`;
    },
  });
  const measuring = !fit;
  const ever = useMemo(
    () => (measuring ? [...wordsEver(task), ...(spot?.ever ?? []), ...(props.said ? [props.said] : [])] : []),
    // once for each question
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [id, measuring],
  );

  const { said = spot?.said } = props;
  const other = props.other ?? (onAnother ? { label: 'Try another', onClick: onAnother } : null);
  const timed = !!spot?.said;
  const asked = useMemo(() => askView(task, ruled, timed), [task, ruled, timed]);
  const offer = spot?.offer;
  const { lines, tie, ...shown } = offer?.view ?? asked;
  const cells = useMemo(() => askCells(task), [task]);
  const drawn = lines.length ? <StepLines lines={lines} tie={tie} /> : null;

  // ---------------------------------------------------------------- answering

  const { onChange } = props;
  const change = (q: Question) => {
    if (q === task) return;
    feedback('tap');
    onChange(q);
  };
  const check = (q: Question, one = findOne(q)) => {
    if (!open) return;
    setLocal({ id, ruled: one && q.sel.size ? new Set([...ruled, ...q.sel]) : ruled, stale: answerOf(q) });
    props.onCheck(q);
  };
  const square = (i: number) => board.current?.querySelector(`.board-cell[data-i="${String(i)}"]`);
  // Spot says how many squares to tap: the last one is the answer
  const last = spotTapCount(task);
  const tap = (i: number) => {
    if (!open) return;
    if (!cells.has(i)) {
      if (kind === 'tap' || cells.size) shake(square(i));
      return;
    }
    // finding out if one square is the answer searches the board: once for each tap
    const one = findOne(task);
    if (one && ruled.has(i)) shake(square(i));
    else if (kind === 'tap') {
      const q = toggleSel(last && isMissed(task) ? afterMiss(task, i) : task, i, one);
      if (q.sel.size && (one || q.sel.size === last)) check(q, one);
      else change(q);
    } else change(setQuestionCell(task, i));
  };
  const press = (d: number) => {
    if (!open || kind !== 'pad') return;
    if (task.kind === 'place') change(setDigit(task, task.digit === d ? 0 : d));
    else if (task.kind === 'cut') change(toggleCut(task, d));
    else change(toggleNote(task, d));
  };
  useDigitKeys(press);

  // an answer moves the board: a right number falls in, and what's wrong shakes
  const was = useRef({ id, tries: task.tries, state: task.state });
  useEffect(() => {
    const p = was.current;
    was.current = { id, tries: task.tries, state: task.state };
    if (p.id !== id) return;
    if (p.state === 'open' && task.state !== 'open') {
      if (task.x.move?.put) drop(square(task.x.move.put[0]));
    } else if (task.tries > p.tries && isMissed(task)) {
      const { wrong = [], badNotes = [] } = wrongWhy(task).show;
      const at = [...wrong, ...badNotes.map((n) => Number(n.split(':')[0]))];
      for (const i of new Set(at.length ? at : task.sel)) shake(square(i));
    }
  });

  // ---------------------------------------------------------------- the one button

  const rungs = hintRungs(task);
  // nothing left to fill in: Do it would only give up the player's own answer
  const spent = task.hint >= rungs.length && task.kind === 'notesMulti' && notesMultiTarget(task) < 0;
  const help = once
    ? { label: 'Not sure', onClick: props.onReveal }
    : task.hint < rungs.length
      ? { label: RUNGS[rungs[task.hint] ?? 'look'], onClick: props.onHint }
      : { label: 'Do it', onClick: props.onReveal };
  const canCheck =
    (kind === 'tap' || kind === 'pad') &&
    readyToCheck(task) &&
    task.sel.size >= last &&
    ((!isMissed(task) && stale !== answerOf(task)) || spent);
  const act = canCheck
    ? {
        label: 'Check',
        main: true,
        onClick: () => {
          check(task);
        },
      }
    : { ...help, main: false };
  const checks = {
    label: 'Check',
    onClick: () => {
      check(task);
    },
  };
  const helpOnTop = !!room || ((kind === 'choices' || kind === 'yesno') && !skip);
  const top = spot ? (
    offer ? null : (
      spot.side
    )
  ) : over ? null : helpOnTop ? (
    <button type="button" className="ui-word-btn" disabled={!open} {...keyAttr('hint')} onClick={help.onClick}>
      {help.label}
    </button>
  ) : skip ? (
    <button type="button" className="ui-word-btn" aria-label={skip.say} onClick={onceOnly(skip.onClick)}>
      {skip.label}
    </button>
  ) : null;

  // ---------------------------------------------------------------- under the board

  const goOn = (
    <div className="ask-row">
      {other ? (
        <Button variant="quiet" onClick={onceOnly(other.onClick)}>
          {other.label}
        </Button>
      ) : null}
      <Button key="main" {...keyAttr('main')} onClick={onceOnly(next.onClick)}>
        {other ? next.short : next.label}
      </Button>
    </div>
  );
  let under: ReactNode;
  if (offer)
    under = (
      <div className="ask-row ask-row-offer">
        <Button variant="quiet" onClick={onceOnly(offer.stay.onClick)}>
          {offer.stay.label}
        </Button>
        <Button key="main" {...keyAttr('main')} onClick={onceOnly(offer.start.onClick)}>
          {offer.start.label}
        </Button>
      </div>
    );
  else if (kind === 'choices') under = <Choices task={task} disabled={!open} onPick={check} end={over ? goOn : null} />;
  else if (over && (kind !== 'pad' || other)) under = goOn;
  else if (kind === 'yesno')
    under = (
      <div className="ask-row">
        {/* two equal buttons, so neither one's look hints the answer (D6) */}
        {[false, true].map((yes) => (
          <Button
            key={String(yes)}
            variant="quiet"
            haptic
            disabled={!open}
            onClick={() => {
              check(chooseYesNo(task, yes));
            }}
          >
            {yes ? 'Yes' : 'No'}
          </Button>
        ))}
      </div>
    );
  else if (kind === 'pad')
    under = (
      <AskPad
        task={task}
        onDigit={press}
        tenth={
          <button
            type="button"
            className={'ask-go' + (over || act.main ? ' is-main' : '')}
            disabled={!over && (!open || (!!room && !canCheck))}
            {...keyAttr(over || act.main || room ? 'main' : 'hint')}
            onClick={over ? onceOnly(next.onClick) : room ? checks.onClick : act.onClick}
          >
            {over ? next.short : room ? checks.label : act.label}
            <HapticTick disabled={!over && (!open || (!!room && !canCheck))} />
          </button>
        }
      />
    );
  else if (room)
    // the help is on top, and Check comes with something to check
    under =
      !open || !canCheck ? null : (
        <div className="ask-row">
          <Button key="main" haptic {...keyAttr('main')} onClick={checks.onClick}>
            {checks.label}
          </Button>
        </div>
      );
  else
    under = (
      <div className="ask-row">
        {spot && skip ? (
          <Button
            variant="quiet"
            className="ask-skip"
            aria-label={skip.say}
            disabled={!open}
            onClick={onceOnly(skip.onClick)}
          >
            {skip.label}
          </Button>
        ) : null}
        <Button
          key="main"
          variant={act.main ? 'main' : 'quiet'}
          haptic
          disabled={!open}
          {...keyAttr(act.main ? 'main' : 'hint')}
          onClick={act.onClick}
        >
          {act.label}
        </Button>
      </div>
    );

  useKeepFocus(foot, headline, over);

  const words = (offer?.words ?? (task.state === 'right' && said)) || wordsNow(task);
  return (
    <Stage className={`teach ask ask-is-${task.kind}` + (spot ? ' ask-spot' : '') + (room ? ' ask-round' : '')}>
      <div className="teach-field ui-field">
        <StageTop
          leading={
            <>
              <CloseLesson {...props.close} />
              {spot?.label && !offer ? <span className="ask-speed">{spot.label}</span> : null}
              {room && skip ? (
                <button
                  type="button"
                  className="ui-word-btn ask-out"
                  aria-label={skip.say}
                  onClick={onceOnly(skip.onClick)}
                >
                  {skip.label}
                </button>
              ) : null}
            </>
          }
          {...(top ? { action: top } : {})}
        >
          {steps.length && !offer ? <StepMarkers steps={steps} label={count} /> : null}
        </StageTop>
        <OtherTab />
        <AskSay
          name={name}
          count={offer ? '' : count}
          of={id}
          words={words}
          ever={ever}
          fit={fit}
          say={say}
          probe={probe}
          every={every}
          all={room && !known ? room.words : []}
          headline={headline}
        />
        {offer ? null : spot?.pace}
      </div>
      <div className="stage-board" ref={board} style={fit?.board ? { width: `${String(fit.board)}px` } : undefined}>
        <Board
          {...shown}
          label="Question board"
          highlightPeers={false}
          highlightSame={false}
          onPress={tap}
          overlay={tie ? null : drawn}
          behind={tie ? drawn : null}
        />
      </div>
      <div className={`teach-foot ask-foot ask-foot-${kind}`} ref={foot}>
        {/* a warm-up's Skip has the corner, so the help stands under the answers */}
        {under}
        {skip && !spot && !room && kind !== 'tap' && kind !== 'pad' && !over ? (
          <Button variant="quiet" disabled={!open} {...keyAttr('hint')} onClick={help.onClick}>
            {help.label}
          </Button>
        ) : null}
        {room && !known ? <RoundAnswers questions={room.questions} /> : null}
      </div>
    </Stage>
  );
}

/** Everything the round's questions are answered with, once, unseen, to find the tallest. */
function RoundAnswers({ questions }: { questions: readonly Question[] }) {
  const kinds = new Set(questions.map(kindOf));
  const pads = questions.find((q) => kindOf(q) === 'pad');
  const nothing = () => undefined;
  return (
    <div className="ask-foot-probe" aria-hidden="true" inert>
      {questions
        .filter((q) => kindOf(q) === 'choices')
        .map((q, k) => (
          // the tiles of every skill are as tall as each other: any four
          <div key={k} className="teach-foot ask-foot ask-foot-choices" data-tight="">
            <Choices
              task={q.kind === 'order' ? { ...q, skills: [S.SCAN, S.NOTES, S.ELIM, S.NAKED_SUBSET] } : q}
              disabled
              onPick={nothing}
              end={null}
            />
          </div>
        ))}
      {pads ? (
        <div className="teach-foot ask-foot ask-foot-pad">
          <AskPad task={pads} onDigit={nothing} tenth={<button type="button" className="ask-go" disabled />} />
        </div>
      ) : null}
      {kinds.has('tap') || kinds.has('yesno') ? (
        <div className="teach-foot ask-foot ask-foot-row">
          <div className="ask-row">
            <Button disabled>Check</Button>
          </div>
        </div>
      ) : null}
    </div>
  );
}

/** After a wrong answer in Spot, the squares it showed as wrong are let go with the next tap; if it couldn't say which,
 *  a new square starts the answer again. */
function afterMiss(q: Question, i: number): Question {
  const wrong = wrongWhy(q).show.wrong ?? [];
  if (wrong.length) return { ...q, sel: new Set([...q.sel].filter((k) => !wrong.includes(k) || k === i)) };
  return q.sel.has(i) ? q : { ...q, sel: new Set() };
}

/** 1 to 9 press the pad's keys, wherever the focus is. */
function useDigitKeys(press: (d: number) => void) {
  const now = useRef(press);
  useLayoutEffect(() => {
    now.current = press;
  });
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || !/^[1-9]$/.test(e.key)) return;
      if (e.target instanceof HTMLElement && e.target.closest('input, textarea, select')) return;
      if (document.querySelector('[role="dialog"][aria-modal="true"]')) return;
      now.current(Number(e.key));
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
    };
  }, []);
}

/** The answer pad: 1 to 9, and the button in the tenth place. */
function AskPad({ task, onDigit, tenth }: { task: Question; onDigit: (d: number) => void; tenth: ReactNode }) {
  const { kind, x, cell } = task;
  const over = isOver(task);
  let on: ReadonlySet<number> = new Set();
  let can: ReadonlySet<number> | null = null;
  let say = '';
  if (kind === 'place') {
    if (task.digit) on = new Set([task.digit]);
    if (over && x.move?.put) on = new Set([x.move.put[1]]);
    if (cell < 0 && !over) can = new Set();
  } else if (kind === 'cut') {
    const ns = cell >= 0 ? values(x.m?.[cell] ?? 0) : [];
    can = over ? new Set() : new Set(ns);
    on = over ? new Set() : new Set(ns.filter((d) => task.cuts.has(`${String(cell)}:${String(d)}`)));
    say = 'Erase ';
  } else {
    on = over
      ? new Set(kind === 'notes' ? x.notes : [])
      : ((kind === 'notes' ? task.notes : task.notesBy?.[cell]) ?? on);
    if (over && kind === 'notesMulti') can = new Set();
    say = x.t === S.CENTER ? 'Center note ' : 'Note ';
  }
  return (
    <NumberPad
      noErase
      say={say}
      label={kind === 'cut' ? 'Notes to erase' : kind === 'place' ? 'Number keys' : 'Notes'}
      className={kind === 'cut' ? 'ask-pad ask-pad-cut' : 'ask-pad'}
      on={on}
      enabled={can}
      inert={over}
      onDigit={onDigit}
      onErase={() => undefined}
      tenth={tenth}
    />
  );
}

/** The answers you pick from. A wrong one gets the small x and can't be picked again; the right one turns green and
 *  grows over the others, with the way on under it. */
function Choices({
  task,
  disabled,
  onPick,
  end,
}: {
  task: Question;
  disabled: boolean;
  onPick: (q: Question) => void;
  end: ReactNode;
}) {
  const skills = task.kind === 'order';
  const answer = task.x.answer ?? task.x.move?.t;
  const list: { key: string; label: string; t?: Technique; right: boolean; out: boolean; pick: () => Question }[] =
    skills
      ? (task.skills ?? []).map((t) => ({
          key: String(t),
          t,
          label: T[t]?.name ?? '',
          right: t === answer,
          out: !!task.tried?.includes(t),
          pick: () => chooseTechnique(task, t),
        }))
      : explainShown(task).map((k) => ({
          key: String(k),
          label: task.opts?.all[k]?.text ?? '',
          right: !!task.opts?.all[k]?.right,
          out: !!task.missed?.includes(k),
          pick: () => chooseOption(task, k),
        }));
  return (
    <div
      className={'ask-choices' + (skills ? ' is-skills' : '') + (end ? ' is-over' : '')}
      role="group"
      aria-label="Answers"
    >
      {list.map(({ key, label, t, right, out, pick }) =>
        end && !right ? null : (
          <button
            key={key}
            type="button"
            className={'ask-choice' + (end ? ' is-right' : out ? ' is-out' : '')}
            style={
              t === undefined || end || out
                ? undefined
                : ({
                    '--bg': `var(--d${String(levelOf(t) + 1)})`,
                    '--fg': `var(--d${String(levelOf(t) + 1)}i)`,
                  } as CSSProperties)
            }
            disabled={disabled || out || !!end}
            onClick={() => {
              onPick(pick());
            }}
          >
            {t === undefined ? null : <SkillPic t={t} />}
            <span className="ask-choice-text">{label}</span>
            {out && !end ? (
              <>
                <i className="ask-choice-x" aria-hidden="true" />
                <span className="sr-only">, not this one</span>
              </>
            ) : null}
            <HapticTick disabled={disabled || out || !!end} />
          </button>
        ),
      )}
      {end}
    </div>
  );
}
