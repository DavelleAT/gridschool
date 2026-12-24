import { useState } from 'react';
import { getSaveStore } from '../../save';
import { Button } from '../../ui/Button';

// A failed import can stay in the document's module map until a reload.
const saveFailed = 'Couldn’t save your progress.';
export function DownloadError({ what, retry }: { what: string; retry?: () => void }) {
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
    <div className="state-download">
      <p role="alert">{message || 'Couldn’t load ' + what + '.'}</p>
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
    </div>
  );
}
