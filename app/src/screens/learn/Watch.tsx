// Watch (D-screens "watch"): the walkthrough, one step at a time, with Pip as the coach. The frames are the
// engine's (the live app's captions and boards, word for word), loaded only for this skill. Step chip, Pip and the
// caption, then Back, the dots of this section, Play on its own, and Next (Practice at the end). The sections
// (What it is, Why it works, ...) sit under the card and jump to their first step. Where you are is saved as the
// live app saves it (watchStep, watchFrame); reaching the end the first time marks Watch learned.
import { useEffect, useRef, useState } from 'react';
import {
  TUT_SECS,
  walkthroughDuration,
  walkthroughResume,
  walkthroughSections,
  type WalkthroughFrame,
} from '../../engine';
import { markPractice, useSave, useSaveActions } from '../../save';
import { Button } from '../../ui/Button';
import { Chip } from '../../ui/Chip';
import { IconButton } from '../../ui/IconButton';
import { IconBack, IconPause } from '../../ui/icons';
import { Pip } from '../../ui/pip/Pip';
import { Caption } from './Caption';
import { LessonBoard } from './lessonBoard';
import { LessonHeader } from './LessonHeader';
import { changeLesson, lessonOf } from './model';
import type { StageProps } from './Lesson';
import { T } from '../../engine';

const IconPlayTri = () => (
  <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" focusable="false">
    <path d="M8 5.5v13l10-6.5z" />
  </svg>
);

export default function Watch({ t, go, readOnly }: StageProps) {
  const lesson = useSave((s) => lessonOf(s, t));
  const { update } = useSaveActions();
  const [frames, setFrames] = useState<WalkthroughFrame[] | null>(null);
  const [k, setK] = useState(0);
  const [playing, setPlaying] = useState(false);
  const nextRef = useRef<HTMLButtonElement>(null);

  // lazy: this skill's frames only, resumed where you left them
  useEffect(() => {
    let live = true;
    void walkthroughResume(t, {
      ...(lesson.watchFrame !== undefined ? { watchFrame: lesson.watchFrame } : {}),
      ...(lesson.watchStep !== undefined ? { watchStep: lesson.watchStep } : {}),
    }).then((r) => {
      if (!live) return;
      setFrames(r.frames);
      // a walkthrough already watched to the end plays again from the start (audit A4)
      setK(lesson.learned && r.index === r.frames.length - 1 ? 0 : r.index);
    });
    return () => {
      live = false;
    };
    // the saved place is read once, when Watch opens
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [t]);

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

  // Play on its own: each step for its reading time, then the next
  useEffect(() => {
    if (!playing || !frames) return;
    const fr = frames[k];
    if (!fr || k >= frames.length - 1) return;
    const id = window.setTimeout(
      () => {
        setK(k + 1);
        remember(k + 1, frames);
      },
      walkthroughDuration(t, fr),
    );
    return () => {
      window.clearTimeout(id);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playing, k, frames]);

  if (!frames) {
    return (
      <div className="lesson-page lesson-watch">
        <div className="lesson-wide">
          <div>
            <LessonHeader t={t} stage="learn" />
            <p className="lesson-loading" role="status">
              Getting the lesson…
            </p>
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
  const dots = sec && sec.ks.length > 1 ? sec.ks : frames.length <= 12 ? frames.map((_, j) => j) : [];
  const pose = fr.short || last ? 'cheering' : k === 0 ? 'idle' : 'pointing';
  const view = fr.view;

  return (
    <div className="lesson-page lesson-watch">
      <div className="lesson-wide">
        <div>
          <LessonHeader t={t} stage="learn" />
          <div className="lesson-board-wrap" inert>
            <LessonBoard view={view} label="Lesson board" />
          </div>
        </div>
        <div className="watch-side">
          <section className="ui-card watch-card" aria-label="Pip shows you how">
            <div className="watch-card-top">
              <Chip tone={fr.tip ? 'sun' : 'grape'}>{fr.tip ? 'Tip' : `Step ${k + 1} of ${frames.length}`}</Chip>
              <span className="lesson-micro">{sec ? TUT_SECS[sec.sec][0] : 'Pip shows you how'}</span>
            </div>
            <div className="watch-say" role="status" aria-live="polite">
              <Pip pose={pose} size={60} />
              <p className="watch-text" key={fr.id}>
                <Caption text={fr.cap} />
              </p>
            </div>
            <div className="watch-ctl">
              <IconButton
                label="Previous step"
                disabled={k === 0}
                onClick={() => {
                  setPlaying(false);
                  show(k - 1);
                }}
              >
                <IconBack />
              </IconButton>
              <IconButton
                label={playing ? 'Pause' : last ? 'Play again from the start' : 'Play on its own'}
                onClick={() => {
                  if (playing) setPlaying(false);
                  else {
                    if (last) show(0);
                    setPlaying(true);
                  }
                }}
              >
                {playing ? <IconPause /> : <IconPlayTri />}
              </IconButton>
              <span className="watch-dots" aria-hidden="true">
                {dots.map((j) => (
                  <i key={j} className={j === k ? 'is-on' : j < k ? 'is-done' : undefined} />
                ))}
              </span>
              <Button
                size="sm"
                block={false}
                ref={nextRef}
                className="watch-next"
                onClick={() => {
                  setPlaying(false);
                  if (last) go('drill');
                  else show(k + 1);
                }}
              >
                {last ? 'Practice' : 'Next'}
              </Button>
            </div>
          </section>
          {secs.length > 1 ? (
            <nav className="watch-secs" aria-label="Sections">
              {secs.map((g) => {
                const on = g.ks.includes(k);
                return (
                  <button
                    key={g.sec + String(g.ks[0])}
                    type="button"
                    className={'watch-sec' + (on ? ' is-on' : (g.ks.at(-1) ?? 0) < k ? ' is-done' : '')}
                    aria-current={on ? 'step' : undefined}
                    aria-label={`${TUT_SECS[g.sec][0]}, ${g.ks.length} ${g.ks.length === 1 ? 'step' : 'steps'}`}
                    onClick={() => {
                      setPlaying(false);
                      show(g.ks[0] ?? 0);
                    }}
                  >
                    {TUT_SECS[g.sec][1]}
                  </button>
                );
              })}
            </nav>
          ) : null}
          <p className="lesson-micro watch-tip">
            <b>Tip:</b> {T[t]?.tip}
          </p>
        </div>
      </div>
    </div>
  );
}
