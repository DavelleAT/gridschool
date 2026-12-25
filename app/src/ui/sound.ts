// Sound: off by default; Settings turns it on. The sounds are Tune (tune/): the code that draws and plays them loads
// only when Sound is on. This file only knows whether it's on, and keeps the phone's audio awake.
// Web Audio, so nothing downloads and it works offline. No audio context is made until Sound is on AND a sound is
// asked for after a tap (iOS only unlocks audio from a tap). On iPhone the session is "ambient": the silent switch
// wins, and the player's own music carries on.
import type { Cue } from './tune/player';

export type SoundName = 'tap' | 'place' | 'right' | 'wrong' | 'unit' | 'solved' | 'best' | 'mastered';

/** What a sound is about: Tune plays the number itself. */
export interface SoundOf {
  /** the number that went in; for a win, the last one */
  n?: number | undefined;
  /** a finished row, column or box: its nine numbers in reading order */
  row?: readonly number[] | undefined;
  /** right ones in a row before this one */
  step?: number | undefined;
}

let enabled = false;
let ctx: AudioContext | null = null;
let player: typeof import('./tune/player') | null = null;
let loading = false;
/** The latest sound asked for, until the code and the audio are ready. Only the latest: they never pile up. */
let next: { cues: readonly Cue[]; until: number } | null = null;

function load(): void {
  if (player || loading) return;
  loading = true;
  import('./tune/player')
    .then((m) => {
      player = m;
      if (enabled) m.begin();
      go();
    })
    // the next sound tries again
    .catch(() => undefined)
    .finally(() => {
      loading = false;
    });
}

export function setSoundEnabled(on: boolean): void {
  if (on === enabled) return;
  enabled = on;
  if (on) {
    load();
    player?.begin();
  } else {
    next = null;
    player?.hush();
  }
}

// ---------------------------------------------------------------- the phone's audio

// iOS only lets audio start from a tap: until the person has touched or pressed something, nothing is made
let touched = false;
/** When this context was first asked to start and hasn't yet; 0 when it's running. */
let asked = 0;
let renewed = false;

function make(): void {
  const AC = window.AudioContext as typeof AudioContext | undefined;
  if (!AC) return;
  try {
    const nav = navigator as Navigator & { audioSession?: { type: string } };
    if (nav.audioSession) nav.audioSession.type = 'ambient';
  } catch {
    /* not iOS 17+ */
  }
  const c = new AC();
  ctx = c;
  asked = 0;
  c.onstatechange = () => {
    if (c !== ctx) return;
    if (c.state !== 'running') player?.drop();
    go();
  };
}

/**
 * Starts the audio, or wakes it: "suspended" before the first tap, "interrupted" (iOS) after a call or a locked screen.
 * iOS can leave a context stuck there; one that hasn't started a second after it was asked is replaced, then at most
 * every ten seconds (a call may still be going on).
 */
function wake(): void {
  if (!ctx) make();
  if (!ctx || ctx.state === 'running') return;
  if (ctx.state === 'closed' || (asked && performance.now() - asked > (renewed ? 10_000 : 1000))) {
    if (ctx.state !== 'closed') void ctx.close().catch(() => undefined);
    make();
    renewed = true;
  }
  asked ||= performance.now();
  // refused: the next tap asks again
  void ctx.resume().then(go, () => undefined);
}

if (typeof window !== 'undefined') {
  const onTouch = () => {
    touched = true;
    if (enabled && ctx && ctx.state !== 'running') wake();
  };
  // iOS doesn't count a finger going down as a tap, only its coming up
  for (const type of ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown'])
    window.addEventListener(type, onTouch, { capture: true, passive: true });
}

/** iPhones and iPads have a silent mode, which turns these sounds off. An iPad says it's a Mac, but no Mac has a touchscreen. */
export const hasSilentMode = ({ userAgent, maxTouchPoints }: Pick<Navigator, 'userAgent' | 'maxTouchPoints'>) =>
  /iPhone|iPad|iPod/.test(userAgent) || (userAgent.includes('Macintosh') && maxTouchPoints > 1);

// ---------------------------------------------------------------- playing

function go(): void {
  if (ctx?.state === 'running') {
    asked = 0;
    renewed = false;
  }
  if (!next || !player || ctx?.state !== 'running') return;
  const { cues, until } = next;
  next = null;
  // sound is a nicety, never an error
  if (performance.now() <= until) player.play(ctx, cues, until).catch(() => undefined);
}

/** `ms`: how late it may still start. */
function ask(cues: readonly Cue[], ms: number): void {
  if (!enabled || !touched || typeof window === 'undefined') return;
  try {
    next = { cues, until: performance.now() + ms };
    load();
    wake();
    go();
  } catch {
    /* no audio here */
  }
}

const isWin = (name: SoundName) => name === 'solved' || name === 'best' || name === 'mastered';
/** Play one sound, if Sound is on. */
export function playSound(name: SoundName, of: SoundOf = {}): void {
  ask([{ name, ...of }], isWin(name) ? 1500 : 400);
}

/** Sound just went on: this is what it's like. The code may still be on its way. */
function first(cues: readonly Cue[]): void {
  player?.hush();
  setSoundEnabled(true);
  ask(cues, 5000);
}
/** In Settings: two right numbers and a finished row. */
export function playSample(): void {
  first([
    { name: 'right', n: 3, step: 0, at: 0.01 },
    { name: 'right', n: 5, step: 1, at: 0.31 },
    { name: 'unit', at: 0.61 },
  ]);
}
/** On Solved: the win they just missed. `n`: the last number. */
export function playSolved(n: number | undefined): void {
  first([{ name: 'solved', n }]);
}

/** The solved board has gone: its sound goes too. */
export function endWinSound(): void {
  if (next?.cues.some((q) => isWin(q.name))) next = null;
  player?.endWin();
}
