import { useState } from 'react';
import { getSaveStore } from '../../save';
import { Button } from '../../ui/Button';

// A failed import can stay in the document's module map. Reload the same
// route for a fresh attempt only when progress is safely on disk.
export function DownloadError({ what, retry }: { what: string; retry?: () => void }) {
  const [message, setMessage] = useState('');
  function again() {
    if (!navigator.onLine) {
      setMessage('Check your connection and try again.');
      return;
    }
    if (getSaveStore().flush()) window.location.reload();
    else if (retry) retry();
    else setMessage('Save your progress before reloading.');
  }
  return (
    <div className="state-download">
      <p role="alert">{message || 'Couldn’t load ' + what + '.'}</p>
      <Button onClick={again}>Try again</Button>
    </div>
  );
}
