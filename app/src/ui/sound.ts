// Sound (A's, from D-blend card.html). Off by default; the app's Sound switch turns it on.
//   Place a digit: a soft wooden tick.      Right: two rising notes.
//   Wrong: a low blip, never a buzzer.      Solved: a three-note phrase.   Mastered: the phrase plus a chime.
// Synthesized with Web Audio (no files to download, works offline). The context starts on the first sound,
// which always follows a tap, so browsers allow it.
export type SoundName = 'place' | 'right' | 'wrong' | 'solved' | 'mastered';

let enabled = false;
let ctx: AudioContext | null = null;

export function setSoundEnabled(on: boolean): void {
  enabled = on;
}
export function soundEnabled(): boolean {
  return enabled;
}

interface Note {
  f: number; // Hz
  at: number; // s from now
  dur: number; // s
  type?: OscillatorType;
  gain?: number;
}

// C major, soft and short. Frequencies in Hz.
const C5 = 523.25,
  E5 = 659.25,
  G5 = 783.99,
  C6 = 1046.5;
export const SOUNDS: Record<SoundName, Note[]> = {
  place: [{ f: 1400, at: 0, dur: 0.035, type: 'triangle', gain: 0.18 }],
  right: [
    { f: E5, at: 0, dur: 0.12 },
    { f: G5, at: 0.1, dur: 0.18 },
  ],
  wrong: [{ f: 196, at: 0, dur: 0.16, type: 'sine', gain: 0.22 }],
  solved: [
    { f: C5, at: 0, dur: 0.14 },
    { f: E5, at: 0.13, dur: 0.14 },
    { f: G5, at: 0.26, dur: 0.3 },
  ],
  mastered: [
    { f: C5, at: 0, dur: 0.14 },
    { f: E5, at: 0.13, dur: 0.14 },
    { f: G5, at: 0.26, dur: 0.3 },
    { f: C6, at: 0.6, dur: 0.8, type: 'sine', gain: 0.12 },
  ],
};

export function playSound(name: SoundName): void {
  if (!enabled || typeof window === 'undefined') return;
  const AC = window.AudioContext as typeof AudioContext | undefined;
  if (!AC) return;
  try {
    ctx ??= new AC();
    if (ctx.state === 'suspended') void ctx.resume();
    const t0 = ctx.currentTime + 0.01;
    for (const n of SOUNDS[name]) {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = n.type ?? 'sine';
      osc.frequency.value = n.f;
      const peak = n.gain ?? 0.16;
      g.gain.setValueAtTime(0.0001, t0 + n.at);
      g.gain.exponentialRampToValueAtTime(peak, t0 + n.at + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + n.at + n.dur);
      osc.connect(g).connect(ctx.destination);
      osc.start(t0 + n.at);
      osc.stop(t0 + n.at + n.dur + 0.02);
    }
  } catch {
    /* no audio here: sound is a nicety, never an error */
  }
}
