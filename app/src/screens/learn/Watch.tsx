import { download } from '../../shell/download';
import { DownloadError } from '../states/DownloadError';
// Watch (D-screens "watch", the Alive direction): the walkthrough, one step at a time. The frames are the
// engine's (the live app's captions and boards, word for word), loaded only for this skill. The step line, then Pip
// beside the caption as the narrator, on the page; a dot per step, Back and Next at the bottom (Practice at the end);
// a swipe or the arrow keys step too. A step that
// opens a section (What it is, Why it works, ...) names it in the chip. Where you are is saved as the
// live app saves it (watchStep, watchFrame); reaching the end the first time marks Watch learned.
import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { S, TUT_SECS, learnDone, walkthroughResume, walkthroughSections, type WalkthroughFrame } from '../../engine';
import { markPractice, useSave, useSaveActions } from '../../save';
import { Button } from '../../ui/Button';
import { Chip } from '../../ui/Chip';
import { IconButton } from '../../ui/IconButton';
import { IconBack } from '../../ui/icons';
import { LivePip } from '../../ui/pip/LivePip';
import { Caption } from './Caption';
import { LessonBoard } from './lessonBoard';
import { LessonHeader } from './LessonHeader';
import { keyAttr } from './lessonKeys';
import { capText, forPlayer, swipeStep } from './watchNav';
import { changeLesson, lessonOf } from './model';
import type { StageProps } from './Lesson';
import { T } from '../../engine';

