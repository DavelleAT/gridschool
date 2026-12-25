// Watch, for a lesson written as steps (engine/steps): the words in the green, the board under them, then Back and Next.
// One step at a time: the buttons, a sideways swipe, or the Left and Right arrow keys. Where you are is saved (its id),
// and reaching the end marks Watch done. In a step with `push`, numbers can be pushed; the words follow the board. In a
// step with `yours` the squares are tapped (engine/steps/your-move.ts); Next works all the same.
import { useEffect, useRef, useState } from 'react';
import {
  NO_TAPS,
  S,
  PART_NAMES,
  boardOf,
  learnDone,
  lessonFor,
  placeInLesson,
  pushed,
  sayings,
  stepLesson,
  yourSquares,
  yourStep,
  type StepLesson,
  type Taps,
} from '../../engine';
import { useSave } from '../../save';
import { download } from '../../shell/download';
import { useFieldTop } from '../../shell/theme';
import { announce } from '../../ui/announce';
import { Board } from '../../ui/board/Board';
import { drop, shake } from '../../ui/board/boardMotion';
import { Button } from '../../ui/Button';
import { feedback } from '../../ui/feedback';
import { guardDoubleTap } from '../../ui/guard';
import { IconBack } from '../../ui/icons';
import { StepMarkers } from '../../ui/Progress';
import { StageTop } from '../../ui/ScreenHeader';
import { Stage } from '../../ui/stage/Stage';
import { DownloadError } from '../states/DownloadError';
import { Waiting } from '../states/Waiting';
import { keyAttr } from './lessonKeys';
import type { StageProps } from './Lesson';
import { lessonOf, nameOf } from './model';
import { PushNumbers } from './PushNumbers';
import { StepLines } from './StepLines';
import { StepWords } from './StepWords';
import { CloseLesson, StageTitle } from './TeachParts';
import { OtherTab } from '../OtherTab';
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
        <StageTop leading={<CloseLesson />} />
        <div className="teach-say">
          <StageTitle name={nameOf(t)} />
          {failed ? (
            <DownloadError
              what="the lesson"
              retry={() => {
                setFailed(false);
                setAttempt((n) => n + 1);
              }}
            />
          ) : (
            <Waiting>Getting the lesson…</Waiting>
          )}
        </div>
      </div>
    </Stage>
  );
}

function Player({ t, go, readOnly, lesson, at: first }: StageProps & { lesson: StepLesson; at: number }) {
  const { steps } = lesson;
  const [at, setAt] = useState(first);
  const [push, setPush] = useState<PushState>(() => ({ way: steps[first]?.push?.way ?? 1, held: 0 }));
  // your move: what's been tapped, kept while the lesson is open so Back shows it done
  const [taps, setTaps] = useState<Taps>(NO_TAPS);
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
    if (taps.no >= 0) setTaps({ ...taps, no: -1 });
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
  const { step: now, over } = yourStep(lesson, step, taps);
  const view = stepView(lesson, now, push);
  const squareAt = (i: number) => board.current?.querySelector(`.board-cell[data-i="${String(i)}"]`);
  const lines = step.lines ? <StepLines lines={step.lines} tie={step.tie} /> : null;

  const onPush = (to: PushState) => {
    const { push: p } = step;
    if (!p) return;
    // a step about one way turns to the step whose words match the board
    const other = p.way !== undefined && p.way !== to.way ? steps.findIndex((s) => s.push?.way === to.way) : at;
    show(other, to);
    if (p.way === undefined && to.way !== push.way) announce(pushWords(p, n, to));
  };
  const onYours = (i: number) => {
    if (over || taps.did.includes(i)) return;
    if (!yourSquares(lesson, step).includes(i)) {
      setTaps({ ...taps, no: i });
      shake(squareAt(i));
      feedback('wrong');
      return;
    }
    const next = { did: [...taps.did, i], no: -1 };
    setTaps(next);
    const done = yourStep(lesson, step, next).over;
    feedback(done ? 'right' : 'place');
    // the last one has its line, which is read out
    if (!done) announce(step.yours?.find ? 'That’s one of them.' : 'Ruled out.');
  };
  const onPress = (i: number) => {
    if (step.yours) onYours(i);
    else if (step.push) {
      const k = pushed(step.push, push.way, push.held).to.indexOf(i);
      if (k >= 0) onPush({ way: push.way ? 0 : 1, held: k });
    } else if (step.tap === i) show(at + 1);
    else if (step.tap !== undefined) shake(squareAt(i));
  };

  const wayOn = (k: number) => (k === steps.length - 1 ? lesson.end : steps[k]?.tap === undefined ? 'Next' : 'Show me');
  const count = `Step ${String(at + 1)} of ${String(steps.length)}`;
  return (
    <Stage className="teach">
      <div className="teach-field ui-field" {...swipe}>
        <StageTop leading={<CloseLesson />}>
          <StepMarkers
            steps={steps.map((_, k) => (k < at ? 'done' : k === at ? 'now' : 'later'))}
            parts={steps.flatMap((s, k) => (k && s.part !== steps[k - 1]?.part ? [k] : []))}
            label={count}
          />
        </StageTop>
        <OtherTab />
        <div className={'teach-say' + (fit?.scroll ? ' is-long' : '')} ref={say}>
          <StageTitle name={nameOf(t)} />
          <div
            className="teach-words"
            aria-live="polite"
            style={fit ? { fontSize: `${String(fit.size)}px`, minHeight: `${String(fit.tall)}px` } : undefined}
          >
            <span className="sr-only">{`${count}, ${PART_NAMES[step.part]}.`}</span>
            <StepWords step={now} />
          </div>
          {fit ? null : (
            <div className="teach-probe" ref={probe} aria-hidden="true">
              {steps
                .flatMap((s) => sayings(lesson, s))
                .map((s) => (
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
        {step.push ? <PushNumbers push={step.push} n={n} at={push} onPush={onPush} /> : null}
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
          variant={step.tap === undefined && over ? 'main' : 'quiet'}
          {...keyAttr('main')}
          onClick={(e) => {
            // it's about to be another button: Show me, the way out, or Practice's own
            if (last || wayOn(at + 1) !== wayOn(at)) guardDoubleTap(e);
            if (last) go('drill');
            else show(at + 1);
          }}
        >
          {wayOn(at)}
        </Button>
      </div>
    </Stage>
  );
}
