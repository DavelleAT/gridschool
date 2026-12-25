/* eslint-disable @typescript-eslint/unbound-method -- each is called with the node it belongs to */
// Hears what the built app plays: every sound it starts (its samples, and how long after the tap), and what comes out.
import type { Page } from '@playwright/test';

export interface Started {
  samples: number[];
  rate: number;
  /** ms from the last tap or key to the sound starting; `at`: when it starts in the audio's own time */
  late: number;
  at: number;
}
interface Ears {
  contexts: AudioContext[];
  started: { buffer: AudioBuffer; late: number; at: number }[];
  /** what came out, once `record` is on */
  record: boolean;
  out: Float32Array[];
}
declare global {
  interface Window {
    ears: Ears;
  }
}

/** Call before the page opens. */
export async function listen(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const ears: Ears = (window.ears = { contexts: [], started: [], record: false, out: [] });
    let tapped = 0;
    for (const type of ['pointerdown', 'click', 'keydown'])
      window.addEventListener(type, () => (tapped = performance.now()), true);
    const code = `registerProcessor('ear', class extends AudioWorkletProcessor {
      process([input]) { if (input[0]) this.port.postMessage(input[0].slice()); return true; }
    })`;
    const url = URL.createObjectURL(new Blob([code], { type: 'text/javascript' }));
    const Real = window.AudioContext;
    const gates = new WeakMap<BaseAudioContext, GainNode>();
    window.AudioContext = class extends Real {
      constructor(options?: AudioContextOptions) {
        super(options);
        ears.contexts.push(this);
        const gate = this.createGain();
        gates.set(this, gate);
        void this.audioWorklet.addModule(url).then(() => {
          const ear = new AudioWorkletNode(this, 'ear');
          ear.port.onmessage = ({ data }: MessageEvent<Float32Array>) => {
            if (ears.record) ears.out.push(data);
          };
          gate.connect(ear);
        });
      }
    };
    const connect = AudioNode.prototype.connect as (this: AudioNode, to: AudioNode) => AudioNode;
    AudioNode.prototype.connect = function (this: AudioNode, to: AudioNode) {
      const gate = gates.get(this.context);
      if (gate && to === this.context.destination) connect.call(this, gate);
      return connect.call(this, to);
    } as typeof AudioNode.prototype.connect;
    const start = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (this: AudioBufferSourceNode, when = 0) {
      if (this.buffer)
        ears.started.push({
          buffer: this.buffer,
          late: performance.now() - tapped,
          at: when || this.context.currentTime,
        });
      start.call(this, when);
    };
  });
}

/** The sounds started since the last time this was asked. */
export const heard = (page: Page): Promise<Started[]> =>
  page.evaluate(() =>
    window.ears.started.splice(0).map(({ buffer, late, at }) => ({
      samples: Array.from(buffer.getChannelData(0)),
      rate: buffer.sampleRate,
      late,
      at,
    })),
  );
export const contexts = (page: Page): Promise<string[]> =>
  page.evaluate(() => window.ears.contexts.map((c) => c.state));
/** The highest peak that came out since the last time this was asked; 0 for silence. */
export const loudest = (page: Page): Promise<number> =>
  page.evaluate(() => window.ears.out.splice(0).reduce((m, x) => x.reduce((a, v) => Math.max(a, Math.abs(v)), m), 0));
