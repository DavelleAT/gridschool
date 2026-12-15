// One lesson question (D-screens "practice"): where you are, the question in the engine's words, the board, what
// the question needs to answer it (the number keys, the choices), the hint line with the next rung's button
// (Hint, Where?, Show me, then Do it), and the bar: Back and Check (No and Yes for a yes-or-no question).
// Once answered, the answer panel rises over the bottom: mint "Right!", tang "Not quite" (Hint, Try again) or
// "Here it is". Used by the warm-up, Practice rounds, Spot practice and Keep sharp; the screen owns the question
// and saves it.
import { plainWhy } from './model';
import { useEffect, useLayoutEffect, useRef, type ReactNode, type RefObject } from 'react';
import {
  boardView,
  hintRungs,
  hintText,
  logicOrder,
  movesFor,
  notesMultiTarget,
  ORDER_SECTIONS,
  promptFor,
  setDigit,
  setQuestionCell,
  skillName,
  spotTaps,
  toggleCut,
  toggleNote,
  toggleSel,
  chooseOption,
  chooseTechnique,
  values,
  S,
  type Question,
  chooseYesNo,
} from '../../engine';
import { Announce, clearAnnounce } from '../../ui/announce';
import { AnswerPanel, HintRow, type PanelAction } from '../../ui/AnswerPanel';
import { Button } from '../../ui/Button';
import { IconButton } from '../../ui/IconButton';
import { HapticTick } from '../../ui/HapticTick';
import { IconBack, IconCheck, IconClose } from '../../ui/icons';
import { NumberPad } from '../../ui/board/NumberPad';
import { LessonBoard } from './lessonBoard';

const RUNG_WORDS: Record<string, string> = { look: 'Hint', area: 'Where?', one: 'Show me' };

export interface QuestionViewProps {
  task: Question;
  /** "Practice, 3 of 6" */
  where: string;
  /** Looking back at an answered question: no input, no hints. */
  viewing?: boolean;
  readOnly?: boolean;
  onChange: (task: Question) => void;
  onCheck: (task: Question) => void;
  onHint: () => void;
  onReveal: () => void;
  /** Spot practice gives no hints: Skip in their place. */
  onSkip?: () => void;
  /** The panel's buttons once the question is answered (Next, Try another…). */
  done: readonly PanelAction[];
  back: { label: string; disabled: boolean; onClick: () => void };
  /** Under the question (Spot practice's streak). */
  extra?: ReactNode;
  /** A line above the question (Skip warm-up). */
  top?: ReactNode;
  /** Beside the question (Spot practice's timer ring). */
  side?: ReactNode;
  /** Under the question's words (Spot practice's best time). */
  under?: ReactNode;
  /** More in the answer panel, under its words (Spot practice's streak note, a level up). */
  panelExtra?: ReactNode;
}

function panelTitle(task: Question) {
  const fb = task.fb;
  if (!fb) return '';
  if (fb.ok) {
    const rest = fb.title.replace(/^Right[.!]?\s*/, '');
    return 'Right!' + (rest ? ' ' + rest : '');
  }
  return task.state === 'shown' ? 'Here it is' : 'Not quite';
}

