import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { lessonKey } from '../screens/learn/lessonKeys';
import type { Route } from '../shell/router';
import { waveAt } from './finish';
import { picture, real } from './picture';
import { kindOf, placeOf, tileOf } from './place';
import { letsGo } from './pull';
import { pushedBy, unrolls } from './puzzle';
import { current, inView, over, play, Run, settle, start } from './run';

const at = (screen: Route['screen'], ...rest: string[]): Route => ({ screen, rest });
const PHONE = { wide: false, solved: false };
const later = () => new Promise((r) => setTimeout(r, 0));

/** jsdom has no animations: these finish when told to. */
interface Fake {
  finish: () => void;
  cancelled: boolean;
  easing: string;
}
let anims: Fake[] = [];
let refuse: (t: KeyframeAnimationOptions) => boolean = () => false;
beforeEach(() => {
  anims = [];
  refuse = () => false;
  document.body.innerHTML = '<div id="root"></div>';
  Element.prototype.animate = function (_frames: unknown, t: KeyframeAnimationOptions) {
    if (refuse(t)) throw new TypeError('no such easing');
    let finish = (): void => undefined;
    const finished = new Promise<void>((ok) => (finish = ok));
    const a = { finish, finished, cancelled: false, easing: t.easing ?? '', cancel: () => (a.cancelled = true) };
    anims.push(a);
    return a as unknown as Animation;
  };
});
afterEach(() => {
  settle();
  Reflect.deleteProperty(Element.prototype, 'animate');
});

describe('which motion', () => {
  it('goes by where from and where to', () => {
    expect(kindOf(at('today'), at('learn'), PHONE)).toBe('tabs');
    expect(kindOf(at('today'), at('learn'), { wide: true, solved: false })).toBe('fade');
    for (const p of [at('play', 'game'), at('play', 'skill'), at('play', 'x', 'own.abc')]) {
      expect(kindOf(at('play'), p, PHONE)).toBe('open');
      expect(kindOf(at('today'), p, PHONE)).toBe('open');
      expect(kindOf(p, at('play'), PHONE)).toBe('close');
    }
    expect(kindOf(at('play', 'game'), at('today'), PHONE)).toBe('fade');
    expect(kindOf(at('play', 'game'), at('today'), { wide: false, solved: true })).toBe('today');
    expect(kindOf(at('learn'), at('learn', 'scan', 'watch'), PHONE)).toBe('learn');
    expect(kindOf(at('learn', 'scan', 'useit'), at('learn'), PHONE)).toBe('path');
    expect(kindOf(at('learn', 'scan', 'useit'), at('learn', 'scan', 'mastered'), PHONE)).toBe('mastered');
  });
  it("leaves a lesson's own steps to the lesson", () => {
    expect(kindOf(at('learn', 'scan', 'watch'), at('learn', 'scan', 'practice'), PHONE)).toBeNull();
  });
  it('knows a page by its place', () => {
    expect(placeOf(at('play', 'game'), 2)).toBe('2');
    expect(placeOf(at('play', 'skill'), 2)).toBe('skill');
    expect(placeOf(at('play', 'x', 'own.abc'), 2)).toBe('own.abc');
    expect(placeOf(at('play'), 2)).toBeNull();
    expect(tileOf(at('learn', 'scan', 'useit'))).toBe('scan');
    expect(tileOf(at('learn', 'checkpoint', 'b'))).toBe('check-b');
    expect(tileOf(at('learn'))).toBeNull();
  });
});

describe('places', () => {
  it('puts one box over another', () => {
    expect(over({ x: 10, y: 20, w: 100, h: 50 }, { x: 0, y: 0, w: 50, h: 50 })).toBe(
      'translate(-10px, -20px) scale(0.5, 1)',
    );
  });
  it('takes a place for there only when most of it shows', () => {
    const h = window.innerHeight;
    expect(inView({ x: 0, y: h - 80, w: 100, h: 100 })).toBe(true);
    expect(inView({ x: 0, y: h - 40, w: 100, h: 100 })).toBe(false);
    expect(inView({ x: 0, y: -60, w: 100, h: 100 })).toBe(false);
    expect(inView({ x: -80, y: 0, w: 100, h: 100 })).toBe(false);
    expect(inView({ x: 0, y: 0, w: 0, h: 0 })).toBe(false);
  });
  it('unrolls a new board only from its own three rows', () => {
    const board = Array.from({ length: 81 }, (_, i) => String((i * 7) % 10)).join('');
    const six = [0, 1, 2].map((r) => board.slice(r * 9 + 3, r * 9 + 9)).join('');
    expect(unrolls(board.slice(0, 27), board)).toBe(true);
    expect(unrolls(six, board)).toBe(true);
    expect(unrolls(board.slice(9, 36), board)).toBe(false);
    // not dealt yet
    expect(unrolls('0'.repeat(27), '0'.repeat(81))).toBe(false);
  });
  it('pushes the page away from the board as it grows', () => {
    const hub = { x: 20, y: 200, w: 100, h: 100 },
      big = { x: 0, y: 50, w: 400, h: 400 };
    expect(pushedBy({ x: 0, y: 100, w: 400, h: 50 }, hub, big)).toBe('translate(0px, -174px)');
    expect(pushedBy({ x: 0, y: 320, w: 400, h: 50 }, hub, big)).toBe('translate(0px, 174px)');
    expect(pushedBy({ x: 140, y: 210, w: 200, h: 50 }, hub, big)).toBe('translate(304px, 0px)');
  });
  it('lets go of a pulled board far down or with a flick, never on the way back up', () => {
    expect(letsGo(121, 0)).toBe(true);
    expect(letsGo(100, 0)).toBe(false);
    expect(letsGo(40, 0.6)).toBe(true);
    expect(letsGo(20, 2)).toBe(false);
    expect(letsGo(200, -0.5)).toBe(false);
  });
  it("follows the green's edge", () => {
    expect(waveAt(0, 390, 844)).toBe(0);
    const times = [100, 300, 600, 900].map((far) => waveAt(far, 390, 844));
    expect(times).toEqual(times.toSorted((a, b) => a - b));
    expect(times.at(-1)).toBeLessThanOrEqual(900);
  });
});

