// The lesson header (the Alive direction, section 12): Close, the skill's name as a tilted sticker in its level's
// color, and its steps as tabs under it: Watch, Practice, (Spot, while it runs), Use it. The current one is ink and
// underlined, done ones carry a tick, so they differ by more than color. Each tab opens its step (a 44px tap area).
import { pathDone, type Stage, type Technique } from '../../engine';
import { closeTo } from '../../shell/router';
import { useSave } from '../../save';
import { IconButton } from '../../ui/IconButton';
import { IconCheck, IconClose } from '../../ui/icons';
import { ScreenHeader } from '../../ui/ScreenHeader';
import { lessonHref, lessonOf, lessonSteps, levelOf, nameOf, spotEnded } from './model';
import { hasSpot } from '../../engine';
import { useContext } from 'react';
import { SpotVisit } from './spotVisit';

const TONE = ['mint', 'blue', 'pink', 'coral', 'sun'] as const;

const NAMES: Record<Stage, string> = { learn: 'Watch', drill: 'Practice', apply: 'Use it', spot: 'Spot', done: '' };

export function LessonHeader({ t, stage, back = 'learn' }: { t: Technique; stage: Stage; back?: 'learn' | 'today' }) {
  const save = useSave((s) => s);
  const L = lessonOf(save, t);
  const steps = lessonSteps(t);
  const visit = useContext(SpotVisit);
  if (hasSpot(t) && !spotEnded(save, t)) visit.add(t);
  // Spot practice that ends during this visit keeps its tab, ticked, until the lesson closes (C16)
  if (visit.has(t)) steps.splice(2, 0, 'spot');
  const done = (st: Stage) =>
    st === 'spot' ? spotEnded(save, t) || (L.spot?.best ?? 1) > 1 : pathDone(t, L, st as 'learn' | 'drill' | 'apply');
  return (
    <ScreenHeader
      title={nameOf(t)}
      size="small"
      className={'lesson-head lesson-tone-' + (TONE[levelOf(t)] ?? 'mint')}
      leading={
        <IconButton
          label={back === 'learn' ? 'Close the lesson' : 'Back to Today'}
          onClick={() => {
            closeTo(back);
          }}
        >
          <IconClose />
        </IconButton>
      }
      below={
        <nav className="lesson-stages" aria-label="Lesson steps">
          {steps.map((st) => {
            const on = st === stage,
              ok = done(st);
            return (
              <a
                key={st}
                href={lessonHref(t, st)}
                className={'lesson-stage' + (on ? ' is-now' : ok ? ' is-done' : '')}
                aria-current={on ? 'step' : undefined}
              >
                {ok && !on ? <IconCheck /> : null}
                {NAMES[st]}
                {ok ? <span className="sr-only"> (done)</span> : null}
              </a>
            );
          })}
        </nav>
      }
    />
  );
}
