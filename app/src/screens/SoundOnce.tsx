// The Sound switch on Solved, once ever, so people find it; after that it's only in Settings. Everyone meets
// it on their next Solved, except with Sound on, or if they've used the switch before (the save's `soundMet`).
import { useId } from 'react';
import { getSaveStore, useSettings } from '../save';
import { playSolved } from '../ui/sound';
import { Switch } from '../ui/Switch';
import { useSoundOnce } from './useSoundOnce';
import './SoundOnce.css';

/** `n`: the last number in, which the win plays. */
export function SoundOnce({ n }: { n: number | undefined }) {
  return useSoundOnce() ? <SoundSwitch n={n} /> : null;
}

export function SoundSwitch({ n }: { n: number | undefined }) {
  const id = useId();
  const [{ sound }, setSettings] = useSettings();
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
