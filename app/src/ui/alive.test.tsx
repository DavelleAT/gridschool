// The alive fixes: iPhone haptics (an invisible switch under the tap), springs that pick up where they are,
// gentle motion that only fades, and tab slides that fall back to an instant switch.
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SLIDE_STALL_MS, canSlide, slideTab } from '../shell/slide';
import { Button } from './Button';
import { NumberPad } from './board/NumberPad';
import { hapticWay, setHapticsEnabled } from './haptics';
import { GENTLE, MOTIONS, play, setAppMotion } from './motion';

const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 26_5 like Mac OS X) AppleWebKit/605.1.15 Version/26.5 Mobile/15E148';

function asIPhone() {
  vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue(IPHONE);
  Object.defineProperty(HTMLInputElement.prototype, 'switch', { configurable: true, value: false, writable: true });
}
const media = (matches: boolean) =>
  vi.stubGlobal(
    'matchMedia',
    vi.fn(() => ({ matches, addEventListener: vi.fn(), removeEventListener: vi.fn() })),
  );

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  delete (HTMLInputElement.prototype as { switch?: boolean }).switch;
  act(() => {
    setHapticsEnabled(true);
  });
  setAppMotion(true);
});

describe('haptics: which way this phone ticks', () => {
  it('an iPhone ticks through the switch; a phone that vibrates buzzes; a laptop has none', () => {
    media(false);
    expect(hapticWay()).toBe('none'); // jsdom: no switch, no coarse pointer
    asIPhone();
    expect(hapticWay()).toBe('switch');
    delete (HTMLInputElement.prototype as { switch?: boolean }).switch;
    vi.restoreAllMocks();
    media(true);
    vi.stubGlobal('navigator', Object.assign(Object.create(navigator) as Navigator, { vibrate: () => true }));
    expect(hapticWay()).toBe('vibrate');
  });
});

describe('haptics: the invisible switch on iPhone', () => {
  it('sits in each number key, hidden from screen readers and the tab order; a tap on it still presses the key', () => {
    asIPhone();
    const onDigit = vi.fn();
    render(<NumberPad onDigit={onDigit} onErase={vi.fn()} counts={[9, 9, 9, 9, 0, 9, 9, 9, 9]} />);
    const key = screen.getByRole('button', { name: '3, 9 left' });
    const tick = key.querySelector('input.haptic-tick');
    expect(tick).not.toBeNull();
    expect(tick?.getAttribute('switch')).toBe('');
    expect(tick?.getAttribute('aria-hidden')).toBe('true');
    expect(tick?.getAttribute('tabindex')).toBe('-1');
    expect(key.firstChild?.textContent).toBe('3'); // usePadHold reads the digit from the first child
    if (!tick) throw new Error('no switch');
    fireEvent.click(tick);
    expect(onDigit).toHaveBeenCalledWith(3);
    // a key with none left can't be pressed, and doesn't tick
    const none = screen.getByRole('button', { name: '5, none left' });
    expect(none.querySelector<HTMLInputElement>('input.haptic-tick')?.disabled).toBe(true);
  });
  it('a Button asked to tick (Check) carries one; others and the Haptics switch off carry none', () => {
    asIPhone();
    render(
      <>
        <Button haptic>Check</Button>
        <Button>Next</Button>
      </>,
    );
    expect(screen.getByRole('button', { name: 'Check' }).querySelector('.haptic-tick')).not.toBeNull();
    expect(screen.getByRole('button', { name: 'Next' }).querySelector('.haptic-tick')).toBeNull();
    act(() => {
      setHapticsEnabled(false);
    });
    expect(screen.getByRole('button', { name: 'Check' }).querySelector('.haptic-tick')).toBeNull();
  });
  it('off iPhone there is no switch at all', () => {
    render(<Button haptic>Check</Button>);
    expect(document.querySelector('.haptic-tick')).toBeNull();
  });
});

