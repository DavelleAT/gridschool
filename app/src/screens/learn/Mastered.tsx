// Mastered (D-screens "mastered": B's layout, the huge headline; A's life: stickers, the stamp drawn round the
// seal, Pip dropping in, confetti). Violet, full screen. "You've got <skill>", the skill's "In short" line from its
// walkthrough, what you did (the engine's facts), the Next up card (the name alone), Next skill and Back to Today,
// then the ways back into this lesson (Watch, Practice, Spot, Use it: one row).
import { useEffect, useState } from 'react';
import {
  hasApply,
  hasSpot,
  masteredSummary,
  nextLesson,
  MAIN,
  walkthroughResume,
  type WalkthroughFrame,
} from '../../engine';
import { hrefFor } from '../../shell/router';
import { useSave } from '../../save';
import { LinkButton } from '../../ui/Button';
import { IconClose } from '../../ui/icons';
import { IconButton } from '../../ui/IconButton';
import { Pip } from '../../ui/pip/Pip';
import { feedback } from '../../ui/feedback';
import { useMotionOn } from '../../ui/motion';
import { Caption } from './Caption';
import type { StageProps } from './Lesson';
import { lessonHref, lessonOf, masteredCount, nameOf, spotOf } from './model';
import { SkillIcon } from './SkillIcon';
import './mastered.css';

// sticker digits around the stamp: digit, color, side, inset from that side, top (% of the stage, so they stay in
// it however short it gets), size, turn. Clear of the headline and of Pip and his cap (D13).
const STICKERS: [number, string, 'left' | 'right', number, number, number, number][] = [
  [7, 'sun', 'left', 6, 6, 48, -10],
  [2, 'mint', 'left', 18, 52, 42, 8],
  [5, 'pink', 'right', 10, 0, 38, -6],
];
const CONFETTI = ['var(--sun)', 'var(--pink)', 'var(--mint)', 'var(--blue)', 'var(--tang)', 'var(--white-fixed)'];

export default function Mastered({ t }: StageProps) {
  const L = useSave((s) => lessonOf(s, t));
  const spot = useSave((s) => spotOf(s, t));
  const motion = useMotionOn();
  const count = useSave(masteredCount);
  // the cheer plays once, the first time Mastered opens after mastering (the lesson clears it on entering)
  const [cheer] = useState(() => !!L.cheer);
  const [frames, setFrames] = useState<WalkthroughFrame[] | null>(null);
  useEffect(() => {
    let live = true;
    void walkthroughResume(t, {}).then((r) => {
      if (live) setFrames(r.frames);
    });
    return () => {
      live = false;
    };
  }, [t]);
  useEffect(() => {
    if (cheer) feedback('mastered');
  }, [cheer]);

  const sum = masteredSummary(t, frames ?? [], L, L.attempts, spot);
  const next = nextLesson(t);
  const last = next === t;
  const name = nameOf(t);
  // one row, named as the lesson's stage chips are, so all of it fits a small phone (re-check N2)
  // (each keeps its full name for screen readers: the short word is the start of it)
  const more: [string, string, string][] = [
    ['Watch', 'Watch it again', lessonHref(t, 'learn')],
    ['Practice', 'Practice a round', lessonHref(t, 'drill')],
    ...(hasSpot(t) ? [['Spot', 'Spot practice', lessonHref(t, 'spot')] as [string, string, string]] : []),
    ...(hasApply(t) ? [['Use it', 'Use it puzzles', lessonHref(t, 'apply')] as [string, string, string]] : []),
  ];

  return (
    <div className="mst">
      <div className="mst-in">
        <div className="mst-top">
          <IconButton label="Close" href={hrefFor('learn')} className="mst-close">
            <IconClose />
          </IconButton>
          <p className="mst-eyebrow">
            {count} of {MAIN.length} mastered
          </p>
        </div>
        <div className="mst-stage" aria-hidden="true">
          {STICKERS.map(([n, c, side, x, y, size, turn], k) => (
            <span
              key={n}
              className="mst-st"
              style={{
                [side]: x,
                top: `${String(y)}%`,
                width: size,
                height: size,
                rotate: `${String(turn)}deg`,
                background: `var(--${c})`,
                boxShadow: `0 5px 0 var(--${c}-d)`,
                animationDelay: `${String(500 + k * 90)}ms`,
              }}
            >
              {n}
            </span>
          ))}
          <div className="mst-stamp">
            <svg className="mst-circ" viewBox="0 0 236 236">
              <path d="M212 100c8 56-36 116-98 112S14 162 20 106 74 18 126 22c46 4 76 32 89 64 3 10 2 22-7 30" />
            </svg>
            <div className="mst-seal">
              <SkillIcon t={t} />
            </div>
          </div>
          <span className="mst-floor" />
          <Pip pose="cheering" size={116} className="mst-pip" />
          {cheer && motion ? (
            <span className="mst-confetti">
              {Array.from({ length: 22 }, (_, k) => {
                const a = (k * 137.5) % 360;
                const r = 70 + ((k * 53) % 90);
                return (
                  <i
                    key={k}
                    style={{
                      ['--x' as string]: `${String(Math.round(Math.cos((a * Math.PI) / 180) * r * 1.4))}px`,
                      ['--y' as string]: `${String(Math.round(-40 - Math.abs(Math.sin((a * Math.PI) / 180)) * r))}px`,
                      ['--r' as string]: `${String(((k * 97) % 540) - 270)}deg`,
                      background: CONFETTI[k % CONFETTI.length],
                      animationDelay: `${String(900 + (k % 6) * 30)}ms`,
                    }}
                    className={k % 3 === 1 ? 'is-dot' : undefined}
                  />
                );
              })}
            </span>
          ) : null}
        </div>
        <h1 className="mst-hx" id="screen-title" tabIndex={-1}>
          You’ve got <span className="mst-mk">{name}</span>
        </h1>
        {sum.recap ? (
          <p className="mst-lead">
            <Caption text={sum.recap} />
          </p>
        ) : null}
        {sum.facts.length ? (
          <ul className="mst-facts">
            {sum.facts.map((f) => (
              <li key={f.label}>
                <b>{f.value}</b>
                <span>{f.label}</span>
              </li>
            ))}
          </ul>
        ) : null}
        {last ? null : (
          <a className="mst-next" href={lessonHref(next)}>
            <span className="mst-next-ic">
              <SkillIcon t={next} />
            </span>
            <span className="mst-next-t">
              <span className="mst-next-k">Next up</span>
              <b>{nameOf(next)}</b>
            </span>
          </a>
        )}
        <div className="mst-act">
          {last ? (
            <LinkButton href={hrefFor('learn')}>Back to Learn</LinkButton>
          ) : (
            <LinkButton href={lessonHref(next)}>Next skill</LinkButton>
          )}
          <LinkButton variant="ghost" href={hrefFor('today')}>
            Back to Today
          </LinkButton>
        </div>
        <nav className="mst-more" aria-label="Go back to this lesson">
          {more.map(([label, full, href]) => (
            <a key={label} href={href} aria-label={full}>
              {label}
            </a>
          ))}
        </nav>
      </div>
    </div>
  );
}
