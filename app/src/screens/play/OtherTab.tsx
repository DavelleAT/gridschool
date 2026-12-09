// A read-only tab (another tab saves): says so, with "Use this tab" (takeOver). On setup, the puzzle and Paused.
import { RESTORE_MESSAGES, useSaveStatus } from '../../save';
import { Button } from '../../ui/Button';
import { Banner } from '../../ui/Card';

export function PlayOtherTab() {
  const status = useSaveStatus();
  if (status.writer !== 'elsewhere') return null;
  return (
    <div className="play-other-tab">
      <Banner>{RESTORE_MESSAGES.otherTab}</Banner>
      <Button size="sm" variant="white" block={false} onClick={status.takeOver}>
        Use this tab
      </Button>
    </div>
  );
}