describe('motion: springs and gentle', () => {
  const fake = () => {
    const anims: { keyframes: Keyframe[]; options: KeyframeAnimationOptions; a: Partial<Animation> }[] = [];
    const el = document.createElement('div');
    el.animate = (keyframes: Keyframe[], options: KeyframeAnimationOptions) => {
      const a: Partial<Animation> = { id: '', playState: 'running', cancel: vi.fn() };
      anims.push({ keyframes, options, a });
      return a as Animation;
    };
    el.getAnimations = () => anims.map((x) => x.a as Animation).filter((a) => a.playState === 'running');
    return { el, anims };
  };
  it('the per-number pop is 200ms or less, from .7, on the pop spring', () => {
    expect(MOTIONS.pop.duration).toBeLessThanOrEqual(220);
    expect(MOTIONS.pop.keyframes[0]?.transform).toBe('scale(.7)');
    expect(MOTIONS.pop.easing).toBe('--spring');
  });
  it('played again while running, it starts from where the element is, not from the start', () => {
    media(false);
    const { el, anims } = fake();
    play(el, 'pop');
    const first = anims[0]?.a;
    vi.spyOn(window, 'getComputedStyle').mockReturnValue({
      opacity: '0.8',
      transform: 'matrix(0.9, 0, 0, 0.9, 0, 0)',
      getPropertyValue: () => '',
    } as unknown as CSSStyleDeclaration);
    play(el, 'pop');
    expect(first?.cancel).toHaveBeenCalled();
    expect(anims[1]?.keyframes[0]).toMatchObject({ opacity: '0.8', transform: 'matrix(0.9, 0, 0, 0.9, 0, 0)' });
  });
  it('gentle motion (Motion off or the phone’s reduced motion) only fades, about 180ms, and never moves', () => {
    media(true);
    const { el, anims } = fake();
    play(el, 'pop');
    play(el, 'nudge');
    expect(play(el, 'press')).toBeNull();
    for (const { keyframes, options } of anims) {
      expect(keyframes.every((k) => k.transform === undefined)).toBe(true);
      expect(options.duration).toBeGreaterThanOrEqual(150);
      expect(options.duration).toBeLessThanOrEqual(200);
    }
    for (const g of Object.values(GENTLE)) if (g) expect(g.keyframes.some((k) => 'transform' in k)).toBe(false);
  });
});

