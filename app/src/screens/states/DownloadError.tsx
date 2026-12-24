import { useState } from 'react';
import { getSaveStore } from '../../save';
import { Button, LinkButton } from '../../ui/Button';
import { todayHref } from '../links';
import './AppStates.css';

// A failed import can stay in the document's module map until a reload.
const saveFailed = 'Couldn’t save your progress.';
/** `leave`: a way to Today, where nothing else on the screen has one (the tab bar and a lesson's Close do). */
export function DownloadError({ what, retry, leave = false }: { what: string; retry?: () => void; leave?: boolean }) {
  const [message, setMessage] = useState('');
  function again(discard = false) {
    if (!navigator.onLine) {
      setMessage('Check your connection and try again.');
      return;
    }
    const store = getSaveStore();
    if (discard || store.flush()) location.reload();
    else if (retry) retry();
    else if (store.getStatus().temporary) location.reload();
    else setMessage(saveFailed);
  }
  return (
    <div className="state-page">
      <p className="state-page-say" role="alert">
        {message || 'Couldn’t load ' + what + '.'}
      </p>
      <div className="state-acts">
        <Button
          onClick={() => {
            again();
          }}
        >
          Try again
        </Button>
        {message === saveFailed && (
          <Button
            variant="quiet"
            onClick={() => {
              again(true);
            }}
          >
            Reload anyway
          </Button>
        )}
        {leave ? (
          <LinkButton variant="quiet" className="state-leave" href={todayHref()}>
            Today
          </LinkButton>
        ) : null}
      </div>
    </div>
  );
}
