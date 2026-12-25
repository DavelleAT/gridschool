// The Tune sounds, made sample by sample: every number has its own note, a finished row plays its own nine, and right
// ones in a row move a chord along underneath. Pure sums, no Web Audio: the worker, the player and the tests run the
// same code, so what's measured is what's heard.
import type { SoundName } from '../sound';

/** A sound to draw. */
export interface Ask {
  name: SoundName;
  /** the number it's about */
  n: number;
  /** right ones in a row before it */
  step: number;
  /** a finished row's nine numbers, left to right */
  row: readonly number[];
  /** which of the four takes (tap) */
  take: number;
}
type Samples = Float32Array<ArrayBuffer>;
interface Sheet {
  d: Samples;
  sr: number;
}

const TAU = Math.PI * 2;

// ---------------------------------------------------------------- parts
const rise = (n: number, len: number) => (n >= len ? 1 : 0.5 - 0.5 * Math.cos((Math.PI * n) / len));

/** One struck partial: a sine that dies away. tau is the time to fall by 8.7 dB; atk rounds the start. */
function mode({ d, sr }: Sheet, t: number, f: number, a: number, tau: number, atk: number) {
  if (f > sr * 0.45) return;
  const at = Math.round(t * sr),
    n = Math.min(d.length - at, Math.ceil(tau * 9.5 * sr)),
    k = atk * sr;
  const r = Math.exp(-1 / (tau * sr)),
    w = (TAU * f) / sr,
    c = 2 * r * Math.cos(w),
    rr = r * r;
  let y1 = 0,
    y2 = (-a * Math.sin(w)) / r;
  for (let i = 0; i < n; i++) {
    d[at + i] = (d[at + i] ?? 0) + y1 * rise(i, k);
    const y = c * y1 - rr * y2;
    y2 = y1;
    y1 = y;
  }
}

/** A breath of filtered noise: the touch at the start of a sound. The same every time. */
function puff({ d, sr }: Sheet, t: number, a: number, tau: number, fc: number, q: number, seed: number, atk: number) {
  let s = seed;
  const at = Math.round(t * sr),
    n = Math.min(d.length - at, Math.ceil(tau * 9.5 * sr)),
    k = atk * sr;
  const w = (TAU * fc) / sr,
    al = Math.sin(w) / (2 * q),
    a0 = 1 + al,
    c = Math.cos(w);
  let x1 = 0,
    x2 = 0,
    y1 = 0,
    y2 = 0;
  for (let i = 0; i < n; i++) {
    s = (s * 1664525 + 1013904223) >>> 0;
    const x = (s / 4294967296) * 2 - 1,
      y = (al * (x - x2) + 2 * c * y1 - (1 - al) * y2) / a0;
    x2 = x1;
    x1 = x;
    y2 = y1;
    y1 = y;
    d[at + i] = (d[at + i] ?? 0) + y * a * Math.exp(-i / sr / tau) * rise(i, k);
  }
}

/** A small soft room: four damped echoes and two smearing filters. */
function room({ d, sr }: Sheet, wet: number, back = 0.72) {
  const n = d.length,
    out = new Float32Array(n);
  for (const ms of [29.7, 37.1, 41.1, 43.7]) {
    const z = new Float32Array(Math.round((ms / 1000) * sr));
    let p = 0,
      lp = 0;
    for (let i = 0; i < n; i++) {
      const y = z[p] ?? 0;
      lp = y * 0.55 + lp * 0.45;
      z[p] = (d[i] ?? 0) + lp * back;
      out[i] = (out[i] ?? 0) + y * 0.25;
      if (++p === z.length) p = 0;
    }
  }
  for (const ms of [5, 1.7]) {
    const z = new Float32Array(Math.round((ms / 1000) * sr));
    let p = 0;
    for (let i = 0; i < n; i++) {
      const y = z[p] ?? 0,
        x = out[i] ?? 0;
      z[p] = x + y * 0.6;
      out[i] = y - x * 0.6;
      if (++p === z.length) p = 0;
    }
  }
  for (let i = 0; i < n; i++) d[i] = (d[i] ?? 0) + (out[i] ?? 0) * wet;
}