export function QuestionView(props: QuestionViewProps) {
  const { task, viewing = false, readOnly = false, onChange } = props;
  const v = boardView(task);
  const p = promptFor(task);
  const open = task.state === 'open' && !viewing && !readOnly;
  const yesNo = task.kind === 'spot' && !spotTaps(task.x.t);
  const missed = task.state === 'open' && task.fb?.ok === false;
  const answered = task.state !== 'open';
  const panelUp = !!task.fb && (answered || missed);

  // each question mounts fresh (keyed): the previous one's spoken lines leave the live region (fix T15)
  useEffect(() => {
    clearAnnounce();
  }, []);

  const tap = (i: number) => {
    if (!open) return;
    if (task.kind === 'find' || task.kind === 'spot') onChange(toggleSel(task, i));
    else onChange(setQuestionCell(task, i));
  };

  // the hint line: the hint so far, and the next rung (Answer once they're used up)
  const rungs = hintRungs(task);
  const hintNext = task.hint < rungs.length ? (RUNG_WORDS[rungs[task.hint] ?? ''] ?? 'Hint') : 'Do it';

  let panel: ReactNode = null;
  if (panelUp && task.fb) {
    const fb = task.fb;
    const close = !fb.ok && task.state !== 'shown' && /^Close/.test(fb.title) ? fb.title + ' ' : '';
    const text = close + (fb.text ?? '');
    const actions: PanelAction[] = missed
      ? [
          ...(props.onSkip
            ? [{ label: 'Skip', variant: 'white' as const, onClick: props.onSkip }]
            : [
                {
                  label: hintNext,
                  variant: 'white' as const,
                  onClick: task.hint < rungs.length ? props.onHint : props.onReveal,
                  shortcut: 'hint' as const,
                },
              ]),
          {
            label: 'Try again',
            variant: 'ink',
            shortcut: 'dismiss',
            onClick: () => {
              onChange({ ...task, fb: null });
            },
          },
        ]
      : [...props.done];
    panel = (
      <AnswerPanel
        placement="inline"
        autoFocus
        key={`${task.x.id}${task.state}${String(task.tries)}`}
        tone={task.state === 'shown' ? 'shown' : fb.ok ? 'right' : 'wrong'}
        title={panelTitle(task)}
        {...(task.state === 'shown' ? { pose: 'pointing' as const } : {})}
        actions={actions}
      >
        {text ? <p>{text}</p> : null}
        {props.panelExtra}
      </AnswerPanel>
    );
  }

  const title = task.kind === 'explain' ? p.title : p.text;
  const fit = useFitBoard(task.hint, panelUp, task.issue, viewing);
  useFocusBack(fit, panelUp, open);
  return (
    <div className={'q-screen' + (panelUp ? ' has-panel' : '')}>
      <div className={'q-ask' + (props.side ? ' has-side' : '')}>
        {props.side}
        <div className="q-ask-main">
          <div className="q-ask-top">
            {props.where ? <p className="lesson-micro">{props.where}</p> : null}
            {props.top}
          </div>
          <h2 className="q-title">{title}</h2>
          {task.how && p.how ? <p className="q-how">{p.how}</p> : null}
          {props.under}
        </div>
      </div>
      {props.extra}
      <div className="lesson-board-wrap" ref={fit}>
        <LessonBoard view={v} label="Question board" {...(open ? { onSelect: tap } : {})} />
      </div>
      {/* while the answer sheet is up it takes the keys', hint's and bar's place, so the board stays whole; the
          choices stay, with their reasons */}
      {task.kind === 'explain' || task.kind === 'order' ? (
        open ? (
          <QuestionInput task={task} onChange={onChange} />
        ) : (
          <ChoicesAfter task={task} />
        )
      ) : open && !panelUp ? (
        <QuestionInput task={task} onChange={onChange} />
      ) : null}
      {open && !panelUp && !props.onSkip ? (
        <HintRow
          {...(task.hint > 0 ? { text: hintText(task) } : {})}
          // no hint rungs here: the button gives the answer, and the line says so (C6)
          {...(rungs.length ? {} : { rest: 'Stuck? Do it fills in the answer.' })}
          next={hintNext}
          // Do it with nothing to fill (every note already right) isn't offered: it would only void the player's own
          // box (Codex #5)
          {...(task.hint < rungs.length
            ? { onNext: props.onHint }
            : task.kind === 'notesMulti' && notesMultiTarget(task) < 0
              ? {}
              : { onNext: props.onReveal })}
        />
      ) : null}
      {panel}
      {panelUp ? null : (
        <div className="q-bar" role="group" aria-label="Question controls">
          <IconButton label={props.back.label} disabled={props.back.disabled} onClick={props.back.onClick}>
            <IconBack />
          </IconButton>
          {open && task.issue ? (
            // in the bar, next to Check, so the note never pushes the hint line under the bar (re-check N3)
            <p className="q-issue">
              {task.issue}
              <Announce text={task.issue} />
            </p>
          ) : null}
          {open && props.onSkip ? (
            <Button variant="white" block={false} className="q-bar-skip" onClick={props.onSkip}>
              Skip
            </Button>
          ) : null}
          {open ? (
            yesNo ? (
              <>
                <Button
                  variant="white"
                  haptic
                  onClick={() => {
                    props.onCheck(chooseYesNo(task, false));
                  }}
                >
                  No
                </Button>
                {/* two equal buttons, so neither one's look hints the answer (D6) */}
                <Button
                  variant="white"
                  haptic
                  onClick={() => {
                    props.onCheck(chooseYesNo(task, true));
                  }}
                >
                  Yes
                </Button>
              </>
            ) : (
              <Button
                haptic
                onClick={() => {
                  props.onCheck(task);
                }}
              >
                Check
              </Button>
            )
          ) : null}
        </div>
      )}
    </div>
  );
}

