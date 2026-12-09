// Keep sharp, #/keep: mixed boards from every finished skill with Spot practice (the live app's keep page). Close
// goes back to Today. Under two finished skills there's nothing to mix yet. With nothing due and today's round
// done, it rests: All caught up, Pip asleep on a blue cushion (the live app's, js/welcome.js), decided on opening.
import { useState, type ReactNode } from 'react';
import { getSaveStore, RESTORE_MESSAGES, useSaveStatus } from '../../save';
import { hrefFor } from '../../shell/router';
import { Button, LinkButton } from '../../ui/Button';
import { Banner } from '../../ui/Card';
import { IconButton } from '../../ui/IconButton';
import { IconClose, IconStar } from '../../ui/icons';
import { Pip } from '../../ui/pip/Pip';
import { ScreenHeader } from '../../ui/ScreenHeader';
import { useLessonKeys } from './lessonKeys';
import { allMastered } from './model';
import { keepCaughtUp } from './spotSettings';
import { SpotStream } from './SpotStream';
import '../../ui/Card.css';
import './lesson.css';

const KEEP_NOTE = 'Mixed boards from finished skills';

function Head() {
  return (
    <ScreenHeader
      title="Keep sharp"
      size="small"
      leading={
        <IconButton label="Back to Today" href={hrefFor('today')}>
          <IconClose />
        </IconButton>
      }
      below={<p className="lesson-micro">{KEEP_NOTE}</p>}
    />
  );
}

/** Keep sharp at rest: Pip asleep on the blue cushion, a title, a line and the buttons. */
function KeepRest({ title, text, children }: { title: string; text: string; children: ReactNode }) {
  return (
    <section className="keep-rest" aria-labelledby="keep-rest-title">
      <div className="keep-rest-art" aria-hidden="true">
        <span className="keep-rest-cushion" />
        <span className="keep-rest-pip">
          <Pip pose="sleeping" size={140} standing={false} />
        </span>
        <span className="keep-rest-star keep-rest-star-a">
          <IconStar />
        </span>
        <span className="keep-rest-star keep-rest-star-b">
          <IconStar />
        </span>
      </div>
      <h2 className="keep-rest-title" id="keep-rest-title">
        {title}
      </h2>
      <p className="keep-rest-text">{text}</p>
      <div className="keep-rest-actions">{children}</div>
    </section>
  );
}

export default function Keep() {
  const status = useSaveStatus();
  useLessonKeys('today');
  const [rest, setRest] = useState(() => keepCaughtUp(getSaveStore().get(), Date.now()));
  const [learn] = useState(() => !allMastered(getSaveStore().get()));
  if (rest) {
    return (
      <div className="lesson-page lesson-q keep-rest-page">
        <Head />
        <KeepRest title="All caught up" text="Nothing’s fading yet. I’ll have a few for you tomorrow.">
          <LinkButton block href={hrefFor('play')}>
            Play a puzzle instead
          </LinkButton>
          {learn ? (
            <LinkButton block variant="white" href={hrefFor('learn')}>
              Learn something new
            </LinkButton>
          ) : (
            <Button
              block
              variant="white"
              onClick={() => {
                setRest(false);
              }}
            >
              Keep sharp anyway
            </Button>
          )}
        </KeepRest>
      </div>
    );
  }
  return (
    <div className="lesson-page lesson-q">
      {status.writer === 'elsewhere' ? (
        <div className="lesson-cover">
          <Banner>{RESTORE_MESSAGES.otherTab}</Banner>
          <Button size="sm" variant="white" onClick={status.takeOver}>
            Use this tab
          </Button>
        </div>
      ) : null}
      <SpotStream
        key={status.writer === 'active' ? 'a' : 'b'}
        readOnly={!status.canSave}
        head={() => <Head />}
        empty={
          <div className="keep-rest-page">
            <Head />
            <KeepRest title="Nothing to practice yet" text="Finish a lesson first.">
              <LinkButton block href={hrefFor('learn')}>
                Back to Learn
              </LinkButton>
            </KeepRest>
          </div>
        }
      />
    </div>
  );
}