describe('a run', () => {
  it('ends when everything has moved, and puts everything back', async () => {
    const el = document.body.appendChild(document.createElement('p'));
    el.style.overflow = 'auto';
    const run = start('x');
    const extra = run.add(document.createElement('div'));
    run.hold(el, { overflow: 'visible', color: 'red' });
    run.move(el, [{ opacity: 0 }, { opacity: 1 }], { ms: 100 }, true);
    run.go();
    expect(current()).toBe(run);
    expect(extra.isConnected).toBe(true);
    anims[0]?.finish();
    await later();
    expect(current()).toBeNull();
    expect(extra.isConnected).toBe(false);
    expect(el.getAttribute('style')).toBe('overflow: auto;');
  });
  it('gives way to the next one', () => {
    const one = start('one');
    one.move(document.body, [{ opacity: 0 }, {}], { ms: 100 });
    const two = start('two');
    expect(one.ended).toBe(true);
    expect(anims[0]?.cancelled).toBe(true);
    expect(current()).toBe(two);
    // what comes too late for it isn't put on the page
    expect(one.add(document.createElement('i')).isConnected).toBe(false);
  });
  it('ends at once if anything in it fails', async () => {
    const run = start('x');
    const extra = run.add(document.createElement('div'));
    play(run, () => {
      throw new Error('no');
    });
    await later();
    expect(run.ended).toBe(true);
    expect(extra.isConnected).toBe(false);
  });
  it('ends even if one thing can’t be put back', () => {
    const run = new Run('x');
    const back = vi.fn();
    run.onEnd(back);
    run.onEnd(() => {
      throw new Error('no');
    });
    run.end();
    expect(back).toHaveBeenCalledOnce();
  });
  it('moves plainly where the browser has no such curve', () => {
    refuse = (t) => t.easing !== 'ease-out';
    start('x').move(document.body, [{ opacity: 0 }, {}], { ms: 100, ease: 'linear' });
    expect(anims.map((a) => a.easing)).toEqual(['ease-out']);
  });
});

describe('a picture', () => {
  it('can’t be read out, focused or mistaken for the page', () => {
    const root = document.getElementById('root') as HTMLElement;
    root.innerHTML =
      '<div class="app-frame"><h1 id="t">Play</h1><label for="n">N</label><input id="n" name="n" autofocus></div>';
    const frame = real('.app-frame');
    const pic = picture([frame]);
    document.body.append(pic.box);
    expect(pic.box.getAttribute('aria-hidden')).toBe('true');
    expect(pic.box.hasAttribute('inert')).toBe(true);
    expect(pic.box.querySelectorAll('[id], [name], [for], [autofocus]')).toHaveLength(0);
    expect(document.querySelectorAll('#t')).toHaveLength(1);
    expect(pic.of(root.querySelector('h1'))?.textContent).toBe('Play');
    // the page's own, never the copy
    expect(real('.app-frame')).toBe(frame);
  });
});

describe('the app’s keys', () => {
  it('never find a picture: not its sheet, not its buttons', () => {
    const root = document.getElementById('root') as HTMLElement;
    root.innerHTML =
      '<div class="app-frame"><main><button data-lesson-key="hint">Hint</button><button>Show me</button>' +
      '<div role="dialog" aria-modal="true"></div></main></div>';
    const pic = picture([real('.app-frame')]);
    const pressed = vi.fn();
    for (const b of pic.box.querySelectorAll('button')) {
      b.addEventListener('click', pressed);
      // jsdom lays nothing out
      b.getClientRects = () => [{}] as unknown as DOMRectList;
    }
    root.innerHTML = '';
    document.body.append(pic.box);
    expect(document.querySelector('[aria-modal]')).toBeNull();
    const left = vi.fn();
    for (const key of ['h', 's', 'Enter']) expect(lessonKey(new KeyboardEvent('keydown', { key }), left)).toBe(false);
    expect(pressed).not.toHaveBeenCalled();
    // and a sheet's picture doesn't hold the keys back
    expect(lessonKey(new KeyboardEvent('keydown', { key: 'Escape' }), left)).toBe(true);
    expect(left).toHaveBeenCalledOnce();
  });
});

describe('the app without it', () => {
  it('changes screens as it always did', async () => {
    vi.resetModules();
    vi.doMock('./engine', () => {
      throw new Error('offline');
    });
    const m = await import('./index');
    m.loadMotion();
    await later();
    expect(m.leave(at('today'), at('play'))).toBeNull();
    expect(() => {
      m.arrive(null);
      m.solving(3);
      m.sheetOpens('scan');
      m.sheetCloses('scan');
    }).not.toThrow();
    vi.doUnmock('./engine');
  });
  it('settles when the engine itself fails', async () => {
    vi.resetModules();
    const stop = vi.fn();
    vi.doMock('./engine', () => ({
      install: vi.fn(),
      settle: stop,
      leave: () => {
        throw new Error('no');
      },
    }));
    const m = await import('./index');
    m.loadMotion();
    await vi.waitFor(() => {
      expect(m.leave(at('today'), at('play'))).toBeNull();
      expect(stop).toHaveBeenCalled();
    });
    vi.doUnmock('./engine');
  });
});
