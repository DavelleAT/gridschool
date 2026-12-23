// One lesson question (D-screens "practice"): where you are, the question in the engine's words, the board, what
// the question needs to answer it (the number keys, the choices), the hint line with the next rung's button
// (Hint, Where?, Show me, then Do it), and the bar: Back and Check (No and Yes for a yes-or-no question).
// Once answered, the answer panel rises over the bottom: mint "Right!", tang "Not quite" (Hint, Try again) or
// "Here it is". Used by the warm-up, Practice rounds, Spot practice and Keep sharp; the screen owns the question
// and saves it.
import { plainWhy } from './model';
import { motionOn } from '../../ui/motion';
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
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
import { IconBack, IconCheck, IconChevron, IconClose } from '../../ui/icons';
import { NumberPad } from '../../ui/board/NumberPad';
import { LessonBoard } from './lessonBoard';

const RUNG_WORDS: Record<string, string> = { look: 'Hint', area: 'Where?', one: 'Show me' };

export interface QuestionViewProps {
  task: Question;
  /** "Practice, 3 of 6" */
  where?: string;
  /** Looking back at an answered question: no input, no hints. */
  viewing?: boolean;
  readOnly?: boolean;
  onChange: (task: Question) => void;
  onCheck: (task: Question) => void;
  onHint: () => void;
  onReveal: () => void;
  /** Spot practice gives no hints: Skip in their place. */
  onSkip?: () => void;
  /** The panel's buttons once the question is answered (Next, One more like this…). */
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
  /** The hint line's resting words in place of "Stuck? Try a hint." (a round's rule, on its first question), so the
   *  rule takes no room of its own above the board (C18, D8). */
  rest?: string;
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
  // Check with nothing to check: the note goes where the instruction was, so the board and the buttons keep still (B8)
  const hintRow = open && !panelUp && !props.onSkip;
  const issue = open && task.issue ? task.issue : '';
  const keysLabel = !panelUp && ['place', 'notes', 'notesMulti', 'cut'].includes(task.kind);
  const issueAt = !issue ? null : task.how && p.how ? 'how' : keysLabel ? 'keys' : hintRow ? 'hint' : 'ask';
  const [fit, below] = useFitBoard(task.hint, viewing, panelUp);
  useFocusBack(fit, panelUp, open);
  // Check with nothing to check: the note is seen wherever it went, even under the pinned bar or board on a short
  // phone; the page scrolls just enough (Codex R3 #3). Each Check is a new task, so a second tap shows it again
  useEffect(() => {
    if (!issue) return;
    const note = fit.current?.closest('.q-screen')?.querySelector('.q-issue');
    const row = note?.closest('.ui-hint, .q-keys-label, .q-title, .q-how') ?? note;
    row?.scrollIntoView({ block: 'nearest', behavior: motionOn() ? 'smooth' : 'auto' });
  }, [fit, issue, task]);
  return (
    <div className={'q-screen' + (panelUp ? ' has-panel' : '')}>
      <div className={'q-ask' + (props.side ? ' has-side' : '')}>
        {props.side}
        <div className="q-ask-main">
          <div className="q-ask-top">
            {props.where ? <p className="lesson-micro">{props.where}</p> : null}
            {props.top}
          </div>
          {/* "do this first" takes the instruction's place (B8): the how line's, the keys' label's, the hint line's, or
              (Spot practice once its how line has gone) the question's own words, until the next tap */}
          <h2 className={'q-title' + (issueAt === 'ask' ? ' q-swap' : '')}>
            <Swapped was={title} now={issueAt === 'ask' ? issue : ''} />
          </h2>
          {task.how && p.how ? (
            <p className={'q-how' + (issueAt === 'how' ? ' q-swap' : '')}>
              <Swapped was={p.how} now={issueAt === 'how' ? issue : ''} />
            </p>
          ) : null}
          {issue ? <Announce text={issue} /> : null}
          {props.under}
        </div>
      </div>
      {props.extra}
      {/* right: the answer's square turns mint, as the intro's does (D27), not the selection's sun */}
      <div className={'lesson-board-wrap' + (task.state === 'right' ? ' is-right' : '')} ref={fit}>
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
        <QuestionInput task={task} onChange={onChange} issue={issueAt === 'keys' ? issue : ''} />
      ) : null}
      {hintRow ? (
        <HintRow
          {...(task.hint > 0 ? { text: hintText(task) } : {})}
          // no hint rungs here: the button gives the answer, and the line says so (C6)
          {...(props.rest ? { rest: props.rest } : rungs.length ? {} : { rest: 'Stuck? Do it fills in the answer.' })}
          {...(issueAt === 'hint' ? { issue } : {})}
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
          {/* a small phone can't show every reason at once: how many are under Check, and a tap goes to them. For the
              eye only: Tab and a screen reader already go through all of them */}
          {open && below > 0 ? (
            <button
              type="button"
              className="q-more"
              tabIndex={-1}
              aria-hidden="true"
              onClick={() => {
                // the last one just above the bar, so as many of the others as fit show over it
                const screen = fit.current?.closest('.q-screen');
                const last = screen?.querySelector('.q-choices > .q-choice:last-child');
                const bar = screen?.querySelector('.q-bar');
                if (!last || !bar) return;
                const by = last.getBoundingClientRect().bottom - bar.getBoundingClientRect().top + 2;
                window.scrollBy({ top: by, behavior: motionOn() ? 'smooth' : 'auto' });
              }}
            >
              {below} more
              <IconChevron />
            </button>
          ) : null}
          <IconButton label={props.back.label} disabled={props.back.disabled} onClick={props.back.onClick}>
            <IconBack />
          </IconButton>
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

/** Check's "do this first" in an instruction's place (B8): drawn over the instruction, which keeps its room (hidden),
 *  so nothing around it moves. */
function Swapped({ was, now, block = false }: { was: ReactNode; now: string; block?: boolean }) {
  if (!now) return <>{was}</>;
  const Was = block ? 'div' : 'span';
  return (
    <>
      <Was className="q-swap-was" aria-hidden="true">
        {was}
      </Was>
      <span className="q-issue">{now}</span>
    </>
  );
}

/** What a question needs to answer it, under the board: keys, the erase sheet, the choices. */
function QuestionInput({
  task,
  onChange,
  issue = '',
}: {
  task: Question;
  onChange: (t: Question) => void;
  /** Check's "do this first", in the keys' label's place (B8). */
  issue?: string;
}) {
  const { kind, x } = task;
  // the note over the label it replaces, which keeps its room (hidden), so the keys don't move
  const said = (label: ReactNode) =>
    issue ? (
      <div className="q-swap">
        <Swapped was={label} now={issue} block />
      </div>
    ) : (
      label
    );
  if (kind === 'place') {
    const ready = task.cell >= 0;
    return (
      <div className="q-keys">
        {said(
          <p className="q-keys-label">{ready ? 'Choose the number for the selected square' : 'Tap a square first'}</p>,
        )}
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
        {said(
          <p className="q-keys-label">
            {kind === 'notesMulti'
              ? task.cell >= 0
                ? 'Notes for the selected square'
                : 'Tap a square first'
              : center
                ? 'Center marks for the marked square'
                : 'Notes for the marked square'}
          </p>,
        )}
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
    if (!ns.length)
      return (
        <p className={'q-keys-label q-erase-empty' + (issue ? ' q-issue' : '')}>
          {issue || 'Tap a square that has notes.'}
        </p>
      );
    const on = new Set(ns.filter((d) => task.cuts.has(`${i}:${d}`)));
    return (
      <div className="q-keys q-erase" role="group" aria-label="Erase notes">
        {said(
          <p className="q-keys-label">
            {/* tapping picks a note; Check erases them (C22: "Erase… marked" named neither) */}
            <b>Pick notes to erase</b>
            <span>{task.cuts.size} picked</span>
          </p>,
        )}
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
  // the "Not quite" sheet is up, saying why the pick is wrong
  const sheet = missed && task.state === 'open';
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
                    one does (R3, review2 #6). Not the one just picked while the sheet says it (C33: once, not twice) */}
                {!o.right &&
                o.why &&
                !(sheet && k === task.choice) &&
                (task.state === 'shown' || task.state === 'wrong' || task.missed?.includes(k)) ? (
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
 * leave, between 72% and 100% of the width, so they all fit. Measured as the question opens, when a hint is taken and on
 * a resize, and held otherwise: the answer sheet covers the bottom, pinned there, and the board keeps its size (D8);
 * nothing scrolls when an answer is checked (D11). Check is pinned to the bottom of the window (B6). When even the
 * smallest board leaves too little room (a short phone), the board's wrap is marked data-over: the board then stays
 * pinned under the header and what's under it scrolls between the board and Check, so the board and Check never move
 * or leave the screen (B6). While anything is still below Check, the q-screen is marked data-more; the second value
 * is how many reasons (a why question's choices) are. */
const FIT = '(max-width: 899px) and (min-height: 501px)';
const FIT_MIN = 0.72;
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

function useFitBoard(hint: number, viewing: boolean, panelUp: boolean) {
  const ref = useRef<HTMLDivElement>(null);
  const [below, setBelow] = useState(0);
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
      // one rule (Codex R3 #6): the board takes the room, down to 72% of the column. Check is pinned on screen
      // anyway (B6), so a smaller board would buy nothing
      let floor = w * FIT_MIN;
      if (room < floor) {
        // the rest scrolls under the pinned board, just below the header
        wrap.dataset.over = '';
        const head = document.querySelector<HTMLElement>('.lesson-head');
        wrap.style.setProperty('--q-stick', `${String(head?.offsetHeight ?? 0)}px`);
        // it scrolls anyway, so the board keeps 72% of the window's width, as before R3 (re-check N6, owner OK)
        floor = Math.max(floor, window.innerWidth * FIT_MIN);
      }
      floor = Math.min(w, floor);
      const px = Math.floor(Math.max(floor, Math.min(w, room)));
      wrap.style.setProperty('--q-board', `${String(px)}px`);
      delete page?.dataset.measure;
    };
    size();
    // looking back at an answer: from the top, so the question reads whole above its board (Codex C23)
    if (viewing) window.scrollTo(0, 0);
    const root = document.documentElement;
    // what a focused answer (Tab) or a revealed note must scroll clear of: the pinned header and board above, the
    // pinned bar below (Codex R3 #4). 8px more below, so a focus ring shows whole; none above, where 8px more would
    // take the board off its pin (it would slide a little)
    const pads = () => {
      const pinned = (el: Element | null | undefined) => !!el && getComputedStyle(el).position === 'sticky';
      const head = document.querySelector<HTMLElement>('.lesson-head');
      const bar = screen.querySelector<HTMLElement>(':scope > .q-bar, :scope > .ui-panel');
      let top = pinned(head) ? (head?.offsetHeight ?? 0) : 0;
      if ('over' in wrap.dataset && pinned(wrap) && window.matchMedia(FIT).matches) top += wrap.offsetHeight;
      const bottom = pinned(bar) ? (bar?.offsetHeight ?? 0) : 0;
      root.style.scrollPaddingTop = `${String(top)}px`;
      root.style.scrollPaddingBottom = `${String(bottom + 8)}px`;
    };
    const more = () => {
      const left = document.documentElement.scrollHeight - window.scrollY - window.innerHeight;
      screen.toggleAttribute('data-more', left > 1);
      // the reasons Check still covers, whole or in part, counted on the bar (Codex R7b #4)
      const bar = screen.querySelector<HTMLElement>(':scope > .q-bar');
      const edge = bar && getComputedStyle(bar).position === 'sticky' ? bar.getBoundingClientRect().top : Infinity;
      const reasons = [...screen.querySelectorAll('.q-choices:not(.q-tech) > .q-choice')];
      setBelow(reasons.filter((c) => c.getBoundingClientRect().bottom > edge + 1).length);
      pads();
    };
    more();
    const grew = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(more);
    grew?.observe(screen);
    const resized = () => {
      size();
      more();
    };
    let active = true;
    if ('fonts' in document && document.fonts.status === 'loading')
      void document.fonts.ready.then(() => {
        if (active) resized();
      });
    window.addEventListener('resize', resized);
    window.addEventListener('scroll', more, { passive: true });
    return () => {
      active = false;
      grew?.disconnect();
      window.removeEventListener('resize', resized);
      window.removeEventListener('scroll', more);
      root.style.removeProperty('scroll-padding-top');
      root.style.removeProperty('scroll-padding-bottom');
    };
  }, [hint, viewing]);
  // the pinned sheet never covers the board: where it would (the smallest phones), the page moves up just that much,
  // never taking the board's top under the header
  useLayoutEffect(() => {
    const wrap = ref.current;
    const sheet = panelUp && !viewing ? wrap?.closest('.q-screen')?.querySelector<HTMLElement>('.ui-panel') : null;
    if (!wrap || !sheet || !window.matchMedia(FIT).matches) return;
    const board = wrap.getBoundingClientRect();
    const header = document.querySelector('.lesson-head')?.getBoundingClientRect().bottom ?? 0;
    // where it sits once risen (pinned to the bottom when it reaches it), whatever its rise animation is doing now
    const over = board.bottom - (window.innerHeight - sheet.offsetHeight);
    // whole pixels, rounded the safe way each side (WebKit dropped the fraction: the sheet sat 1.2px over the board)
    const by = Math.min(Math.ceil(over + 1), Math.floor(board.top - Math.max(0, header)));
    if (over > 0 && by > 0) window.scrollBy(0, by);
  }, [panelUp, viewing]);
  return [ref, below] as const;
}
