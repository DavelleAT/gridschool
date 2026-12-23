// Pip with behaviour (the same drawing, pipRig): watching (the eyes follow `target`), happy, wincing, pointing
// (leans its tip at `target`), cheering, sleeping after 30s with no input (idle only), and the rare new-best flip. Blinks at
// random every 3-6s, sometimes twice; each reaction has 2-3 variants. With motion off (the phone's reduced motion or
// the app's Motion switch) Pip holds still poses that change with state, with a short fade.
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { motionOn, useMotionOn } from '../motion';
import { Pip, type PipProps } from './Pip';
import { pip, type PipEvent } from './pipBus';
import type { PipPose } from './pipRig';

export const SLEEP_AFTER = 30_000;

export interface LivePipProps extends Omit<PipProps, 'still' | 'flip'> {
  /** What Pip watches (idle) or points at (pointing): a CSS selector; the middle of every match. */
  target?: string;
  /** Change it when the thing to look at may have moved (the selected square, the step). */
  cue?: unknown;
  /** Play the pose's move as Pip appears (an answer panel). */
  enter?: boolean;
}

const REACTION: Record<PipEvent, [PipPose, number]> = {
  right: ['happy', 900],
  wrong: ['wince', 1100],
  unit: ['cheering', 1400],
  solved: ['cheering', 1800],
  best: ['proud', 1500],
};

/** How far the pointing pose already leans (pipRig's tilt), and the most it leans: past this it reads as falling over,
 *  and its tip ran into the caption beside it (D23). */
const POINT_TILT = 10;
const POINT_MAX = 16;

const SPRING = 'cubic-bezier(.3,1.5,.5,1)';

type Move = [Keyframe[], number];

const hop = (h: number): Move => [
  [
    { transform: 'translateY(0) scale(1,1)' },
    { transform: 'translateY(0) scale(1.08,.86)', offset: 0.15 },
    { transform: `translateY(${String(-h)}px) scale(.96,1.05)`, offset: 0.45 },
    { transform: 'translateY(0) scale(1.06,.92)', offset: 0.75 },
    { transform: 'translateY(0) scale(1,1)' },
  ],
  480,
];

/** The body moves per pose (transform only). */
function moves(pose: PipPose, size: number): Move[] {
  const u = size / 48;
  switch (pose) {
    case 'happy':
      return [
        // a nod
        [
          [
            { transform: 'translateY(0) scale(1,1)' },
            { transform: `translateY(${String(3 * u)}px) scale(1.05,.92)`, offset: 0.25 },
            { transform: `translateY(${String(-4 * u)}px) scale(.98,1.03)`, offset: 0.6 },
            { transform: 'translateY(0) scale(1,1)' },
          ],
          440,
        ],
        hop(6 * u),
        // a tilt of the head
        [
          [
            { transform: 'rotate(0)' },
            { transform: 'rotate(9deg)', offset: 0.35 },
            { transform: 'rotate(-4deg)', offset: 0.7 },
            { transform: 'rotate(0)' },
          ],
          480,
        ],
      ];
    case 'wince':
    case 'oops':
      return [
        [
          [
            { transform: 'translateX(0) scale(1.08,.86)' },
            { transform: `translateX(${String(-3 * u)}px) scale(.98,1.02)`, offset: 0.35 },
            { transform: 'translateX(0) scale(1,1)' },
          ],
          300,
        ],
        [
          [
            { transform: 'rotate(0)' },
            { transform: 'rotate(-10deg)', offset: 0.3 },
            { transform: 'rotate(4deg)', offset: 0.65 },
            { transform: 'rotate(0)' },
          ],
          440,
        ],
      ];
    case 'cheering':
      return [
        hop(12 * u),
        [
          [
            { transform: 'translateY(0) rotate(0)' },
            { transform: `translateY(${String(-10 * u)}px) rotate(-10deg)`, offset: 0.3 },
            { transform: 'translateY(0) rotate(0)', offset: 0.55 },
            { transform: `translateY(${String(-7 * u)}px) rotate(9deg)`, offset: 0.78 },
            { transform: 'translateY(0) rotate(0)' },
          ],
          760,
        ],
      ];
    case 'proud':
      // the rarest one: a crouch, a full flip in the air, a squashy landing
      return [
        [
          [
            { transform: 'translateY(0) rotate(0deg) scale(1,1)' },
            { transform: 'translateY(0) rotate(0deg) scale(1.14,.78)', offset: 0.18 },
            { transform: `translateY(${String(-18 * u)}px) rotate(-180deg) scale(.95,1.06)`, offset: 0.46 },
            { transform: 'translateY(0) rotate(-360deg) scale(1,1)', offset: 0.76 },
            { transform: 'translateY(0) rotate(-360deg) scale(1.14,.82)', offset: 0.85 },
            { transform: 'translateY(0) rotate(-360deg) scale(1,1)' },
          ],
          1300,
        ],
      ];
    case 'pointing':
      return [
        [[{ transform: 'scale(.93,1.06)' }, { transform: 'scale(1,1)' }], 320],
        [[{ transform: `translateY(${String(-4 * u)}px)` }, { transform: 'translateY(0)' }], 320],
      ];
    default:
      return [];
  }
}