/** What a question needs to answer it, under the board: keys, the erase sheet, the choices. */
function QuestionInput({ task, onChange }: { task: Question; onChange: (t: Question) => void }) {
  const { kind, x } = task;
  if (kind === 'place') {
    const ready = task.cell >= 0;
    return (
      <div className="q-keys">
        <p className="q-keys-label">{ready ? 'Choose the number for the selected square' : 'Tap a square first'}</p>
        <NumberPad
          on={new Set(task.digit ? [task.digit] : [])}
          enabled={ready ? null : new Set()}
          showCounts={false}
          eraseDisabled={!ready || !task.digit}
          onDigit={(d) => {
            onChange(setDigit(task, d));
          }}
          onErase={() => {
            onChange(setDigit(task, 0));
          }}
        />
      </div>
    );
  }
  if (kind === 'notes' || kind === 'notesMulti') {
    const on = kind === 'notes' ? task.notes : task.notesBy?.[task.cell];
    const center = x.t === S.CENTER && kind === 'notes';
    return (
      <div className="q-keys">
        <p className="q-keys-label">
          {kind === 'notesMulti'
            ? task.cell >= 0
              ? 'Notes for the selected square'
              : 'Tap a square first'
            : center
              ? 'Center marks for the marked square'
              : 'Notes for the marked square'}
        </p>
        <NumberPad
          notesMode
          noErase
          showCounts={false}
          label={center ? 'Center marks' : 'Notes'}
          on={on ?? new Set()}
          enabled={on ? null : new Set()}
          onDigit={(d) => {
            onChange(toggleNote(task, d));
          }}
          onErase={() => undefined}
        />
      </div>
    );
  }
  if (kind === 'cut') {
    const i = task.cell;
    const ns = i >= 0 && x.m ? values(x.m[i] ?? 0) : [];
    if (!ns.length) return <p className="q-keys-label q-erase-empty">Tap a square that has notes.</p>;
    const on = new Set(ns.filter((d) => task.cuts.has(`${i}:${d}`)));
    return (
      <div className="q-keys q-erase" role="group" aria-label="Erase notes">
        <p className="q-keys-label">
          <b>Erase from this square</b>
          <span>{task.cuts.size} marked in total</span>
        </p>
        <NumberPad
          noErase
          showCounts={false}
          label="Notes in this square"
          on={on}
          enabled={new Set(ns)}
          onDigit={(d) => {
            onChange(toggleCut(task, d));
          }}
          onErase={() => undefined}
        />
      </div>
    );
  }
  if (kind === 'explain' || kind === 'order') return <Choices task={task} onChange={onChange} />;
  return null;
}

/** The choices stay on screen once answered, with the right one ticked and a wrong pick crossed. */
function ChoicesAfter({ task }: { task: Question }) {
  return task.kind === 'explain' || task.kind === 'order' ? <Choices task={task} onChange={null} /> : null;
}

function Choices({ task, onChange }: { task: Question; onChange: ((t: Question) => void) | null }) {
  const locked = task.state !== 'open' || !onChange;
  const missed = task.fb?.ok === false;
  const mark = (right: boolean, wrong: boolean) => (
    <span className="q-choice-mark" aria-hidden="true">
      {right ? <IconCheck /> : wrong ? <IconClose /> : null}
    </span>
  );
  const said = (right: boolean, wrong: boolean) =>
    right ? <span className="sr-only"> (correct)</span> : wrong ? <span className="sr-only"> (incorrect)</span> : null;
  if (task.kind === 'explain') {
    return (
      <div className="q-choices" role="radiogroup" aria-label="Choose a reason">
        {(task.opts?.all ?? []).map((o, k) => {
          const on = task.choice === k;
          const right = locked && !!o.right && task.state !== 'open';
          const wrong = on && !right && (locked || missed);
          return (
            <button
              key={o.text}
              type="button"
              role="radio"
              aria-checked={on}
              disabled={locked}
              className={'q-choice' + (on ? ' is-on' : '') + (right ? ' is-right' : wrong ? ' is-wrong' : '')}
              onClick={() => onChange?.(chooseOption(task, k))}
            >
              {mark(right, wrong)}
              <span>
                {o.text}
                {said(right, wrong)}
                {/* each reason already picked wrong says why on its own row; once the question is over, every wrong
                    one does (R3, review2 #6) */}
                {!o.right && o.why && (task.state === 'shown' || task.state === 'wrong' || task.missed?.includes(k)) ? (
                  <small className="q-choice-why">{plainWhy(o.why)}</small>
                ) : null}
              </span>
              <HapticTick disabled={locked} />
            </button>
          );
        })}
      </div>
    );
  }
  const m = task.x.m;
  const live = locked && m ? logicOrder.filter((k) => movesFor(task.x.b, m, k).length) : [];
  return (
    <div className="q-choices q-tech" role="radiogroup" aria-label="Choose a skill">
      {ORDER_SECTIONS.slice(0, task.sections ?? ORDER_SECTIONS.length).map(([name, ks]) => (
        <div key={name} className="q-tech-group">
          <p className="q-tech-head">{name}</p>
          {ks.map((k) => {
            const on = task.pick === k;
            const right = locked && task.state !== 'open' && live.includes(k);
            const wrong = on && !right && (locked || missed);
            return (
              <button
                key={k}
                type="button"
                role="radio"
                aria-checked={on}
                disabled={locked}
                className={'q-choice' + (on ? ' is-on' : '') + (right ? ' is-right' : wrong ? ' is-wrong' : '')}
                onClick={() => onChange?.(chooseTechnique(task, k))}
              >
                {mark(right, wrong)}
                <span>
                  {skillName(k, 'family')}
                  {said(right, wrong)}
                </span>
                <HapticTick disabled={locked} />
              </button>
            );
          })}
        </div>
      ))}
    </div>
  );
}

