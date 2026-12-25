// Plays the Tune sounds. Loaded only when Sound is on (sound.ts). Each sound is drawn once, by a worker, and kept; the
// short ones are drawn ahead, so a tap has its sound waiting.
import type { SoundName } from '../sound';
import type { Ask } from './tune';

/** What to play, and how many seconds from now. */
export interface Cue {
  name: SoundName;
  n?: number | undefined;
  step?: number | undefined;
  row?: readonly number[] | undefined;
  at?: number;
}

/** How many chords go under right ones, and how many takes a tap has (tune.ts, which this must not load). */
const CHORDS = 4,
  TAKES = 4;
/** At most this many ring at once: even with every peak together, they stay under full level. */
const MOST = 4;
const DIGITS = [1, 2, 3, 4, 5, 6, 7, 8, 9];
const isWin = (name: SoundName) => name === 'solved' || name === 'best' || name === 'mastered';

let takes = 0;
/** A moment with no number of its own (a lesson's answer) takes the middle note. */
const askOf = ({ name, n = 5, step = 0, row = [4, 3, 9, 5, 2, 7, 8, 1, 6] }: Cue): Ask => ({
  name,
  n: name === 'tap' || name === 'unit' || name === 'mastered' ? 0 : n,
  step: name === 'right' ? step % CHORDS : 0,
  row: name === 'unit' ? row : [],
  take: name === 'tap' ? takes++ % TAKES : 0,
});

// ---------------------------------------------------------------- drawing
type Samples = Float32Array<ArrayBuffer>;
const waiting = new Map<number, { ask: Ask; rate: number; done: (x: Samples | Promise<Samples>) => void }>();
let ids = 0;
let worker: Worker | null = null;
let noWorker = typeof Worker === 'undefined';

const drawHere = async (ask: Ask, rate: number) => (await import('./tune')).draw(ask, rate);
/** No worker here, or it broke: draw on the page. */
function giveUp() {
  noWorker = true;
  worker?.terminate();
  worker = null;
  for (const { ask, rate, done } of waiting.values()) done(drawHere(ask, rate));
  waiting.clear();
}
function drawn(ask: Ask, rate: number): Promise<Samples> {
  if (!noWorker && !worker)
    try {
      worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
      worker.onmessage = ({ data }: MessageEvent<{ id: number; samples: Samples }>) => {
        waiting.get(data.id)?.done(data.samples);
        waiting.delete(data.id);
      };
      worker.onerror = giveUp;
    } catch {
      noWorker = true;
    }
  const w = worker;
  if (!w) return drawHere(ask, rate);
  return new Promise((done) => {
    const id = ids++;
    waiting.set(id, { ask, rate, done });
    w.postMessage({ id, ask, rate });
  });
}

/** The short sounds: on their way, and ready. */
const kept = new Map<string, Promise<AudioBuffer>>();
const ready = new Map<string, AudioBuffer>();
let keptRate = 0;
const idOf = (ask: Ask) => [ask.name, ask.n, ask.step, ask.take].join();
function bufferOf(rate: number, ask: Ask): Promise<AudioBuffer> {
  if (keptRate !== rate) {
    kept.clear();
    ready.clear();
  }
  keptRate = rate;
  const id = idOf(ask);
  const had = kept.get(id);
  if (had) return had;
  const made = drawn(ask, rate).then((x) => {
    const buffer = new AudioBuffer({ length: x.length, sampleRate: rate });
    buffer.copyToChannel(x, 0);
    return buffer;
  });
  // a finished row or a win is heard once and is long: only the short ones stay
  if (ask.name !== 'unit' && !isWin(ask.name)) {
    kept.set(id, made);
    made.then(
      (buffer) => {
        if (kept.get(id) === made) ready.set(id, buffer);
      },
      () => kept.delete(id),
    );
  }
  return made;
}

