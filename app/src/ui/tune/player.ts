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

const kept = new Map<string, Promise<AudioBuffer>>();
let keptRate = 0;
function bufferOf(c: AudioContext, ask: Ask): Promise<AudioBuffer> {
  if (keptRate !== c.sampleRate) kept.clear();
  keptRate = c.sampleRate;
  const id = [ask.name, ask.n, ask.step, ask.take].join();
  const had = kept.get(id);
  if (had) return had;
  const made = drawn(ask, c.sampleRate).then((x) => {
    const buffer = c.createBuffer(1, x.length, c.sampleRate);
    buffer.copyToChannel(x, 0);
    return buffer;
  });
  // a finished row or a win is heard once and is long: only the short ones stay
  if (ask.name !== 'unit' && !isWin(ask.name)) {
    kept.set(id, made);
    made.catch(() => kept.delete(id));
  }
  return made;
}

let stocked = 0;
/** The short sounds, one at a time, so the one a finger asks for never waits behind more than one of them. */
async function stock(c: AudioContext) {
  if (stocked === c.sampleRate) return;
  stocked = c.sampleRate;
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
    if (stocked !== c.sampleRate) return;
    await bufferOf(c, ask);
    if (noWorker) await new Promise((r) => setTimeout(r, 12));
  }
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
/** Plays these together, unless they're only ready after `until` (performance.now): late is worse than silent. */
export async function play(c: AudioContext, cues: readonly Cue[], until: number): Promise<void> {
  const mine = turn;
  const ready = Promise.all(cues.map((q) => bufferOf(c, askOf(q))));
  void stock(c).catch(() => undefined);
  const buffers = await ready;
  if (mine !== turn || c.state !== 'running' || performance.now() > until) return;
  endWin();
  cues.forEach((q, i) => {
    const buffer = buffers[i];
    if (buffer) start(c, buffer, isWin(q.name), q.at ?? 0);
  });
}

/** A win still playing bows out: something else was asked for, or its board has gone. */
export function endWin(): void {
  for (const v of voices) if (v.win) fade(v, 0.25);
}
/** Everything stops, and nothing on its way starts. */
export function hush(): void {
  turn++;
  for (const v of voices) fade(v, 0.04);
}
