// Sound: the Glass set (Alive pass 3, from the direction mock's js/synth.js). Off by default; Settings turns it on.
// Every sound is a band-passed noise tick (the touch) plus a bell-ish note made of two triangle voices 12 cents
// apart (the colour), through one low-pass, all in E major pentatonic. Loudness and the filter vary up to 3% on each
// play, pitch about 1%, so it never sounds like a test tone. A gentle compressor sits on top.
// Web Audio, so nothing downloads and it works offline. No audio context is made until Sound is on AND a sound is
// asked for after a tap (iOS only unlocks audio from a tap). On iPhone the session is "ambient", so the silent
// switch wins.
export type SoundName = 'tap' | 'place' | 'right' | 'wrong' | 'unit' | 'solved' | 'best' | 'mastered';

let enabled = false;
let ctx: AudioContext | null = null;
let out: DynamicsCompressorNode | null = null;
let noise: AudioBuffer | null = null;

// iOS only lets audio start from a tap: until the person has touched or pressed something, nothing is made
let touched = false;
if (typeof window !== 'undefined') {
  const mark = () => {
    touched = true;
    window.removeEventListener('pointerdown', mark, true);
    window.removeEventListener('keydown', mark, true);
  };
  window.addEventListener('pointerdown', mark, true);
  window.addEventListener('keydown', mark, true);
}

export function setSoundEnabled(on: boolean): void {
  enabled = on;
}
export function soundEnabled(): boolean {
  return enabled;
}

/** The unlocked context, made on first use (always inside a tap's handler chain). Null where there's no Web Audio. */
function ac(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!ctx) {
    const AC = window.AudioContext as typeof AudioContext | undefined;
    if (!AC) return null;
    try {
      const nav = navigator as Navigator & { audioSession?: { type: string } };
      if (nav.audioSession) nav.audioSession.type = 'ambient';
    } catch {
      /* not iOS 17+ */
    }
    ctx = new AC();
    out = ctx.createDynamicsCompressor();
    out.threshold.value = -18;
    out.ratio.value = 4;
    out.connect(ctx.destination);
  }
  if (ctx.state === 'suspended') resume(ctx);
  return ctx;
}

function retryOnTap() {
  window.removeEventListener('pointerdown', retryOnTap, true);
  window.removeEventListener('keydown', retryOnTap, true);
  if (enabled && ctx?.state === 'suspended') resume(ctx);
}

function resume(audio: AudioContext) {
  void audio.resume().catch(() => {
    window.addEventListener('pointerdown', retryOnTap, true);
    window.addEventListener('keydown', retryOnTap, true);
  });
}

const vary = (x: number, amt = 0.03) => x * (1 + (Math.random() * 2 - 1) * amt);

// E major pentatonic, E4 up to E8
const E = [329.6, 370, 415.3, 493.9, 554.4];
export const SCALE = [0, 1, 2, 3].flatMap((o) => E.map((f) => f * 2 ** o));
const NAMES = ['E4', 'Fs4', 'Gs4', 'B4', 'Cs5', 'E5', 'Fs5', 'Gs5', 'B5', 'Cs6', 'E6', 'Fs6', 'Gs6', 'B6'];
const idx = (name: string) => NAMES.indexOf(name);
const N = (name: string): number => SCALE[idx(name)] ?? 440;

/** Glass: a bright click and a bell-ish note (inharmonic partials), a long ring. */
export const GLASS = {
  lp: 6000,
  tickF: 4200,
  tickQ: 2.5,
  tickDur: 0.02,
  partials: [
    [1, 1],
    [2.76, 0.32],
    [5.4, 0.12],
  ] as const,
  decay: 2.2,
};

