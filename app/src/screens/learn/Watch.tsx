// Watch for the lessons not yet written as steps (those play in LessonPlayer.tsx): the walkthrough, one step at a time. The frames are the
// engine's (the live app's captions and boards, word for word), loaded only for this skill. The step line, then
// the caption, on the page; a square per step, Back and Next at the bottom (Practice at the end);
// a swipe or the arrow keys step too. A step that
// opens a section (What it is, Why it works, ...) names it in the chip. Where you are is saved as the
// live app saves it (watchStep, watchFrame); reaching the end the first time marks Watch learned.
import { useEffect, useRef, useState } from 'react';
import { download } from '../../shell/download';
import { DownloadError } from '../states/DownloadError';
import { S, TUT_SECS, learnDone, walkthroughResume, walkthroughSections, type WalkthroughFrame } from '../../engine';
import { useSave } from '../../save';
import { Button } from '../../ui/Button';
import { Chip } from '../../ui/Chip';
import { IconButton } from '../../ui/IconButton';
import { IconBack } from '../../ui/icons';
import { Caption } from './Caption';
import { LessonBoard } from './lessonBoard';
import { LessonHeader } from './LessonHeader';
import { keyAttr } from './lessonKeys';
import { capText, forPlayer } from './watchNav';
import { lessonOf } from './model';
import { useStepping } from './useStepping';
import { useWatchPlace } from './useWatchPlace';
import type { StageProps } from './Lesson';
import { T } from '../../engine';

export default function Watch({ t, go, readOnly }: StageProps) {
  const lesson = useSave((s) => lessonOf(s, t));
  // the optional mark lessons watched: their steps in other skills' walkthroughs show only then (C24)
  const corner = useSave((s) => learnDone(lessonOf(s, S.CORNER)));
  const center = useSave((s) => learnDone(lessonOf(s, S.CENTER)));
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

  const remember = useWatchPlace(t, readOnly);
  const show = (to: number) => {
    if (!frames) return;
    const j = Math.max(0, Math.min(frames.length - 1, to));
    setK(j);
    const id = frames[j]?.id;
    if (id) remember(id, j, j === frames.length - 1);
  };

  // Back and Next also come from a swipe on the lesson and the arrow keys
  const swipe = useStepping((by) => {
    show(k + by);
  });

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
  // D11: one job each, always in the same place. The chip names the part you're in (What it is, Why it works, Tip…);
  // the bar below is the one count. Screen readers hear the step too.
  const stepText = `Step ${String(k + 1)} of ${String(frames.length)}`;
  const secName = sec ? TUT_SECS[sec.sec] : null;
  const chip = fr.tip ? 'Tip' : (secName?.[0] ?? 'Watch');
  const spoken = [fr.tip ? 'Tip' : '', stepText, secName?.[0] ?? ''].filter(Boolean).join(', ');
  const view = fr.view;

  return (
    <div className="lesson-page lesson-watch">
      <div className="lesson-wide watch-swipe" {...swipe}>
        <div className="watch-board-col">
          <LessonHeader t={t} stage="learn" />
          <div className="lesson-board-wrap" inert>
            <LessonBoard view={view} label="Lesson board" />
          </div>
        </div>
        <div className="watch-side">
          <section className="ui-card watch-card" aria-label="How it works">
            <div className="watch-card-top">
              <Chip tone={fr.tip ? 'open' : 'quiet'}>
                <span aria-hidden="true">{chip}</span>
                <span className="sr-only">{spoken}</span>
              </Chip>
            </div>
            <div className="watch-say" role="status" aria-live="polite">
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
              {/* one count for every walkthrough, short or long (D32) */}
              <span className="watch-progress" aria-hidden="true">
                <i style={{ width: `${String(Math.round(((k + 1) / frames.length) * 100))}%` }} />
              </span>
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
