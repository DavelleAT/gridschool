// Watch, for a lesson written as steps (engine/steps): the words in the green, the board under them, then Back and Next.
// One step at a time: the buttons, a sideways swipe, or the Left and Right arrow keys. Where you are is saved (its id),
// and reaching the end marks Watch done. In a step with `push`, two numbers can be pushed; the words follow the board.
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  S,
  PART_NAMES,
  boardOf,
  learnDone,
  lessonFor,
  placeInLesson,
  pushed,
  stepLesson,
  type StepLesson,
} from '../../engine';
import { RESTORE_MESSAGES, useSave, useSaveStatus } from '../../save';
import { closeTo } from '../../shell/router';
import { download } from '../../shell/download';
import { useFieldTop } from '../../shell/theme';
import { announce } from '../../ui/announce';
import { Board } from '../../ui/board/Board';
import { drop, shake } from '../../ui/board/boardMotion';
import { Button } from '../../ui/Button';
import { IconButton } from '../../ui/IconButton';
import { IconBack, IconClose } from '../../ui/icons';
import { StepMarkers } from '../../ui/Progress';
import { StageTop } from '../../ui/ScreenHeader';
import { Stage } from '../../ui/stage/Stage';
import { requestTitleFocus, takeTitleFocus } from '../../shell/focus';
import { DownloadError } from '../states/DownloadError';
import { keyAttr } from './lessonKeys';
import type { StageProps } from './Lesson';
import { lessonOf, nameOf } from './model';
import { PushPair } from './PushPair';
import { StepLines } from './StepLines';
import { StepWords } from './StepWords';
import { pushWords, stepView, type PushState } from './stepView';
import { useFitWords } from './useFitWords';
import { useStepping } from './useStepping';
import { useWatchPlace } from './useWatchPlace';
import './LessonPlayer.css';

