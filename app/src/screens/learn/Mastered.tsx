// Mastered (Alive pass 3, mock sections 4 and 15): the skill replays its own pattern on a board, the last number lands
// like a stamp (when the pattern proves one) and a mint wave goes out. Then its sticker flies onto its level's shelf.
// Two ways on: "Next skill: <name>" and Back to Today (D11: one next step). The replay plays once as the screen
// opens; nothing waits for it, Continue works from the first frame.
import { Fragment, useCallback, useEffect, useRef, useState } from 'react';
import {
  GROUPS,
  masteredSummary,
  nextToMaster,
  walkthroughResume,
  type Technique,
  type WalkthroughFrame,
} from '../../engine';
import { hrefFor } from '../../shell/router';
import { useSave } from '../../save';
import { LinkButton } from '../../ui/Button';
import { IconClose } from '../../ui/icons';
import { IconButton } from '../../ui/IconButton';
import { pip } from '../../ui/pip/pipBus';
import { useMotionOn } from '../../ui/motion';
import { MasteredReplay } from './MasteredReplay';
import type { StageProps } from './Lesson';
import { idOf, lessonHref, lessonOf, nameOf, passRecord, spotOf } from './model';
import { SkillIcon } from './SkillIcon';
import './mastered.css';

export default function Mastered({ t }: StageProps) {
  const L = useSave((s) => lessonOf(s, t));
  const spot = useSave((s) => spotOf(s, t));
  // the cheer plays once, the first time Mastered opens after mastering (the lesson clears it on entering)
  const [cheer] = useState(() => !!L.cheer);
  const [frames, setFrames] = useState<WalkthroughFrame[] | null>(null);
  const [ended, setEnded] = useState(false);
  const shelf = useRef<HTMLDivElement>(null);
  const board = useRef<HTMLDivElement>(null);
  const motion = useMotionOn();
  useEffect(() => {
    let live = true;
    void walkthroughResume(t, {}).then(
      (r) => {
        if (live) setFrames(r.frames);
      },
      () => {
        /* MasteredReplay offers retry. */
      },
    );
    return () => {
      live = false;
    };
  }, [t]);
  // the replay's own stamp sounds the Mastered chord (MasteredReplay); the cheer is Pip's and the haptic's
  useEffect(() => {
    if (cheer) pip.react('solved');
  }, [cheer]);

  // the sticker flies from the board onto its place on the shelf (transform only), once the replay ends
  const onDone = useCallback(() => {
    setEnded(true);
    const tile = shelf.current?.querySelector<HTMLElement>('li.is-this .mst-tile');
    const from = board.current?.getBoundingClientRect();
    if (!tile || !from || !motion) return;
    const to = tile.getBoundingClientRect();
    tile.animate(
      [
        {
          transform: `translate(${String(from.left + from.width / 2 - to.left - to.width / 2)}px, ${String(from.top + from.height / 2 - to.top - to.height / 2)}px) scale(2.4) rotate(-12deg)`,
        },
        { transform: 'none' },
      ],
      { duration: 620, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)' },
    );
  }, [motion]);

  const pass = useSave((s) => passRecord(s.learn.sessions, idOf(t)));
  const lessons = useSave((s) => s.learn.lessons);
  const isMastered = (k: Technique) => !!lessons[idOf(k)]?.mastered;
  const sum = masteredSummary(t, frames ?? [], L, pass, spot, isMastered);
  // the next skill not mastered yet (C13), not just the next in order
  const next = nextToMaster(t, isMastered);
  const last = next === t;
  const name = nameOf(t);

  return (
    <div className="mst">
      <div className="mst-in">
        <div className="mst-top">
          <h1 className="mst-hx" id="screen-title" tabIndex={-1}>
            You’ve mastered <span className="mst-mk">{name}</span>
          </h1>
          <IconButton label="Close" href={hrefFor('learn')} className="mst-close">
            <IconClose />
          </IconButton>
        </div>
        <div className="mst-replay" ref={board}>
          <MasteredReplay t={t} name={name} onDone={onDone} />
        </div>
        {sum.facts.length ? (
          <ul className="mst-facts">
            {sum.facts.map((f) => (
              <li key={f.label}>
                <b>{f.value}</b> {f.label}
              </li>
            ))}
          </ul>
        ) : null}
        <div ref={shelf} className={'mst-shelf-wrap' + (ended ? ' is-ended' : '')}>
          <LevelShelf t={t} next={last ? null : next} />
        </div>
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

// long words get a smaller size, so a name wraps between words only, never inside one
const sizeOf = (name: string) => {
  const long = Math.max(...name.split(' ').map((w) => w.length));
  return long >= 10 ? ' is-xlong' : long >= 8 ? ' is-long' : '';
};

/** The level this skill is in, its skills as named stickers on a shelf: mastered ones white, the next one sun,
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
          <li key={k} className={state(k) + (k === t ? ' is-this' : '')}>
            <span className="mst-tile">
              <SkillIcon t={k} />
            </span>
            <span className={'mst-name' + sizeOf(nameOf(k))} aria-hidden="true">
              {nameOf(k)
                .split(' ')
                .map((w, i) => (
                  <Fragment key={i}>
                    {i ? ' ' : ''}
                    <span>{w}</span>
                  </Fragment>
                ))}
            </span>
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