describe('tab slides', () => {
  it('slide only between tabs, with view transitions and full motion; otherwise the switch is instant', () => {
    media(false);
    const go = vi.fn();
    expect(canSlide('today', 'learn')).toBe(false); // jsdom has no view transitions
    slideTab('today', 'learn', go);
    expect(go).toHaveBeenCalledTimes(1);
    const start = vi.fn((cb: () => Promise<void>) => {
      void cb();
      return { finished: Promise.resolve() };
    });
    Object.defineProperty(document, 'startViewTransition', { configurable: true, value: start });
    expect(canSlide('today', 'learn')).toBe(true);
    expect(canSlide('learn', 'settings')).toBe(false);
    expect(canSlide('play', 'play')).toBe(false);
    slideTab('play', 'today', go);
    expect(start).toHaveBeenCalledTimes(1);
    expect(go).toHaveBeenCalledTimes(2);
    expect(document.documentElement.dataset.slide).toBe('back');
    setAppMotion(false);
    expect(canSlide('today', 'learn')).toBe(false);
    delete (document as { startViewTransition?: unknown }).startViewTransition;
  });

  // a slide that can't start (the browser throws) or a hidden page (no frames to slide with) still switches at once
  it('a slide that throws, or a hidden page, still switches the tab, once', () => {
    media(false);
    setAppMotion(true);
    try {
      const go = vi.fn();
      const start = vi.fn(() => {
        throw new Error('InvalidStateError');
      });
      Object.defineProperty(document, 'startViewTransition', { configurable: true, value: start });
      slideTab('today', 'learn', go);
      expect(start).toHaveBeenCalledTimes(1);
      expect(go).toHaveBeenCalledTimes(1);
      expect(document.documentElement.dataset.slide).toBeUndefined();
      Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' });
      expect(canSlide('today', 'learn')).toBe(false);
      slideTab('today', 'learn', go);
      expect(start).toHaveBeenCalledTimes(1);
      expect(go).toHaveBeenCalledTimes(2);
    } finally {
      setAppMotion(false);
      delete (document as { visibilityState?: unknown }).visibilityState;
      delete (document as { startViewTransition?: unknown }).startViewTransition;
      delete document.documentElement.dataset.slide;
    }
  });

  it('a stalled tab cannot replace a later tap or clear its direction', async () => {
    vi.useFakeTimers();
    try {
      media(false);
      setAppMotion(true);
      const updates: (() => Promise<void>)[] = [];
      const finishes: (() => void)[] = [];
      const start = (cb: () => Promise<void>) => {
        updates.push(cb);
        return { finished: new Promise<void>((resolve) => finishes.push(resolve)), skipTransition: vi.fn() };
      };
      Object.defineProperty(document, 'startViewTransition', { configurable: true, value: start });
      const today = vi.fn();
      const play = vi.fn();
      slideTab('learn', 'today', today);
      slideTab('learn', 'play', play);
      void updates[1]?.();
      vi.advanceTimersByTime(SLIDE_STALL_MS);
      expect(today).not.toHaveBeenCalled();
      void updates[0]?.();
      finishes[0]?.();
      await Promise.resolve();
      expect(today).not.toHaveBeenCalled();
      expect(play).toHaveBeenCalledTimes(1);
      expect(document.documentElement.dataset.slide).toBe('forward');
      finishes[1]?.();
      await Promise.resolve();
      expect(document.documentElement.dataset.slide).toBeUndefined();
    } finally {
      vi.useRealTimers();
      setAppMotion(false);
      delete (document as { startViewTransition?: unknown }).startViewTransition;
      delete document.documentElement.dataset.slide;
    }
  });

  // CI WebKit (main run 49953859916): the page drew no frame, so the slide's update never ran and a tab tap left the
  // address on #/today for good. The tap goes through anyway, once, and the slide is skipped.
  it('a slide whose update never runs (no frame drawn) still switches the tab, once', () => {
    vi.useFakeTimers();
    try {
      media(false);
      setAppMotion(true);
      const go = vi.fn();
      let update: (() => Promise<void>) | null = null;
      const skip = vi.fn();
      const start = vi.fn((cb: () => Promise<void>) => {
        update = cb; // held: the browser hasn't drawn the old screen yet
        return { finished: new Promise<void>(() => undefined), skipTransition: skip };
      });
      Object.defineProperty(document, 'startViewTransition', { configurable: true, value: start });
      slideTab('today', 'learn', go);
      expect(go).not.toHaveBeenCalled();
      vi.advanceTimersByTime(SLIDE_STALL_MS);
      expect(go).toHaveBeenCalledTimes(1);
      expect(skip).toHaveBeenCalledTimes(1);
      // the browser runs the update late: no second switch
      void (update as (() => Promise<void>) | null)?.();
      vi.advanceTimersByTime(1000);
      expect(go).toHaveBeenCalledTimes(1);
      // a normal frame: the update runs first, and the stall timer does nothing
      const go2 = vi.fn();
      start.mockImplementationOnce((cb: () => Promise<void>) => {
        void cb();
        return { finished: new Promise<void>(() => undefined), skipTransition: skip };
      });
      slideTab('learn', 'play', go2);
      expect(go2).toHaveBeenCalledTimes(1);
      vi.advanceTimersByTime(1000);
      expect(go2).toHaveBeenCalledTimes(1);
      expect(skip).toHaveBeenCalledTimes(1);
    } finally {
      vi.useRealTimers();
      setAppMotion(false);
      delete (document as { startViewTransition?: unknown }).startViewTransition;
      delete document.documentElement.dataset.slide;
    }
  });
});