export default function LessonPlayer(props: StageProps) {
  const { t } = props;
  const saved = useSave((s) => lessonOf(s, t));
  const corner = useSave((s) => learnDone(lessonOf(s, S.CORNER)));
  const center = useSave((s) => learnDone(lessonOf(s, S.CENTER)));
  const [ready, setReady] = useState<{ lesson: StepLesson; at: number } | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useFieldTop();
  useEffect(() => {
    let live = true;
    void download(stepLesson(t)).then(
      (found) => {
        if (!live) return;
        const lesson = lessonFor(found, { corner, center });
        setReady({ lesson, at: placeInLesson(t, lesson, saved) });
      },
      () => {
        if (live) setFailed(true);
      },
    );
    return () => {
      live = false;
    };
    // the saved place is read once, when the lesson opens
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [t, attempt]);

  if (ready) return <Player {...props} {...ready} />;
  return (
    <Stage className="teach">
      <div className="teach-field ui-field">
        <StageTop leading={<Close />} />
        <div className="teach-say">
          <Title name={nameOf(t)} />
          {failed ? (
            <DownloadError
              what="the lesson"
              retry={() => {
                setFailed(false);
                setAttempt((n) => n + 1);
              }}
            />
          ) : (
            <p className="teach-wait" role="status">
              Getting the lesson…
            </p>
          )}
        </div>
      </div>
    </Stage>
  );
}

const Close = () => (
  <IconButton
    label="Close the lesson"
    onClick={() => {
      closeTo('learn');
    }}
  >
    <IconClose />
  </IconButton>
);

/** The screen's title is the lesson's name: read out when it opens, not drawn (each step's own name is). When the lesson
 *  arrives, its title takes over the focus from the one that was waiting. */
function Title({ name }: { name: string }) {
  const title = useRef<HTMLHeadingElement>(null);
  useEffect(takeTitleFocus, []);
  useLayoutEffect(() => {
    const el = title.current;
    return () => {
      if (el && document.activeElement === el) requestTitleFocus();
    };
  }, []);
  return (
    <h1 id="screen-title" className="sr-only" tabIndex={-1} ref={title}>
      {name}
    </h1>
  );
}

/** Another tab has the lesson: this one can still be read, but it doesn't save. */
function OtherTab() {
  const { writer, takeOver } = useSaveStatus();
  if (writer !== 'elsewhere') return null;
  return (
    <div className="teach-other-tab">
      <p role="status">{RESTORE_MESSAGES.otherTab}</p>
      <Button variant="line" size="sm" onClick={takeOver}>
        Use this tab
      </Button>
    </div>
  );
}

function Player({ t, go, readOnly, lesson, at: first }: StageProps & { lesson: StepLesson; at: number }) {
  const { steps } = lesson;
  const [at, setAt] = useState(first);
  const [push, setPush] = useState<PushState>(() => ({ way: steps[first]?.push?.way ?? 1, held: 0 }));
  const remember = useWatchPlace(t, readOnly);
  const { fit, say, probe, board } = useFitWords();
  const next = useRef<HTMLButtonElement>(null);
  const step = steps[at] ?? steps[0];

  const show = (to: number, held?: PushState) => {
    const k = Math.max(0, Math.min(steps.length - 1, to));
    const s = steps[k];
    if (!s) return;
    if (held) setPush(held);
    // the numbers stay where they were pushed, unless the step is about one of the two ways
    else if (s.push) setPush(step?.push ? { ...push, way: s.push.way ?? push.way } : { way: s.push.way ?? 1, held: 0 });
    if (k === at) return;
    // Back leaves on the first step: whoever pressed it goes on from Next
    if (k === 0 && document.activeElement?.closest('.teach-back')) next.current?.focus();
    setAt(k);
    remember(s.id, k, k === steps.length - 1);
  };
  const swipe = useStepping((by) => {
    show(at + by);
  });

  // a number falls in, and numbers that break a rule shake, when their step opens
  useEffect(() => {
    const square = (i: number) => board.current?.querySelector(`.board-cell[data-i="${String(i)}"]`);
    if (step?.drop !== undefined && !step.push) drop(square(step.drop));
    for (const i of Object.keys(step?.bad ?? {})) shake(square(Number(i)));
  }, [step, board]);

  if (!step) return null;
  const last = at === steps.length - 1;
  const { n } = boardOf(lesson, step);
  const view = stepView(lesson, step, push);
  const lines = step.lines ? <StepLines lines={step.lines} tie={step.tie} /> : null;

  const onPush = (to: PushState) => {
    const { push: p } = step;
    if (!p) return;
    // a step about one way turns to the step whose words match the board
    const other = p.way !== undefined && p.way !== to.way ? steps.findIndex((s) => s.push?.way === to.way) : at;
    show(other, to);
    if (p.way === undefined && to.way !== push.way) announce(pushWords(p, n, to));
  };
  const onPress = (i: number) => {
    if (step.push) {
      const k = pushed(step.push, push.way, push.held).to.indexOf(i);
      if (k >= 0) onPush({ way: push.way ? 0 : 1, held: k as 0 | 1 });
    } else if (step.tap === i) show(at + 1);
    else if (step.tap !== undefined) shake(board.current?.querySelector(`.board-cell[data-i="${String(i)}"]`));
  };

  const count = `Step ${String(at + 1)} of ${String(steps.length)}`;
  return (
    <Stage className="teach">
      <div className="teach-field ui-field" {...swipe}>
        <StageTop leading={<Close />}>
          <StepMarkers
            steps={steps.map((_, k) => (k < at ? 'done' : k === at ? 'now' : 'later'))}
            parts={steps.flatMap((s, k) => (k && s.part !== steps[k - 1]?.part ? [k] : []))}
            label={count}
          />
        </StageTop>
        <OtherTab />
        <div className={'teach-say' + (fit?.scroll ? ' is-long' : '')} ref={say}>
          <Title name={nameOf(t)} />
          <div
            className="teach-words"
            aria-live="polite"
            style={fit ? { fontSize: `${String(fit.size)}px`, minHeight: `${String(fit.tall)}px` } : undefined}
          >
            <span className="sr-only">{`${count}, ${PART_NAMES[step.part]}.`}</span>
            <StepWords step={step} />
          </div>
          {fit ? null : (
            <div className="teach-probe" ref={probe} aria-hidden="true">
              {steps.map((s) => (
                <div key={s.id} className="teach-words">
                  <StepWords step={s} />
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
      <div
        className="stage-board"
        ref={board}
        style={fit?.board ? { width: `${String(fit.board)}px` } : undefined}
        {...swipe}
      >
        <Board
          {...view}
          label={`${nameOf(t)} board`}
          highlightPeers={false}
          highlightSame={false}
          onPress={onPress}
          overlay={step.tie ? null : lines}
          behind={step.tie ? lines : null}
        />
        {step.push ? <PushPair push={step.push} n={n} at={push} onPush={onPush} /> : null}
      </div>
      <div className="teach-foot">
        {at ? (
          <button
            type="button"
            className="teach-back"
            aria-label="Back"
            onClick={() => {
              show(at - 1);
            }}
          >
            <IconBack />
          </button>
        ) : null}
        <Button
          key="main"
          ref={next}
          variant={step.tap === undefined ? 'main' : 'quiet'}
          {...keyAttr('main')}
          onClick={() => {
            if (last) go('drill');
            else show(at + 1);
          }}
        >
          {last ? lesson.end : step.tap === undefined ? 'Next' : 'Show me'}
        </Button>
      </div>
    </Stage>
  );
}
