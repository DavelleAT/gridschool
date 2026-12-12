// The iPhone haptic (see haptics.ts): an invisible native switch laid over a key or button, so the finger's own tap
// toggles it and iOS plays its tick. The tap's click still reaches the key's or button's own handler (it bubbles).
// Hidden from screen readers and out of the tab order: the key or button around it is what they reach. Renders
// nothing off iPhone or with Haptics off. Put it last inside the element (usePadHold reads a key's first child).
import type { InputHTMLAttributes } from 'react';
import { useSwitchTicks } from './haptics';
import './HapticTick.css';

const SWITCH = { switch: '' } as InputHTMLAttributes<HTMLInputElement>;

export function HapticTick({ disabled }: { disabled?: boolean | undefined }) {
  if (!useSwitchTicks()) return null;
  // disabled with its key or button, so a key that can't be pressed doesn't tick
  return (
    <input type="checkbox" {...SWITCH} className="haptic-tick" aria-hidden="true" tabIndex={-1} disabled={!!disabled} />
  );
}
