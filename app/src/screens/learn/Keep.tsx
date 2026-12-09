// Keep sharp, #/keep: mixed boards from every finished skill with Spot practice (the live app's keep page). Close
// goes back to Today. Under two finished skills there's nothing to mix yet.
import { RESTORE_MESSAGES, useSaveStatus } from '../../save';
import { hrefFor } from '../../shell/router';
import { Button, LinkButton } from '../../ui/Button';
import { Banner, FinishedCard } from '../../ui/Card';
import { IconButton } from '../../ui/IconButton';
import { IconClose } from '../../ui/icons';
import { ScreenHeader } from '../../ui/ScreenHeader';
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

export default function Keep() {
  const status = useSaveStatus();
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
          <>
            <Head />
            <FinishedCard counts={false} title="Nothing to practice yet" line="Finish a lesson first.">
              <div className="q-done-act">
                <LinkButton href={hrefFor('learn')}>Back to Learn</LinkButton>
              </div>
            </FinishedCard>
          </>
        }
      />
    </div>
  );
}