/** The cap coming off, for the poses that pop it. */
const CAP: Partial<Record<PipPose, Move>> = {
  cheering: [[{ transform: 'translate(-8px, 36px) rotate(-18deg)' }, { transform: 'none' }], 620],
  proud: [
    [
      { transform: 'translate(30px, 46px) rotate(32deg)' },
      { transform: 'translate(0, -20px) rotate(-200deg)', offset: 0.5 },
      { transform: 'none' },
    ],
    1300,
  ],
};

const pick = <T,>(list: readonly T[]): T | undefined => list[Math.floor(Math.random() * list.length)];

export function LivePip({ pose = 'idle', size = 52, target, cue, enter, className, ...rest }: LivePipProps) {
  const box = useRef<HTMLSpanElement>(null);
  const lean = useRef<HTMLSpanElement>(null);
  const [reaction, setReaction] = useState<{ pose: PipPose; ms: number; n: number } | null>(null);
  const [asleep, setAsleep] = useState(false);
  // only a Pip with nothing to say nods off: never while it cheers, points or thinks (D23: it slept through praise)
  const shown: PipPose = asleep && !reaction && pose === 'idle' ? 'sleeping' : (reaction?.pose ?? pose);

  useEffect(
    () =>
      pip.on((e) => {
        const [p, ms] = REACTION[e];
        setAsleep(false);
        setReaction((r) => ({ pose: p, ms, n: (r?.n ?? 0) + 1 }));
      }),
    [],
  );
  useEffect(() => {
    if (!reaction) return;
    const t = window.setTimeout(() => {
      setReaction(null);
    }, reaction.ms);
    return () => {
      window.clearTimeout(t);
    };
  }, [reaction]);

  // asleep after 30s with no tap or key; any tap or key wakes it
  useEffect(() => {
    let t = 0;
    const wait = () => {
      window.clearTimeout(t);
      t = window.setTimeout(() => {
        setAsleep(true);
      }, SLEEP_AFTER);
    };
    const poke = () => {
      setAsleep(false);
      wait();
    };
    wait();
    document.addEventListener('pointerdown', poke, true);
    document.addEventListener('keydown', poke, true);
    return () => {
      window.clearTimeout(t);
      document.removeEventListener('pointerdown', poke, true);
      document.removeEventListener('keydown', poke, true);
    };
  }, []);

  // the move for a new pose or a new reaction
  const was = useRef<PipPose | null>(null);
  const n = reaction?.n ?? 0;
  useLayoutEffect(() => {
    const prev = was.current;
    was.current = shown;
    const el = box.current;
    if (!el || typeof el.animate !== 'function') return;
    if (prev === null && !enter) return;
    el.getAnimations({ subtree: true }).forEach((a) => {
      if (a.id === 'pip') a.cancel();
    });
    const run = (on: Element, [frames, duration]: Move, easing: string) => {
      on.animate(frames, { duration, easing }).id = 'pip';
    };
    if (!motionOn()) {
      run(el, [[{ opacity: 0.35 }, { opacity: 1 }], 180], 'ease-out');
      return;
    }
    if (prev === 'sleeping' && shown !== 'sleeping') {
      // waking: a stretch
      run(el, [[{ transform: 'scale(.9,1.14)' }, { transform: 'scale(1,1)' }], 560], SPRING);
      return;
    }
    const move = pick(moves(shown, size));
    if (move) run(el, move, shown === 'proud' ? 'ease-in-out' : 'ease-out');
    const cap = el.querySelector('[data-part="cap"]');
    const fly = CAP[shown];
    if (cap && fly) run(cap, fly, 'ease-out');
  }, [shown, n, enter, size]);

  // Motion switched off with a move already under way (the switch, or a page that turns it off as it opens): stop it
  const moving = useMotionOn();
  useLayoutEffect(() => {
    const el = box.current;
    if (moving || !el || typeof el.getAnimations !== 'function') return;
    el.getAnimations({ subtree: true }).forEach((a) => {
      if (a.id === 'pip') a.cancel();
    });
  }, [moving]);

  // watching: the eyes follow the target; pointing: the tip leans at it
  useLayoutEffect(() => {
    const el = box.current,
      tip = lean.current;
    if (!el || !tip) return;
    const look = el.querySelector<SVGGElement>('[data-part="look"]');
    tip.style.transform = '';
    if (look) look.style.transform = '';
    if (!target || (shown !== 'idle' && shown !== 'pointing')) return;
    const found = [...document.querySelectorAll(target)].map((e) => e.getBoundingClientRect());
    if (!found.length) return;
    const tx = found.reduce((s, r) => s + r.left + r.width / 2, 0) / found.length;
    const ty = found.reduce((s, r) => s + r.top + r.height / 2, 0) / found.length;
    const me = el.getBoundingClientRect();
    const dx = tx - (me.left + me.width / 2),
      dy = ty - (me.top + me.height * 0.45);
    if (shown === 'pointing') {
      // the pose points up and right; mirrored for a target on the left
      const angle = (Math.atan2(Math.abs(dx), -dy) * 180) / Math.PI;
      const turn = Math.max(-POINT_TILT, Math.min(POINT_MAX, angle) - POINT_TILT);
      tip.style.transform = `${dx < 0 ? 'scaleX(-1) ' : ''}rotate(${turn.toFixed(0)}deg)`;
    } else if (look) {
      const d = Math.hypot(dx, dy) || 1;
      look.style.transform = `translate(${((dx / d) * 2.8).toFixed(1)}px, ${((dy / d) * 2.2).toFixed(1)}px)`;
    }
  }, [shown, target, cue]);

  // blinks at random, so it never ticks like a metronome
  useEffect(() => {
    let t = 0;
    const next = () => {
      t = window.setTimeout(
        () => {
          const eyes = box.current?.querySelector('[data-part="eyes"]');
          if (eyes && typeof eyes.animate === 'function' && motionOn() && !document.hidden) {
            const once = [{ transform: 'scaleY(1)' }, { transform: 'scaleY(.1)' }, { transform: 'scaleY(1)' }];
            eyes.animate(once, { duration: 150, iterations: Math.random() < 0.2 ? 2 : 1 });
          }
          next();
        },
        3000 + Math.random() * 3000,
      );
    };
    next();
    return () => {
      window.clearTimeout(t);
    };
  }, []);

  return (
    <span className={'pip-live' + (className ? ' ' + className : '')} ref={box} data-state={shown}>
      <span className="pip-lean" ref={lean}>
        <Pip pose={shown} size={size} {...rest} />
      </span>
    </span>
  );
}