// ---------------------------------------------------------------- level
type Biquad = readonly [b0: number, b1: number, b2: number, a1: number, a2: number];
function biquad(x: Samples, [b0, b1, b2, a1, a2]: Biquad): Samples {
  const out = new Float32Array(x.length);
  let x1 = 0,
    x2 = 0,
    y1 = 0,
    y2 = 0;
  for (let i = 0; i < x.length; i++) {
    const s = x[i] ?? 0,
      v = b0 * s + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
    x2 = x1;
    x1 = s;
    y2 = y1;
    y1 = v;
    out[i] = v;
  }
  return out;
}
function highpass(f: number, q: number, sr: number): Biquad {
  const w = (TAU * f) / sr,
    c = Math.cos(w),
    al = Math.sin(w) / (2 * q),
    a0 = 1 + al;
  return [(1 + c) / 2 / a0, -(1 + c) / a0, (1 + c) / 2 / a0, (-2 * c) / a0, (1 - al) / a0];
}
function shelf(f: number, q: number, db: number, sr: number): Biquad {
  const A = 10 ** (db / 40),
    w = (TAU * f) / sr,
    c = Math.cos(w),
    s = 2 * Math.sqrt(A) * (Math.sin(w) / (2 * q)),
    a0 = A + 1 - (A - 1) * c + s;
  return [
    (A * (A + 1 + (A - 1) * c + s)) / a0,
    (-2 * A * (A - 1 + (A + 1) * c)) / a0,
    (A * (A + 1 + (A - 1) * c - s)) / a0,
    (2 * (A - 1 - (A + 1) * c)) / a0,
    (A + 1 - (A - 1) * c - s) / a0,
  ];
}
/** How loud it is, weighted like the ear (ITU BS.1770): the loudest 125 ms. On a phone's speaker, without the bass. */
export function loud(x: Samples, sr: number, phone: boolean): number {
  let y = biquad(biquad(x, shelf(1681.97, 0.7072, 4, sr)), highpass(38.135, 0.5003, sr));
  if (phone) y = biquad(y, highpass(400, 0.7071, sr));
  const W = Math.round(0.125 * sr);
  let s = 0,
    m = 0;
  for (let i = 0; i < y.length; i++) {
    s += (y[i] ?? 0) ** 2;
    if (i >= W) s -= (y[i - W] ?? 0) ** 2;
    if (s > m) m = s;
  }
  return 10 * Math.log10(m / W + 1e-12) - 0.691;
}
/** Halfway between a phone's speaker and headphones, so a sound is level on both. */
export const level = (x: Samples, sr: number) => (loud(x, sr, true) + loud(x, sr, false)) / 2;

export const LEVEL: Record<SoundName, number> = {
  tap: -39,
  place: -34,
  right: -32,
  wrong: -33,
  unit: -29,
  solved: -25,
  best: -25,
  mastered: -25,
};

/** Ends the sound once it's 58 dB down, fades the last of it to nothing, and sets its level. */
function finish({ d: raw, sr }: Sheet, name: SoundName): Samples {
  const d = biquad(raw, highpass(120, 0.7071, sr));
  let peak = 0;
  for (const v of d) peak = Math.max(peak, Math.abs(v));
  let end = d.length;
  while (end > 1 && Math.abs(d[end - 1] ?? 0) < peak * 0.0012) end--;
  end = Math.min(d.length, end + Math.round(0.01 * sr));
  const x = d.slice(0, end),
    tail = Math.min(end, Math.round(0.03 * sr));
  for (let i = 0; i < tail; i++) x[end - 1 - i] = (x[end - 1 - i] ?? 0) * rise(i, tail);
  const g = 10 ** ((LEVEL[name] - level(x, sr)) / 20);
  for (let i = 0; i < x.length; i++) x[i] = (x[i] ?? 0) * g;
  return x;
}

// ---------------------------------------------------------------- the notes
/** 1 to 9, in F pentatonic, so any two numbers sound well together. */
const NOTES = [349.2, 392, 440, 523.3, 587.3, 698.5, 784, 880, 1046.5];
const noteOf = (n: number) => NOTES[n - 1] ?? 587.3;
const PART = [1, 0.44, 0.17, 0.08, 0.035, 0.015];
/** A piano string under felt. */
function key(b: Sheet, t: number, f: number, a: number, ring = 1, soft = 1) {
  PART.forEach((p, k) => {
    const n = k + 1,
      ff = f * n * Math.sqrt(1 + 0.0004 * n * n),
      amp = a * p * (k ? soft : 1) * (440 / Math.max(f, 440)) ** (k * 0.5),
      tau = (0.34 * ring * (440 / f) ** 0.4) / (1 + k * 0.55);
    mode(b, t, ff, amp * 0.65, tau * 0.35, 0.005);
    mode(b, t, ff * 1.0007, amp * 0.4, tau, 0.005);
  });
  puff(b, t, a * 0.22, 0.007, 750, 0.7, Math.round(f) + 5, 0.003);
}
/** Several right in a row: the chord under your numbers moves on. */
const UNDER = [
  [440, 523.3],
  [349.2, 440],
  [293.7, 466.2],
  [392, 659.3],
] as const;
/** Tap comes in four slightly different takes, so a hundred of them never sound like a machine. */
const TAKE = [1, 1.018, 0.985, 1.007];

