// Mastered (D-screens "mastered": B's layout, the huge headline; A's life: stickers, the stamp drawn round the
// seal, Pip dropping in, confetti). Violet, full screen. "You've got <skill>", the skill's "In short" line from its
// walkthrough, what you did (the engine's facts), then two ways on: "Next skill: <name>" and Back to Today (D11: one
// next step, not a card, a button and four more links; the Learn path is the way back into this lesson). Round 3
// (owner's pick B): the level this skill is in, as a shelf of its skills' icon stickers, fills the room above the
// buttons; it replaces the top "n of 20 mastered".
import { useEffect, useState } from 'react';
import {
  GROUPS,
  masteredSummary,
  nextLesson,
  walkthroughResume,
  type Technique,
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
import { idOf, lessonHref, lessonOf, nameOf, passRecord, spotOf } from './model';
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

  const pass = useSave((s) => passRecord(s.learn.sessions, idOf(t)));
  const sum = masteredSummary(t, frames ?? [], L, pass, spot);
  const next = nextLesson(t);
  const last = next === t;
  const name = nameOf(t);

  return (
    <div className="mst">
      <div className="mst-in">
        <div className="mst-top">
          <IconButton label="Close" href={hrefFor('learn')} className="mst-close">
            <IconClose />
          </IconButton>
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
        <LevelShelf t={t} next={last ? null : next} />
        <div className="mst-act">
          {last ? (
            <LinkButton href={hrefFor('learn')}>Back to Learn</LinkButton>
          ) : (
            <LinkButton href={lessonHref(next)}>Next skill: {nameOf(next)}</LinkButton>
          )}
          <LinkButton variant="ghost" href={hrefFor('today')}>
            Back to Today
          </LinkButton>
        </div>
      </div>
    </div>
  );
}

/** The level this skill is in, its skills as stickers on a shelf: mastered ones white with a mint tick, the next one sun,
 *  the rest outlined. Corner and Center (a side branch, in no level) show none. */
function LevelShelf({ t, next }: { t: Technique; next: Technique | null }) {
  // a string, so the selector's answer is stable between renders (a new array each time loops)
  const mastered = useSave((s) =>
    GROUPS.flatMap((g) => g[2])
      .filter((k) => lessonOf(s, k).mastered)
      .join(' '),
  )
    .split(' ')
    .filter(Boolean)
    .map((k) => Number(k) as Technique);
  const g = GROUPS.find((x) => x[2].includes(t));
  if (!g) return null;
  const [level, , skills] = g;
  const done = skills.filter((k) => mastered.includes(k)).length;
  const lit = next && skills.includes(next) && !mastered.includes(next) ? next : null;
  const state = (k: Technique) => (mastered.includes(k) ? 'is-done' : k === lit ? 'is-next' : 'is-later');
  const what = (k: Technique) => (mastered.includes(k) ? 'mastered' : k === lit ? 'next' : 'not yet');
  return (
    <div className="mst-shelf">
      <ol className="mst-shelf-row" aria-label={level}>
        {skills.map((k) => (
          <li key={k} className={state(k)}>
            <SkillIcon t={k} />
            <span className="sr-only">
              {nameOf(k)}, {what(k)}
            </span>
          </li>
        ))}
      </ol>
      <p className="mst-shelf-cap">
        <b>{level}</b> ·{' '}
        {done === skills.length ? 'all ' + String(done) : `${String(done)} of ${String(skills.length)}`} mastered
        {lit ? (
          <>
            {' '}
            · <b>{nameOf(lit)}</b> is next
          </>
        ) : null}
      </p>
    </div>
  );
}
