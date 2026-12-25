// The Sound switch at the top of Solved, once ever, so people find it; after that it's only in Settings. Everyone meets
// it on their next Solved, except with Sound on, or if they've used the switch before (the save's `soundMet`).
import { useEffect, useId, useState } from 'react';
import { getSaveStore, markSoundMet, useSettings } from '../save';
import { playSolved } from '../ui/sound';
import { Switch } from '../ui/Switch';
import './SoundOnce.css';

const due = () => {
  const store = getSaveStore(),
    { app, settings } = store.get();
  return !app.soundMet && !settings.sound && store.getStatus().canSave;
};

/** `n`: the last number in, which the win plays. `hidden`: something else has its place just now. */
export function SoundOnce({ n, hidden = false }: { n: number | undefined; hidden?: boolean }) {
  const id = useId();
  const [{ sound }, setSettings] = useSettings();
  const [show] = useState(due);
  useEffect(() => {
    if (!show) return;
    // written now: a reload or another tab knows at once
    const store = getSaveStore();
    store.update(markSoundMet);
    store.flush();
  }, [show]);
  if (!show || hidden) return null;
  return (
    <div className="sound-once">
      <label htmlFor={id}>Sound</label>
      <Switch
        id={id}
        label="Sound"
        checked={sound}
        onChange={(on) => {
          setSettings({ sound: on });
          // in the tap itself, as in Settings
          if (on && getSaveStore().get().settings.sound) playSolved(n);
        }}
      />
    </div>
  );
}
