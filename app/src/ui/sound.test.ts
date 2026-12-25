// Sound's switch and the phone's audio: off by default, nothing made or loaded until Sound is on and a tap has
// happened, woken after a call or a locked screen, and only the latest sound kept while it isn't ready.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Cue } from './tune/player';

const heard: { cues: readonly Cue[]; ctx: unknown }[] = [];
const loaded = vi.fn();
const hush = vi.fn();
const drop = vi.fn();
const begin = vi.fn();
vi.mock('./tune/player', () => {
  loaded();
  return {
    play: (ctx: unknown, cues: readonly Cue[]) => {
      heard.push({ cues, ctx });
      return Promise.resolve();
    },
    hush,
    drop,
    begin,
    endWin: vi.fn(),
  };
});

const made: FakeCtx[] = [];
/** How a context answers resume(): it runs, it's refused, or it's stuck and never answers. */
let answer: 'runs' | 'refused' | 'stuck' = 'runs';
class FakeCtx {
  state = 'suspended';
  onstatechange: (() => void) | null = null;
  resume = vi.fn(() => {
    if (answer === 'refused') return Promise.reject(new Error('no'));
    if (answer === 'stuck') return new Promise<void>(() => undefined);
    this.state = 'running';
    return Promise.resolve();
  });
  close = vi.fn(() => {
    this.state = 'closed';
    return Promise.resolve();
  });
  constructor() {
    made.push(this);
  }
}
const ctx = (i = made.length - 1) => {
  const c = made[i];
  if (!c) throw new Error('no audio context');
  return c;
};
const tap = () => window.dispatchEvent(new Event('pointerup'));
const names = () => heard.map((h) => h.cues.map((q) => q.name).join('+'));

let now = 0;
let sound: typeof import('./sound');
/** Lets promises and the loading of the player finish. */
const settle = async () => {
  for (let k = 0; k < 5; k++) await new Promise((r) => setTimeout(r, 0));
};
beforeEach(async () => {
  vi.resetModules();
  heard.length = made.length = 0;
  loaded.mockClear();
  hush.mockClear();
  drop.mockClear();
  begin.mockClear();
  answer = 'runs';
  now = 1000;
  vi.spyOn(performance, 'now').mockImplementation(() => now);
  vi.stubGlobal('AudioContext', FakeCtx);
  sound = await import('./sound');
});
afterEach(() => {
  sound.setSoundEnabled(false);
  vi.unstubAllGlobals();
});

describe('the switch', () => {
  it('is off by default: no code loaded, no audio made', async () => {
    tap();
    sound.playSound('place', { n: 4 });
    await settle();
    expect(loaded).not.toHaveBeenCalled();
    expect(made).toHaveLength(0);
  });
  it('on, it loads the code, and still makes no audio before a tap', async () => {
    sound.setSoundEnabled(true);
    sound.playSound('mastered');
    await settle();
    expect(loaded).toHaveBeenCalledTimes(1);
    expect(made).toHaveLength(0);
    tap();
    sound.playSound('place', { n: 4 });
    await settle();
    expect(made).toHaveLength(1);
    expect(heard).toEqual([{ cues: [{ name: 'place', n: 4 }], ctx: ctx() }]);
  });
  it('gets the sounds ready only while it’s on', async () => {
    sound.setSoundEnabled(true);
    sound.setSoundEnabled(false);
    await settle();
    expect(begin).not.toHaveBeenCalled();
    sound.setSoundEnabled(true);
    expect(begin).toHaveBeenCalledTimes(1);
  });
  it('off again, everything stops', async () => {
    sound.setSoundEnabled(true);
    await settle();
    sound.setSoundEnabled(false);
    expect(hush).toHaveBeenCalled();
    tap();
    sound.playSound('tap');
    await settle();
    expect(heard).toHaveLength(0);
  });
  it('going on in Settings plays two right numbers and a finished row, though the code is still loading', async () => {
    tap();
    sound.playSample();
    // in the tap itself, which is when an iPhone allows it
    expect(ctx().resume).toHaveBeenCalled();
    now += 2000;
    await settle();
    expect(names()).toEqual(['right+right+unit']);
  });
  it('leaves the player’s music alone: the ambient session', async () => {
    const audioSession = { type: 'auto' };
    vi.stubGlobal('navigator', Object.create(navigator, { audioSession: { value: audioSession } }));
    sound.setSoundEnabled(true);
    tap();
    sound.playSound('tap');
    await settle();
    expect(audioSession.type).toBe('ambient');
  });
});