function noiseBuf(c: AudioContext): AudioBuffer {
  if (noise) return noise;
  noise = c.createBuffer(1, Math.floor(c.sampleRate * 0.12), c.sampleRate);
  const d = noise.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return noise;
}
function chain(c: AudioContext, o: AudioNode, lpMul = 1): BiquadFilterNode {
  const lp = c.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = vary(GLASS.lp * lpMul);
  lp.Q.value = 0.5;
  lp.connect(o);
  return lp;
}
function tick(c: AudioContext, o: AudioNode, t: number, vol: number, fMul = 1, durMul = 1) {
  const s = c.createBufferSource();
  const bp = c.createBiquadFilter();
  const g = c.createGain();
  s.buffer = noiseBuf(c);
  bp.type = 'bandpass';
  bp.frequency.value = vary(GLASS.tickF * fMul);
  bp.Q.value = GLASS.tickQ;
  const d = GLASS.tickDur * durMul;
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + d);
  s.connect(bp)
    .connect(g)
    .connect(chain(c, o, 2));
  s.start(t, Math.random() * 0.05, d + 0.01);
}
function note(c: AudioContext, o: AudioNode, t: number, f: number, dur: number, vol: number, lpMul = 1) {
  const dest = chain(c, o, lpMul);
  const len = dur * GLASS.decay;
  const pitch = vary(f, 0.012); // pitch varies less than loudness, or the key would wobble
  for (const [ratio, amp] of GLASS.partials) {
    for (const cents of [-6, 6]) {
      // two voices a few cents apart: the detune that keeps it from sounding like a test tone
      const osc = c.createOscillator();
      const g = c.createGain();
      osc.type = 'triangle';
      osc.frequency.value = pitch * ratio;
      osc.detune.value = cents;
      const pv = vary(vol * amp * 0.5);
      const pl = ratio > 1 ? len * 0.35 : len; // upper partials die first, like a struck bar
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(pv, t + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0001, t + pl);
      osc.connect(g).connect(dest);
      osc.start(t);
      osc.stop(t + pl + 0.02);
    }
  }
}

/**
 * Play one sound. `step` is how many right answers in a row came before (right climbs a step each, up to five).
 * Returns its length in ms (0 when nothing played: Sound off, or no Web Audio here).
 */
export function playSound(name: SoundName, step = 0): number {
  if (!enabled || !touched) return 0;
  try {
    const c = ac();
    if (!c || !out) return 0;
    const o = out;
    const t = c.currentTime + 0.01;
    const arp = (names: string[], gap: number, dur: number, vol: number, at = t) => {
      names.forEach((n, i) => {
        note(c, o, at + i * gap, N(n), dur, vol);
      });
    };
    switch (name) {
      case 'tap':
        tick(c, o, t, 0.05, 1.6, 0.6);
        return 60;
      case 'place':
        tick(c, o, t, 0.07);
        note(c, o, t, N('E4'), 0.09, 0.05, 0.7);
        return 120;
      case 'right': {
        const i = idx('E5') + Math.min(step, 5);
        tick(c, o, t, 0.06);
        note(c, o, t, SCALE[i] ?? N('E5'), 0.12, 0.06);
        note(c, o, t + 0.075, SCALE[i + 2] ?? N('Gs5'), 0.2, 0.06);
        return 300;
      }
      case 'wrong':
        tick(c, o, t, 0.07, 0.5, 1.4);
        note(c, o, t, N('Gs4'), 0.11, 0.06, 0.45);
        note(c, o, t + 0.09, N('E4'), 0.18, 0.055, 0.45);
        return 300;
      case 'unit':
        tick(c, o, t, 0.05);
        arp(['E5', 'Gs5', 'B5'], 0.055, 0.22, 0.05);
        return 400;
      case 'solved':
        tick(c, o, t, 0.06);
        arp(['E5', 'Fs5', 'Gs5', 'B5'], 0.07, 0.18, 0.05);
        for (const n of ['E5', 'Gs5', 'B5', 'E6']) note(c, o, t + 0.32, N(n), 0.7, 0.035);
        return 1100;
      case 'best':
        tick(c, o, t, 0.06);
        arp(['E5', 'Gs5', 'B5', 'E6'], 0.07, 0.18, 0.05);
        arp(['B6', 'Gs6', 'B6'], 0.045, 0.12, 0.022, t + 0.34);
        for (const n of ['E5', 'B5', 'E6']) note(c, o, t + 0.34, N(n), 0.6, 0.03);
        return 1000;
      case 'mastered':
        tick(c, o, t, 0.1, 0.45, 2.2); // the stamp
        note(c, o, t, N('E4'), 0.5, 0.05, 0.6);
        for (const n of ['E4', 'B4', 'Gs5']) note(c, o, t + 0.16, N(n), 1.1, 0.03);
        arp(['B5', 'Cs6', 'E6'], 0.11, 0.5, 0.04, t + 0.2);
        return 1500;
    }
  } catch {
    /* no audio here: sound is a nicety, never an error */
  }
  return 0;
}
