// The alive fixes: iPhone haptics (an invisible switch under the tap), springs that pick up where they are,
// gentle motion that only fades, and the tab bar's green square.
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Button } from './Button';
import { NumberPad } from './board/NumberPad';
import { hapticWay, setHapticsEnabled } from './haptics';
import { GENTLE, MOTIONS, play, setAppMotion } from './motion';
import { TabBar } from './TabBar';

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
    render(<NumberPad onDigit={onDigit} onErase={vi.fn()} finished={new Set([5])} dimFinished />);
    const key = screen.getByRole('button', { name: '3' });
    const tick = key.querySelector('input.haptic-tick');
    expect(tick).not.toBeNull();
    expect(tick?.getAttribute('switch')).toBe('');
    expect(tick?.getAttribute('aria-hidden')).toBe('true');
    expect(tick?.getAttribute('tabindex')).toBe('-1');
    expect(key.firstChild?.textContent).toBe('3'); // usePadHold reads the digit from the first child
    if (!tick) throw new Error('no switch');
    fireEvent.click(tick);
    expect(onDigit).toHaveBeenCalledWith(3);
    // a finished number's key, dimmed, can't be pressed, and doesn't tick
    const none = screen.getByRole('button', { name: '5, finished' });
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

describe('the tab bar', () => {
  const tab = (name: string) => screen.getByRole('link', { name });
  it('marks where you are with one green square, and its squares arrive only when a tab is chosen', () => {
    const { container, rerender } = render(<TabBar current="today" />);
    expect(screen.getAllByRole('link').map((a) => a.textContent)).toEqual(['Today', 'Learn', 'Play']);
    expect(tab('Today').getAttribute('aria-current')).toBe('page');
    expect(container.querySelectorAll('.is-arriving')).toHaveLength(0);
    const mark = () => container.querySelector<HTMLElement>('.tabbar-mark')?.style.getPropertyValue('--i');
    expect(mark()).toBe('0');
    rerender(<TabBar current="play" />);
    expect(mark()).toBe('2');
    expect(tab('Play').className).toContain('is-arriving');
    expect(tab('Today').hasAttribute('aria-current')).toBe(false);
  });
  it('off the three tabs (Settings) nothing is marked', () => {
    const { container } = render(<TabBar current="settings" />);
    expect(container.querySelector('.tabbar-mark')).toBeNull();
    expect(container.querySelector('[aria-current]')).toBeNull();
  });
});