export default function Watch({ t, go, readOnly }: StageProps) {
  const lesson = useSave((s) => lessonOf(s, t));
  // the optional mark lessons watched: their steps in other skills' walkthroughs show only then (C24)
  const corner = useSave((s) => learnDone(lessonOf(s, S.CORNER)));
  const center = useSave((s) => learnDone(lessonOf(s, S.CENTER)));
  const { update } = useSaveActions();
  const [frames, setFrames] = useState<WalkthroughFrame[] | null>(null);
  const [k, setK] = useState(0);
  const nextRef = useRef<HTMLButtonElement>(null);

  // lazy: this skill's frames only, resumed where you left them
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let live = true;
    void download(
      walkthroughResume(t, {
        ...(lesson.watchFrame !== undefined ? { watchFrame: lesson.watchFrame } : {}),
        ...(lesson.watchStep !== undefined ? { watchStep: lesson.watchStep } : {}),
      }),
    ).then(
      (r) => {
        if (!live) return;
        const mine = forPlayer(r.frames, r.index, { corner, center });
        setFrames(mine.frames);
        // a walkthrough already watched to the end plays again from the start (audit A4)
        setK(lesson.learned && mine.index === mine.frames.length - 1 ? 0 : mine.index);
      },
      () => {
        if (live) setFailed(true);
      },
    );
    return () => {
      live = false;
    };
    // the saved place is read once, when Watch opens
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [t, attempt]);

  // tutRemember: the step's id (and index); the end, the first time, marks it learned and counts as practice
  const remember = (to: number, all: WalkthroughFrame[]) => {
    const fr = all[to];
    if (!fr || readOnly) return;
    const finished = to === all.length - 1;
    update(
      changeLesson(t, (L) => {
        if (L.watchStep === fr.id && (L.watchFrame ?? 0) === to && (!finished || L.learned)) return L;
        const next = { ...L, watchStep: fr.id };
        if (to) next.watchFrame = to;
        else delete next.watchFrame;
        if (finished) next.learned = true;
        return next;
      }),
    );
    if (finished && !lesson.learned) update(markPractice('lesson', false));
  };
  const show = (to: number) => {
    if (!frames) return;
    const j = Math.max(0, Math.min(frames.length - 1, to));
    setK(j);
    remember(j, frames);
  };

  // Back and Next also come from a swipe on the lesson (a short tap isn't a swipe) and the arrow keys
  const startAt = useRef<{ x: number; y: number } | null>(null);
  const step = (by: number) => {
    if (frames) show(k + by);
  };
  const onArrow = useEffectEvent((by: number) => {
    step(by);
  });
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
      const el = e.target as HTMLElement | null;
      if (el?.closest('input, textarea, select, [role="radiogroup"], [role="grid"], [role="slider"]')) return;
      e.preventDefault();
      onArrow(e.key === 'ArrowRight' ? 1 : -1);
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
    };
  }, []);

  if (!frames) {
    return (
      <div className="lesson-page lesson-watch">
        <div className="lesson-wide">
          <div>
            <LessonHeader t={t} stage="learn" />
            {failed ? (
              <DownloadError
                what="the lesson"
                retry={() => {
                  setFailed(false);
                  setAttempt((n) => n + 1);
                }}
              />
            ) : (
              <p className="lesson-loading" role="status">
                Getting the lesson…
              </p>
            )}
          </div>
        </div>
      </div>
    );
  }
  const fr = frames[k] ?? frames[0];
  if (!fr) return null;
  const last = k === frames.length - 1;
  const secs = walkthroughSections(frames);
  const sec = secs.find((g) => g.ks.includes(k));
  // one count for the walkthrough (audit C5): a dot per step, agreeing with Step n of N; past 8 steps a progress bar
  // instead, so it stays on one line (design review M4)
  const dots = frames.length <= 8 ? frames.map((_, j) => j) : null;
  // D11: one job each, always in the same place. The chip names the part you're in (What it is, Why it works, Tip…);
  // the dots or bar below are the one count. Screen readers hear the step too.
  const stepText = `Step ${String(k + 1)} of ${String(frames.length)}`;
  const secName = sec ? TUT_SECS[sec.sec] : null;
  const chip = fr.tip ? 'Tip' : (secName?.[0] ?? 'Watch');
  const spoken = [fr.tip ? 'Tip' : '', stepText, secName?.[0] ?? ''].filter(Boolean).join(', ');
  // Pip narrates the step beside the caption (the owner's change to the mock: it keeps the personality)
  const pose = fr.short || last ? 'cheering' : k === 0 ? 'idle' : 'pointing';
  const view = fr.view;

  return (
    <div className="lesson-page lesson-watch">
      <div
        className="lesson-wide watch-swipe"
        onPointerDown={(e) => {
          if (e.pointerType !== 'mouse') startAt.current = { x: e.clientX, y: e.clientY };
        }}
        onPointerCancel={() => {
          startAt.current = null;
        }}
        onPointerUp={(e) => {
          const from = startAt.current;
          startAt.current = null;
          if (!from) return;
          const dx = e.clientX - from.x,
            dy = e.clientY - from.y;
          const by = swipeStep(dx, dy);
          if (by) step(by);
        }}
      >
        <div className="watch-board-col">
          <LessonHeader t={t} stage="learn" />
          <div className="lesson-board-wrap" inert>
            <LessonBoard view={view} label="Lesson board" />
          </div>
        </div>
        <div className="watch-side">
          <section className="ui-card watch-card" aria-label="Pip shows you how">
            <div className="watch-card-top">
              <Chip tone={fr.tip ? 'sun' : 'grape'}>
                <span aria-hidden="true">{chip}</span>
                <span className="sr-only">{spoken}</span>
              </Chip>
            </div>
            <div className="watch-say" role="status" aria-live="polite">
              <LivePip
                pose={pose}
                size={46}
                target=".lesson-watch .board-cell:is(.m-answer, .m-key, .m-picked, .m-bad, .m-gap, .m-area)"
                cue={fr.id}
              />
              <p className="watch-text" key={fr.id}>
                <Caption text={capText(fr)} />
              </p>
            </div>
            <div className="watch-ctl">
              <IconButton
                label="Previous step"
                disabled={k === 0}
                onClick={() => {
                  show(k - 1);
                }}
              >
                <IconBack />
              </IconButton>
              {dots ? (
                <span className="watch-dots" aria-hidden="true">
                  {dots.map((j) => (
                    <i key={j} className={j === k ? 'is-on' : j < k ? 'is-done' : undefined} />
                  ))}
                </span>
              ) : (
                <span className="watch-progress" aria-hidden="true">
                  <i style={{ width: `${String(Math.round(((k + 1) / frames.length) * 100))}%` }} />
                </span>
              )}
              <Button
                size="sm"
                block={false}
                ref={nextRef}
                {...keyAttr('main')}
                className="watch-next"
                onClick={() => {
                  if (last) go('drill');
                  else show(k + 1);
                }}
              >
                {last ? 'Practice' : 'Next'}
              </Button>
            </div>
          </section>
          <p className="lesson-micro watch-tip">
            <b>Tip:</b> {T[t]?.tip}
          </p>
        </div>
      </div>
    </div>
  );
}
