// Mastered (Alive pass 3, mock sections 4 and 15): the skill replays its own pattern on a board, the last number lands
// like a stamp and a mint wave goes out from it. Then "You've mastered <skill>." and the skill's "In short" line from
// its walkthrough, and its sticker flies onto its level's shelf. Two ways on: "Next skill: <name>" and Back to Today
// (D11: one next step). Replay plays it again; nothing waits for the replay, Continue works from the first frame.
import { useCallback, useEffect, useRef, useState } from 'react';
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
import { Button, LinkButton } from '../../ui/Button';
import { IconClose } from '../../ui/icons';
import { IconButton } from '../../ui/IconButton';
import { pip } from '../../ui/pip/pipBus';
import { useMotionOn } from '../../ui/motion';
import { Caption } from './Caption';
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
  const [run, setRun] = useState(0);
  const [ended, setEnded] = useState(false);
  const shelf = useRef<HTMLDivElement>(null);
  const board = useRef<HTMLDivElement>(null);
  const motion = useMotionOn();
  useEffect(() => {
    let live = true;
    void walkthroughResume(t, {}).then((r) => {
      if (live) setFrames(r.frames);
    });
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
    const tile = shelf.current?.querySelector<HTMLElement>('li.is-this');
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
  const sum = masteredSummary(t, frames ?? [], L, pass, spot);
  const next = nextLesson(t);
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
          <MasteredReplay
            t={t}
            runKey={run}
            label={`${name}, replayed on a board: the pattern, then the answer.`}
            onDone={onDone}
          />
        </div>
        <div className="mst-say">
          <div className="mst-words">
            {sum.recap ? (
              <p className="mst-lead">
                <Caption text={sum.recap} />
              </p>
            ) : null}
            {sum.facts.length ? (
              <ul className="mst-facts">
                {sum.facts.map((f) => (
                  <li key={f.label}>
                    <b>{f.value}</b> {f.label}
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
          <Button
            variant="ghost"
            size="sm"
            className="mst-again"
            onClick={() => {
              setRun((n) => n + 1);
            }}
          >
            Replay
          </Button>
        </div>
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
          <li key={k} className={state(k) + (k === t ? ' is-this' : '')}>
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
