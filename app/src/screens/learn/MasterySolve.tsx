// The solve that masters a skill (D6, the owner's mock 3). The last number sends the mint wave over the board from its
// square, the coach and keys drop away, the board settles to its finished size inside its mint frame, "Solved!" pops in
// with Pip, and the "Skill mastered" sticker stamps down with a small jolt. Then the counts and the way on.
// Reduced motion: the play screen cross-fades to the finished one, then the rest fades in together. Nothing moves.
// The timings are the mock's, in ms from the last number. element.animate and not CSS, because motion off stops every
// CSS animation (base.css) and the fades still have to show. A reload shows the end state, still.
import { useLayoutEffect, useRef, type ReactNode } from 'react';
import type { Technique } from '../../engine';
import { announce } from '../../ui/announce';
import { feedback } from '../../ui/feedback';
import { easing, motionOn, play } from '../../ui/motion';
import { Pip } from '../../ui/pip/Pip';
import { SolvedMark } from '../../ui/SolvedMark';
import { LessonBoard } from './lessonBoard';
import { nameOf } from './model';
import type { PlayPiece, PlayShot } from './playShot';
import { SkillIcon } from './SkillIcon';
import type { AnyView } from './viewProps';
import './masterysolve.css';

/** When the sticker is down: the jolt, the Mastered sound and haptic, and the line a screen reader hears. */
const STAMP_MS = 1450;
const FADE_MS = 180;
const FADE_AT_MS = 300;

interface Props {
  t: Technique;
  view: AnyView;
  stats: readonly { value: string | number; label: string }[];
  /** The play screen as the last number went in; null on a reload (nothing plays). */
  shot: PlayShot | null;
  /** The lesson's header and the mistakes line, over the board. */
  head: ReactNode;
  /** What's next: the buttons. */
  children: ReactNode;
}

export function MasterySolve({ t, view, stats, shot, head, children }: Props) {
  const wrap = useRef<HTMLDivElement>(null);
  const win = useRef<HTMLDivElement>(null);
  const ghost = useRef<HTMLDivElement>(null);
  const name = nameOf(t);

  useLayoutEffect(() => {
    const board = wrap.current?.querySelector<HTMLElement>('.board');
    const layer = ghost.current;
    if (!shot || !board || !layer || !win.current || typeof board.animate !== 'function') return;
    const full = motionOn();
    const playing: Animation[] = [];
    // hidden until it starts, so nothing you can't see yet takes a tap meant for the keys
    const from = (el: Element | null | undefined, first: Keyframe, delay: number, duration: number, ease: string) => {
      if (!el) return;
      const hide = first.opacity === 0 ? { visibility: 'hidden' } : {};
      playing.push(
        el.animate([{ ...hide, ...first }, {}], { delay, duration, easing: easing(ease), fill: 'backwards' }),
      );
    };
    const leave = (p: PlayPiece, last: Keyframe, delay: number, duration: number, ease: string) => {
      const { left, top, width } = p.box;
      Object.assign(p.node.style, {
        position: 'absolute',
        left: `${String(left)}px`,
        top: `${String(top)}px`,
        width: `${String(width)}px`,
      });
      layer.append(p.node);
      playing.push(p.node.animate([{}, last], { delay, duration, easing: easing(ease), fill: 'both' }));
    };
    const at = (sel: string) => win.current?.querySelector(sel);
    const rest = [at('.mastery-stats'), at('.q-done-act')];

    if (full) {
      const r = board.getBoundingClientRect();
      const was = shot.board.box;
      board.classList.add('board-wave');
      board.querySelectorAll<HTMLElement>('.board-cell').forEach((c, i) => {
        const [dr, dc] = [Math.floor(i / 9) - Math.floor(shot.last / 9), (i % 9) - (shot.last % 9)];
        c.style.setProperty('--mastery-step', String(Math.max(Math.abs(dr), Math.abs(dc))));
        if (i === shot.last) play(c.querySelector('.board-digit'), 'pop');
      });
      const back = `translate(${String(was.left - r.left)}px, ${String(was.top - r.top)}px) scale(${String(was.width / r.width)})`;
      from(board, { transform: back, boxShadow: '0 0 0 0 var(--seen)' }, 500, 400, '--glide');
      playing.push(
        board.animate([{}, { translate: '0 3px', offset: 0.4 }, {}], {
          delay: STAMP_MS,
          duration: 180,
          easing: 'ease-out',
        }),
      );
      leave(shot.side, { opacity: 0, translate: '0 14px' }, 200, 300, '--e-in');
      from(at('.pip'), { opacity: 0, transform: 'translateY(18px) scale(0.8)' }, 950, 520, '--spring');
      from(at('.mastery-sticker'), { opacity: 0, transform: 'scale(1.55) rotate(-7deg)' }, 1350, 320, '--spring');
      for (const el of rest) from(el, { opacity: 0, translate: '0 16px' }, 1700, 420, '--glide');
      from(at('.q-done-look'), { opacity: 0, translate: '0 16px' }, 1780, 420, '--glide');
    } else {
      leave(shot.board, { opacity: 0 }, 0, FADE_MS, 'ease-out');
      leave(shot.side, { opacity: 0 }, 0, FADE_MS, 'ease-out');
      from(wrap.current, { opacity: 0 }, 0, FADE_MS, 'ease-out');
      for (const el of [at('.mastery-top'), at('.mastery-sticker'), ...rest, at('.q-done-look')])
        from(el, { opacity: 0 }, FADE_AT_MS, FADE_MS, 'ease-out');
    }
    const clear = window.setTimeout(
      () => {
        layer.replaceChildren();
      },
      full ? 520 : FADE_MS + 20,
    );
    const stamp = window.setTimeout(
      () => {
        feedback('mastered');
        announce(`Solved! Skill mastered: ${name}.`);
      },
      full ? STAMP_MS : FADE_AT_MS,
    );
    return () => {
      window.clearTimeout(clear);
      window.clearTimeout(stamp);
      layer.replaceChildren();
      for (const a of playing) a.cancel();
    };
  }, [shot, name]);

  return (
    <div className="use-finish">
      <div>
        {head}
        <div className="use-done-board" ref={wrap} inert>
          <LessonBoard view={view} label="Finished board" readOnly />
        </div>
      </div>
      <div className={'use-done mastery-solve' + (shot ? ' is-new' : '')} ref={win}>
        <div className="mastery-top">
          <h2 className="mastery-title">
            <SolvedMark />
          </h2>
          <Pip pose="cheering" size={84} />
        </div>
        <p className="mastery-sticker">
          <span className="mastery-tile">
            <SkillIcon t={t} />
          </span>
          <span>
            <b>Skill mastered</b>
            <span className="mastery-name">{name}</span>
          </span>
        </p>
        <p className="mastery-stats">
          {stats.map((x) => (
            <span key={x.label}>
              <b>{x.value}</b> {x.label}
            </span>
          ))}
          <span>That one counts.</span>
        </p>
        {children}
      </div>
      <div className="mastery-ghost" ref={ghost} aria-hidden="true" inert />
    </div>
  );
}