describe('silent mode', () => {
  const MAC = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/26.5 Safari/605.1.15';
  it.each([
    ['iPhone', 'Mozilla/5.0 (iPhone; CPU iPhone OS 26_5 like Mac OS X) AppleWebKit/605.1.15', 5, true],
    ['iPad', 'Mozilla/5.0 (iPad; CPU OS 26_5 like Mac OS X) AppleWebKit/605.1.15', 5, true],
    ['iPad calling itself a Mac', MAC, 5, true],
    ['Mac', MAC, 0, false],
    ['Android phone', 'Mozilla/5.0 (Linux; Android 16; Pixel 10) Chrome/143.0 Mobile Safari/537.36', 5, false],
    ['Windows laptop with a touchscreen', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/143.0', 10, false],
  ])('%s', (_, userAgent, maxTouchPoints, has) => {
    expect(sound.hasSilentMode({ userAgent, maxTouchPoints })).toBe(has);
  });
});

describe('waking the audio', () => {
  beforeEach(async () => {
    sound.setSoundEnabled(true);
    tap();
    sound.playSound('tap');
    await settle();
    heard.length = 0;
    ctx().resume.mockClear();
  });

  it.each(['suspended', 'interrupted'])('wakes from %s at the next tap, and plays', async (state) => {
    ctx().state = state;
    tap();
    expect(ctx().resume).toHaveBeenCalled();
    sound.playSound('right', { n: 7 });
    await settle();
    expect(names()).toEqual(['right']);
    expect(made).toHaveLength(1);
  });
  it('a refused wake is asked again at the next tap', async () => {
    ctx().state = 'interrupted';
    answer = 'refused';
    tap();
    await settle();
    expect(ctx().resume).toHaveBeenCalledTimes(1);
    tap();
    expect(ctx().resume).toHaveBeenCalledTimes(2);
  });
  it('stuck for a second, it’s replaced; still stuck, not again for ten', async () => {
    ctx().state = 'interrupted';
    answer = 'stuck';
    tap();
    now += 900;
    tap();
    expect(made).toHaveLength(1);
    now += 200;
    tap();
    expect(made).toHaveLength(2);
    expect(ctx(0).close).toHaveBeenCalled();
    expect(ctx(1).resume).toHaveBeenCalled();
    now += 5000;
    tap();
    expect(made).toHaveLength(2);
    now += 6000;
    answer = 'runs';
    tap();
    expect(made).toHaveLength(3);
    sound.playSound('place', { n: 1 });
    await settle();
    expect(heard.map((h) => h.ctx)).toEqual([ctx(2)]);
  });
  it('stopping, it drops what was playing, and keeps what the next tap asks for', async () => {
    ctx().state = 'interrupted';
    ctx().onstatechange?.();
    expect(drop).toHaveBeenCalledTimes(1);
    sound.playSound('place', { n: 2 });
    await settle();
    ctx().onstatechange?.();
    expect(drop).toHaveBeenCalledTimes(1);
    expect(names()).toEqual(['place']);
  });
  it('a win still waiting is let go when its board goes; another sound isn’t', async () => {
    answer = 'stuck';
    for (const name of ['solved', 'tap'] as const) {
      ctx().state = 'interrupted';
      sound.playSound(name);
      sound.endWinSound();
      ctx().state = 'running';
      ctx().onstatechange?.();
    }
    await settle();
    expect(names()).toEqual(['tap']);
  });
  it('waking late, it plays the latest sound only, and none that’s too old', () => {
    ctx().state = 'interrupted';
    answer = 'stuck';
    for (const n of [1, 2, 3]) sound.playSound('place', { n });
    now += 100;
    ctx().state = 'running';
    ctx().onstatechange?.();
    expect(heard.map((h) => h.cues[0]?.n)).toEqual([3]);

    ctx().state = 'interrupted';
    sound.playSound('place', { n: 4 });
    now += 500;
    ctx().state = 'running';
    ctx().onstatechange?.();
    expect(heard).toHaveLength(1);
  });
});