/** Solved, in time with the board (useWin): the numbers jump from 1.25 s, one every 0.19 s, and yours last. */
function win(b: Sheet, mine: number) {
  [349.2, 440, 523.3, 698.5].forEach((f, k) => {
    key(b, k * 0.05, f, 0.5, 1.3, 0.8);
  });
  // leaning toward home
  [466.2, 587.3].forEach((f, k) => {
    key(b, 0.68 + k * 0.05, f, 0.36, 1.1, 0.7);
  });
  [1, 2, 3, 4, 5, 6, 7, 8, 9]
    .filter((n) => n !== mine)
    .forEach((n, k) => {
      key(b, 1.3 + k * 0.19, noteOf(n), 0.5 + k * 0.015, 0.7, 0.8);
    });
  [349.2, 523.3, 880].forEach((f, k) => {
    key(b, 2.82 + k * 0.012, f, 0.42, 1.1, 0.8);
  });
  key(b, 2.82, noteOf(mine), 0.8, 1.1);
  room(b, 0.14, 0.68);
}

const MAKE: Record<SoundName, readonly [seconds: number, make: (b: Sheet, ask: Ask) => void]> = {
  tap: [
    0.15,
    (b, { take }) => {
      const v = TAKE[take] ?? 1;
      puff(b, 0, 1.3, 0.008, 900 * v, 0.8, 40 + take, 0.003);
      mode(b, 0, 520 * v, 0.5, 0.012, 0.003);
    },
  ],
  place: [
    0.7,
    (b, { n }) => {
      key(b, 0, noteOf(n), 1, 0.26, 0.7);
    },
  ],
  right: [
    1.2,
    (b, { n, step }) => {
      key(b, 0, noteOf(n), 1, 0.45);
      for (const f of UNDER[step % UNDER.length] ?? UNDER[0]) key(b, 0.006, f, 0.3, 0.45, 0.6);
    },
  ],
  wrong: [
    0.6,
    (b, { n }) => {
      // the same key with a hand on the string: it doesn't ring
      for (const [t, a] of [
        [0, 1],
        [0.115, 0.68],
      ] as const) {
        mode(b, t, noteOf(n) / (n > 5 ? 2 : 1), a, 0.03, 0.004);
        puff(b, t, a * 0.7, 0.012, 520, 0.8, 60, 0.003);
      }
    },
  ],
  unit: [
    2.2,
    (b, { row }) => {
      row.forEach((n, k) => {
        key(b, k * 0.062, noteOf(n), 0.42 + k * 0.05, k === 8 ? 0.6 : 0.4, 0.8);
      });
      for (const f of [349.2, 523.3, 698.5]) key(b, 0.496, f, 0.3, 0.6, 0.6);
    },
  ],
  solved: [
    5,
    (b, { n }) => {
      win(b, n);
    },
  ],
  best: [
    5.4,
    (b, { n }) => {
      win(b, n);
      [1046.5, 1396.9, 1760].forEach((f, k) => {
        key(b, 3.12 + k * 0.085, f, 0.42, 0.9, 0.6);
      });
      room(b, 0.05);
    },
  ],
  mastered: [
    4.4,
    (b) => {
      const chords = [
        [0, [293.7, 466.2, 587.3], 880],
        [0.34, [329.6, 392, 659.3], 1046.5],
        [0.78, [349.2, 440, 523.3, 698.5], 1396.9],
      ] as const;
      chords.forEach(([t, low, top], k) => {
        const last = k === 2;
        low.forEach((f, j) => {
          key(b, t + j * 0.014, f, 0.42, last ? 1.9 : 0.8, 0.8);
        });
        key(b, t + 0.05, top, 0.6, last ? 1.8 : 0.8, 0.7);
      });
      key(b, 1.02, 1760, 0.3, 1.6, 0.5);
      room(b, 0.2, 0.76);
    },
  ],
};

/** One sound as samples, at its level. */
export function draw(ask: Ask, sr: number): Samples {
  const [seconds, make] = MAKE[ask.name];
  const b = { d: new Float32Array(Math.ceil(seconds * sr)), sr };
  make(b, ask);
  return finish(b, ask.name);
}