let stocked = 0;
let stocking = 0;
/** The short sounds, one at a time, so the one a finger asks for never waits behind more than one of them. */
async function stock(rate: number) {
  if (stocked === rate) return;
  stocked = rate;
  const mine = ++stocking;
  const each = (name: SoundName, step = 0) => DIGITS.map((n): Ask => ({ name, n, step, row: [], take: 0 }));
  const all = [
    ...Array.from({ length: TAKES }, (_, take): Ask => ({ name: 'tap', n: 0, step: 0, row: [], take })),
    ...each('right'),
    ...each('place'),
    ...each('wrong'),
    ...each('right', 1),
    ...each('right', 2),
    ...each('right', 3),
  ];
  for (const ask of all) {
    if (mine !== stocking) return;
    await bufferOf(rate, ask);
    if (noWorker) await new Promise((r) => setTimeout(r, 12));
  }
}

/** Sound is on: the short sounds are ready before the first tap, at the rate nearly every phone has. Another rate
 *  starts over when the audio is made. */
export function begin(): void {
  stock(keptRate || 48000).catch(() => undefined);
}

// ---------------------------------------------------------------- playing
interface Voice {
  c: AudioContext;
  src: AudioBufferSourceNode;
  gain: GainNode;
  win: boolean;
}
let voices: Voice[] = [];
function fade(v: Voice, seconds: number) {
  voices = voices.filter((x) => x !== v);
  const t = v.c.currentTime;
  v.gain.gain.setValueAtTime(1, t);
  v.gain.gain.linearRampToValueAtTime(0, t + seconds);
  v.src.stop(t + seconds + 0.01);
}
function start(c: AudioContext, buffer: AudioBuffer, win: boolean, at: number) {
  while (voices.length >= MOST && voices[0]) fade(voices[0], 0.03);
  const v: Voice = { c, src: c.createBufferSource(), gain: c.createGain(), win };
  v.src.buffer = buffer;
  v.src.connect(v.gain).connect(c.destination);
  v.src.onended = () => {
    voices = voices.filter((x) => x !== v);
    v.gain.disconnect();
  };
  voices.push(v);
  v.src.start(at ? c.currentTime + at : 0);
}

let turn = 0;
/** A win still being drawn plays only if nothing has been asked for since, and its board is still there. */
let wins = 0;
/** Plays these together, unless they're only ready after `until` (performance.now): late is worse than silent. */
export async function play(c: AudioContext, cues: readonly Cue[], until: number): Promise<void> {
  const win = ++wins;
  const asks = cues.map(askOf),
    rate = c.sampleRate;
  let buffers = asks.map((ask) => (keptRate === rate ? ready.get(idOf(ask)) : undefined));
  // ready ones start in the tap itself, before the board is drawn again
  if (buffers.includes(undefined)) {
    const mine = turn;
    const all = Promise.all(asks.map((ask) => bufferOf(rate, ask)));
    stock(rate).catch(() => undefined);
    buffers = await all;
    if (mine !== turn || c.state !== 'running' || (win !== wins && cues.some((q) => isWin(q.name)))) return;
  }
  if (performance.now() > until) return;
  fadeWins();
  cues.forEach((q, i) => {
    const buffer = buffers[i];
    if (buffer) start(c, buffer, isWin(q.name), q.at ?? 0);
  });
}

/** A win still playing bows out. */
function fadeWins() {
  for (const v of voices) if (v.win) fade(v, 0.25);
}
/** The win's board has gone: it bows out, or never starts. */
export function endWin(): void {
  wins++;
  fadeWins();
}
/** The audio stopped (a call, a locked screen): its clock stands still, so what's left would play on when it wakes. */
export function drop(): void {
  turn++;
  for (const v of voices) {
    v.src.stop();
    v.gain.disconnect();
  }
  voices = [];
}
/** Sound is off: everything stops, nothing on its way starts, and nothing more is drawn. */
export function hush(): void {
  turn++;
  stocking++;
  stocked = 0;
  for (const v of voices) fade(v, 0.04);
}
