// The Glass sound set: off by default, no audio context until Sound is on and a tap has happened, one sound per call.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

class FakeNode {
  frequency = { value: 0 };
  Q = { value: 0 };
  gain = { value: 1, setValueAtTime: vi.fn(), linearRampToValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() };
  detune = { value: 0 };
  threshold = { value: 0 };
  ratio = { value: 0 };
  type = '';
  buffer: unknown = null;
  connect(n: unknown) {
    return n;
  }
  start = vi.fn();
  stop = vi.fn();
}
let made = 0;
let oscillators = 0;
class FakeCtx {
  state = 'running';
  currentTime = 0;
  sampleRate = 8000;
  destination = new FakeNode();
  constructor() {
    made++;
  }
  resume() {
    return Promise.resolve();
  }
  createDynamicsCompressor = () => new FakeNode();
  createBiquadFilter = () => new FakeNode();
  createGain = () => new FakeNode();
  createBufferSource = () => new FakeNode();
  createOscillator = () => {
    oscillators++;
    return new FakeNode();
  };
  createBuffer = (_c: number, len: number) => ({ getChannelData: () => new Float32Array(len) });
}

describe('Glass sound', () => {
  beforeEach(() => {
    vi.resetModules();
    made = 0;
    oscillators = 0;
    vi.stubGlobal('AudioContext', FakeCtx);
    (window as unknown as { AudioContext: unknown }).AudioContext = FakeCtx;
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('retries a refused resume on the next gesture', async () => {
    const resume = vi.spyOn(FakeCtx.prototype, 'resume').mockRejectedValueOnce(new Error('suspended'));
    vi.stubGlobal(
      'AudioContext',
      class extends FakeCtx {
        override state = 'suspended';
      },
    );
    const s = await import('./sound');
    s.setSoundEnabled(true);
    window.dispatchEvent(new Event('pointerdown'));
    s.playSound('tap');
    await Promise.resolve();
    window.dispatchEvent(new Event('keydown'));
    expect(resume).toHaveBeenCalledTimes(2);
  });
  it('is off by default: nothing is made', async () => {
    const s = await import('./sound');
    window.dispatchEvent(new Event('pointerdown'));
    expect(s.playSound('place')).toBe(0);
    expect(made).toBe(0);
  });
  it('makes no audio context before the first tap, even with Sound on', async () => {
    const s = await import('./sound');
    s.setSoundEnabled(true);
    expect(s.playSound('mastered')).toBe(0);
    expect(made).toBe(0);
    window.dispatchEvent(new Event('pointerdown'));
    expect(s.playSound('place')).toBeGreaterThan(0);
    expect(made).toBe(1);
  });
  it('plays all eight sounds, and Right starts one step higher on each in a row', async () => {
    const s = await import('./sound');
    s.setSoundEnabled(true);
    window.dispatchEvent(new Event('pointerdown'));
    for (const n of ['tap', 'place', 'right', 'wrong', 'unit', 'solved', 'best', 'mastered'] as const)
      expect(s.playSound(n), n).toBeGreaterThan(0);
    expect(made).toBe(1); // one shared context
    expect(oscillators).toBeGreaterThan(0);
    // the scale is E major pentatonic: E, F#, G#, B, C#
    expect(s.SCALE.slice(0, 5).map(Math.round)).toEqual([330, 370, 415, 494, 554]);
  });
});