/** Upright phones (design review B3): the board gets the height the header, question, answers, hint line and Check
 * (or the answer sheet, which takes their place) leave, between 72% and 100% of the width, so they all fit. Measured as the question opens, when a hint is taken
 * and on a resize, as the answer sheet comes and goes, and held otherwise. A sheet that still doesn't fit is scrolled into view, never
 * past the board's top under the header. When even the
 * smallest board leaves too little room (a short phone), the board's wrap is marked data-over: the bar then sits under
 * the keys instead of over them (Bob's 12/9 addendum), and the page scrolls to it. */
const FIT = '(max-width: 899px) and (min-height: 501px)';
export const FIT_MIN = 0.72;
const FIT_MIN_BARE = 0.6;
/** The sheet closed on an open question (Try again): focus goes back to where the answer is made, the selected
 *  square or the board's one stop, else the first key or choice, never the page itself (Codex C10). */
function useFocusBack(fit: RefObject<HTMLDivElement | null>, panelUp: boolean, open: boolean) {
  const was = useRef(panelUp);
  useEffect(() => {
    const closed = was.current && !panelUp;
    was.current = panelUp;
    if (!closed || !open) return;
    const screen = fit.current?.closest('.q-screen');
    const to =
      screen?.querySelector<HTMLElement>('.board-cell.is-sel') ??
      screen?.querySelector<HTMLElement>('.board-cell[tabindex="0"]') ??
      screen?.querySelector<HTMLElement>('.q-keys button:not(:disabled), .q-choices [role="radio"]');
    to?.focus({ preventScroll: true });
  }, [fit, panelUp, open]);
}

function useFitBoard(hint: number, panelUp: boolean, issue: string | undefined, viewing: boolean) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const wrap = ref.current;
    const screen = wrap?.closest<HTMLElement>('.q-screen');
    if (!wrap || !screen) return;
    const size = () => {
      wrap.style.removeProperty('--q-board');
      delete wrap.dataset.over;
      // measured without the stretch that pins the actions to the bottom
      const page = screen.closest<HTMLElement>('.lesson-page');
      if (page) page.dataset.measure = '';
      if (!window.matchMedia(FIT).matches) {
        delete page?.dataset.measure;
        return;
      }
      const pad = parseFloat(getComputedStyle(screen).paddingBottom) || 0;
      const others = document.documentElement.scrollHeight - wrap.offsetHeight - pad;
      const w = wrap.clientWidth;
      const room = window.innerHeight - others;
      // the smallest phones (568 tall): a board with no notes may shrink to 60% of the column, and one with notes a
      // few px under 72%, when that puts Check on screen (Codex C8)
      const small = window.innerHeight <= 600;
      const notes = !!wrap.querySelector('.board-notes');
      let floor = small ? w * (notes ? FIT_MIN : FIT_MIN_BARE) - (notes ? 8 : 0) : w * FIT_MIN;
      if (room < floor) {
        wrap.dataset.over = '';
        // it scrolls to Check anyway (a short phone), so the board keeps 72% of the window's width, where its notes
        // can still be read (re-check N6)
        floor = Math.min(w, Math.max(w * FIT_MIN, window.innerWidth * FIT_MIN));
      }
      const px = Math.floor(Math.max(floor, Math.min(w, room)));
      wrap.style.setProperty('--q-board', `${String(px)}px`);
      delete page?.dataset.measure;
    };
    size();
    const sheet = panelUp ? screen.querySelector('.ui-panel') : null;
    if (viewing) {
      // looking back at an answer: from the top, so the question reads whole above its board (Codex C23)
      window.scrollTo(0, 0);
    } else if (sheet) {
      const header = document.querySelector('.lesson-head')?.getBoundingClientRect().bottom ?? 0;
      const below = sheet.getBoundingClientRect().bottom + 8 - window.innerHeight;
      const spare = wrap.getBoundingClientRect().top - Math.max(0, header);
      // down to the sheet's buttons, but never past the board's top; a board already scrolled under the header
      // (on the way to Check) comes back
      const by = Math.min(Math.max(below, 0), spare);
      if (by) window.scrollBy(0, by);
    }
    window.addEventListener('resize', size);
    return () => {
      window.removeEventListener('resize', size);
    };
  }, [hint, panelUp, issue, viewing]);
  return ref;
}
