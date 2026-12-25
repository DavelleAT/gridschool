// The once the Sound switch shows on a Solved (SoundOnce.tsx).
import { useEffect, useState } from 'react';
import { getSaveStore, markSoundMet } from '../save';

const due = () => {
  const store = getSaveStore(),
    { app, settings } = store.get();
  return !app.soundMet && !settings.sound && store.getStatus().canSave;
};

/** Whether this Solved is the one that shows it, for one that can move it (Play's, on a phone). */
export function useSoundOnce(): boolean {
  const [show] = useState(due);
  useEffect(() => {
    if (!show) return;
    // written now: a reload or another tab knows at once
    const store = getSaveStore();
    store.update(markSoundMet);
    store.flush();
  }, [show]);
  return show;
}
