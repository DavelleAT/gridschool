// Learn: your path (D-screens "learn", A's winding path). The current level's skills wind down the page on two lanes;
// (Up next: a small label over the skill's name, nothing else: owner, 12/8.)
// a green tile alone means learned (no badge, no Done line; screen readers still hear "learned"). Up next is a big
// sun tile with the Up next card beside it, locked skills are outlined with a lock. Finished levels sit above
// (tap one to see its skills), later ones below. Pip peeks over the tab pill (the shell's TabBar peek).
import { useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { CHECKPOINTS, GROUPS, MAIN, SIDE_BRANCH, T, checkpointOpen, openAfter, type Technique } from '../../engine';
import { hrefFor } from '../../shell/router';
import { useSave } from '../../save';
import { Button, LinkButton } from '../../ui/Button';
import { Chip } from '../../ui/Chip';
import { IconButton } from '../../ui/IconButton';
import { IconCheck, IconChevron, IconGear, IconLock, IconStar } from '../../ui/icons';
import { PathNode } from '../../ui/PathNode';
import { Pip } from '../../ui/pip/Pip';
import { ScreenHeader } from '../../ui/ScreenHeader';
import { useToast } from '../../ui/useToast';
import {
  checkpointRecord,
  idOf,
  lessonsOf,
  lessonOf,
  lessonStarted,
  levelDone,
  isOpen,
  masteredCount,
  nodeState,
  pathLevel,
  pathNow,
  type NodeState,
} from './model';
import { SkillIcon } from './SkillIcon';
import '../../ui/Card.css';
import './LearnPath.css';

const LEVEL_TINT = ['var(--mint)', 'var(--blue)', 'var(--grape)', 'var(--tang)'];
const TOP = 60;
const STEP = 120;
const CARD_ROOM = 70; // extra room under the current tile for the Up next card

const lessonHref = (t: Technique) => hrefFor('learn', idOf(t));

function LevelSegs({ ks, states }: { ks: Technique[]; states: NodeState[] }) {
  return (
    <span className="learn-lvl-segs" aria-hidden="true">
      {ks.map((k, i) => (
        <i key={k} className={states[i] === 'done' ? 'is-on' : states[i] === 'now' ? 'is-now' : undefined} />
      ))}
    </span>
  );
}

/**
 * A level other than the current one, as a row that opens and closes in place (fix T13): above the current level,
 * finished (a check, "All 7 learned") or moved past (its number, how many are learned, audit B9); after it, its
 * number and its skills, with a lock until its first skill opens. Open, its skills as small tiles: an open skill
 * opens its lesson; one not open yet shows a lock and isn't a link.
 */
function LevelRow({ g, later = false }: { g: number; later?: boolean }) {
  const save = useSave((s) => s);
  const [open, setOpen] = useState(false);
  const [name, , ks] = GROUPS[g] ?? ['', '', []];
  const id = `learn-lvl-${String(g)}`;
  const n = ks.filter((k) => lessonOf(save, k).mastered).length;
  const all = n === ks.length;
  const first = ks[0];
  // a later level's first skill opens once the skill before it is done (owner rule, 12/9)
  const locked = later && !(first !== undefined && isOpen(save, first));
  const sub = later
    ? n
      ? `${String(n)} of ${String(ks.length)} learned`
      : ks.length === 1
        ? '1 skill'
        : `${String(ks.length)} skills`
    : all
      ? `All ${String(ks.length)} learned`
      : `${String(n)} of ${String(ks.length)} learned`;
  return (
    <div className={'learn-row-card' + (locked ? ' learn-later' : '')}>
      <button
        type="button"
        className="learn-lvl-row"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => {
          setOpen(!open);
        }}
      >
        {all && !later ? (
          <span className="learn-lvl-n is-sm is-done" aria-hidden="true">
            <IconCheck />
          </span>
        ) : (
          <span className="learn-lvl-n is-sm" style={{ '--c': LEVEL_TINT[g] } as CSSProperties} aria-hidden="true">
            {g + 1}
          </span>
        )}
        <span className="learn-row-text">
          <b>{name}</b>
          <span>{sub}</span>
        </span>
        {locked ? (
          <span className="learn-row-lock" aria-hidden="true">
            <IconLock />
          </span>
        ) : null}
        {locked ? <span className="sr-only">, locked</span> : null}
        <span className={'learn-row-end' + (open ? ' is-open' : '')} aria-hidden="true">
          <IconChevron />
        </span>
      </button>
      {open ? (
        <ul className="learn-mini" id={id}>
          {ks.map((k) => {
            const L = lessonOf(save, k);
            const can = L.mastered || lessonStarted(L) || isOpen(save, k);
            const icon = (
              <span className="learn-mini-icon" aria-hidden="true">
                {can ? <SkillIcon t={k} /> : <IconLock />}
              </span>
            );
            const state = L.mastered ? 'learned' : can ? 'not learned yet' : 'locked';
            const cls = 'learn-mini-tile' + (L.mastered ? '' : can ? ' is-open' : ' is-locked');
            return (
              <li key={k}>
                {can ? (
                  <a className={cls} href={lessonHref(k)}>
                    {icon}
                    <span>{T[k]?.name}</span>
                    <span className="sr-only">, {state}</span>
                  </a>
                ) : (
                  <span className={cls}>
                    {icon}
                    <span>{T[k]?.name}</span>
                    <span className="sr-only">, {state}</span>
                  </span>
                )}
              </li>
            );
          })}
        </ul>
      ) : null}
    </div>
  );
}

export function LearnPath() {
  const save = useSave((s) => s);
  const g = pathLevel(save);
  const learned = masteredCount(save);
  // toward "all": the main path's skills, not the optional side branch
  const total = MAIN.length;
  const top = GROUPS.map((_, k) => k).filter((k) => g < 0 || k < g);
  const below = g < 0 ? [] : GROUPS.map((_, k) => k).filter((k) => k > g);

  return (
    <div className="learn-page">
      <ScreenHeader
        title="Your path"
        action={
          <>
            <Chip className="learn-count">
              {learned} of {total} learned
            </Chip>
            <IconButton label="Settings" href={hrefFor('settings')}>
              <IconGear />
            </IconButton>
          </>
        }
      />
      <div className="learn-row-card learn-intro">
        <a className="learn-lvl-row" href="#/intro/1">
          <span className="learn-intro-ic" aria-hidden="true">
            <IconStar />
          </span>
          <span className="learn-row-text">
            <b>How sudoku works</b>
            <span>The rules, hands-on</span>
          </span>
          <span className="learn-row-end" aria-hidden="true">
            <IconChevron />
          </span>
        </a>
      </div>
      {top.length ? (
        <div className="learn-levels">
          {top.map((k) => (
            <LevelRow key={k} g={k} />
          ))}
          {CHECKPOINTS.filter((c) => top.includes(c.level)).map((c) => (
            <CheckpointRow key={c.id} level={c.level} />
          ))}
        </div>
      ) : null}
      {g === SIDE_BRANCH.level ? null : <SideBranch />}
      {g >= 0 ? <CurrentLevel g={g} /> : <AllLearned />}
      {CHECKPOINTS.some((c) => c.level === g) ? <CheckpointRow level={g} /> : null}
      {g === SIDE_BRANCH.level ? <SideBranch /> : null}
      {below.length ? (
        <>
          <h2 className="learn-next-h">After {GROUPS[g]?.[0]}</h2>
          {below.map((k) => (
            <LevelRow key={k} g={k} later />
          ))}
        </>
      ) : null}
    </div>
  );
}

/**
 * A "Putting it together" checkpoint (audit E8): a short mixed round at the end of Basics and of Intermediate. It
 * opens once the level's skills are all done; its best score shows when it's been done. Optional.
 */
function CheckpointRow({ level }: { level: number }) {
  const save = useSave((s) => s);
  const c = CHECKPOINTS.find((x) => x.level === level);
  if (!c) return null;
  const name = GROUPS[level]?.[0] ?? '';
  const open = checkpointOpen(c, lessonsOf(save));
  const rec = checkpointRecord(save.learn.sessions, c.id);
  const sub = !open
    ? `Opens when ${name} is done`
    : rec
      ? `Best: ${String(rec.best)} of ${String(rec.of)} right first time`
      : `${name} checkpoint, ${String(c.plan.length)} questions`;
  const inner = (
    <>
      <span className={'learn-intro-ic' + (open ? '' : ' learn-cp-locked')} aria-hidden="true">
        <IconStar />
      </span>
      <span className="learn-row-text">
        <b>Putting it together</b>
        <span>{sub}</span>
      </span>
      <span className="learn-row-end" aria-hidden="true">
        {open ? <IconChevron /> : <IconLock />}
      </span>
      {open ? null : <span className="sr-only">, locked</span>}
    </>
  );
  return (
    <div className={'learn-row-card learn-cp' + (open ? '' : ' learn-later')}>
      {open ? (
        <a className="learn-lvl-row" href={hrefFor('learn', 'checkpoint', c.id)}>
          {inner}
        </a>
      ) : (
        <div className="learn-lvl-row">{inner}</div>
      )}
    </div>
  );
}

/**
 * Corner and Center marks: "Another way to take notes", an optional side branch of Basics that blocks nothing (owner,
 * 12/9, audit E4). Under Basics while it's the current level, above the current level after. Each skill opens its
 * lesson; one not open yet says what opens it.
 */
function SideBranch() {
  const save = useSave((s) => s);
  const toast = useToast();
  return (
    <section className="learn-row-card learn-side" aria-labelledby="learn-side-title">
      <div className="learn-lvl-row learn-side-head">
        <span className="learn-intro-ic learn-side-ic" aria-hidden="true">
          <SkillIcon t={SIDE_BRANCH.skills[0] ?? SIDE_BRANCH.after} />
        </span>
        <span className="learn-row-text">
          <b id="learn-side-title">{SIDE_BRANCH.name}</b>
          <span>Optional. Nothing waits on it.</span>
        </span>
      </div>
      <ul className="learn-mini">
        {SIDE_BRANCH.skills.map((k) => {
          const L = lessonOf(save, k);
          const open = L.mastered || lessonStarted(L) || isOpen(save, k);
          const before = openAfter(k);
          const status = L.mastered ? 'learned' : lessonStarted(L) ? 'started' : open ? 'open' : 'locked';
          const inner = (
            <>
              <span className={'learn-mini-icon learn-side-' + status} aria-hidden="true">
                {open ? <SkillIcon t={k} /> : <IconLock />}
              </span>
              <span>{T[k]?.name}</span>
            </>
          );
          const label = `${T[k]?.name ?? ''}, ${status === 'locked' ? `opens after ${T[before ?? k]?.name ?? ''}` : status}`;
          return (
            <li key={k}>
              {open ? (
                <a className="learn-mini-tile" href={lessonHref(k)} aria-label={label}>
                  {inner}
                </a>
              ) : (
                <button
                  type="button"
                  className="learn-mini-tile learn-side-locked-btn"
                  aria-label={label}
                  onClick={() => {
                    toast(
                      `Opens after ${T[before ?? k]?.name ?? ''}.`,
                      <Pip pose="idle" size={30} standing={false} className="learn-lock-pip" />,
                    );
                  }}
                >
                  {inner}
                </button>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function AllLearned() {
  return (
    <section className="ui-card learn-all">
      <Pip pose="cheering" size={76} />
      <div>
        <h2 className="learn-all-title">All {T.length} learned</h2>
        <p className="learn-all-line">Mixed boards from learned skills.</p>
        <LinkButton href={hrefFor('keep')}>Keep sharp</LinkButton>
      </div>
    </section>
  );
}

function CurrentLevel({ g }: { g: number }) {
  const save = useSave((s) => s);
  const [name, , ks] = GROUPS[g] ?? ['', '', []];
  const now = pathNow(save, g);
  const states = ks.map((k) => nodeState(save, k, now));
  const n = states.filter((s) => s === 'done').length;
  const ni = now === undefined ? -1 : ks.indexOf(now);
  const nextGroup = GROUPS.findIndex((_, k) => k > g && !levelDone(save, k));
  const nextFirst = GROUPS[nextGroup]?.[2][0];
  // "Then X opens" only while X is still shut (fix T20)
  const after =
    nextGroup >= 0 && !(nextFirst !== undefined && isOpen(save, nextFirst)) ? GROUPS[nextGroup]?.[0] : undefined;
  const fresh = learnedNothing(save);
  const toast = useToast();
  // a locked skill opens nothing: a small Pip says what comes first (the skill before it)
  const locked = (k: Technique) => {
    const before = openAfter(k);
    if (before !== undefined)
      toast(
        `Opens after ${T[before]?.name ?? ''}.`,
        <Pip pose="idle" size={30} standing={false} className="learn-lock-pip" />,
      );
  };

  // tile positions: two lanes, a step apart, with room under the current tile for its card
  const ys: number[] = [];
  ks.forEach((_, i) =>
    ys.push(i ? (ys[i - 1] ?? 0) + STEP + (i - 1 === ni ? CARD_ROOM : 0) : TOP + (ni === 0 ? 50 : 0)),
  );
  const endY = (ys.at(-1) ?? TOP) + STEP + (ks.length - 1 === ni ? CARD_ROOM : 0);
  const H = endY + 90;
  const xOf = (i: number) => (i % 2 ? 74 : 26);
  const pts: [number, number][] = [...ks.map((_, i): [number, number] => [xOf(i), ys[i] ?? 0]), [50, endY]];
  const seg = (a: [number, number], b: [number, number]) => {
    const h = (b[1] - a[1]) * 0.52;
    return `M${a[0]} ${a[1]}C${a[0]} ${a[1] + h} ${b[0]} ${b[1] - h} ${b[0]} ${b[1]}`;
  };
  // the solid trail runs through learned skills only, up to the first one not learned
  const lead = states.findIndex((s) => s !== 'done');
  const solidTo = lead < 0 ? pts.length - 1 : lead;
  const done = pts
    .slice(0, solidTo + 1)
    .map((p, k, a) => (k ? seg(a[k - 1] ?? p, p) : ''))
    .join('');
  const todo = pts
    .slice(solidTo)
    .map((p, k, a) => (k ? seg(a[k - 1] ?? p, p) : ''))
    .join('');

  const pathRef = useRef<HTMLDivElement>(null);
  // Learn opens with the Up next card just above the tab pill (D-screens' learn mount)
  useLayoutEffect(() => {
    const card = pathRef.current?.querySelector('.learn-upnext');
    const node = pathRef.current?.querySelector('.ui-node-now');
    if (!card || !node) return;
    const pill = document.querySelector('.tabbar');
    const room =
      (pill && getComputedStyle(pill).display !== 'none' ? pill.getBoundingClientRect().top : window.innerHeight) - 20;
    const r = card.getBoundingClientRect(),
      nr = node.getBoundingClientRect();
    const t = Math.min(r.top, nr.top) - 16,
      b = Math.max(r.bottom, nr.bottom);
    window.scrollTo({
      top: Math.max(0, Math.min(t + window.scrollY - 70, b + window.scrollY - room)),
      behavior: 'instant',
    });
  }, []);

  return (
    <section className="learn-level" aria-labelledby="learn-level-title">
      <div className="ui-card learn-lvl-card">
        <span className="learn-lvl-n" style={{ '--c': LEVEL_TINT[g] } as CSSProperties} aria-hidden="true">
          {g + 1}
        </span>
        <div className="learn-lvl-t">
          <p className="learn-micro">Level {g + 1}</p>
          <h2 className="learn-lvl-name" id="learn-level-title">
            {name}
          </h2>
        </div>
        <span className="learn-micro learn-lvl-c">
          {n} of {ks.length}
        </span>
        <div className="learn-lvl-segs-wrap" role="img" aria-label={`${n} of ${ks.length} skills learned`}>
          <LevelSegs ks={ks} states={states} />
        </div>
      </div>
      <div className="learn-path" ref={pathRef} style={{ height: H }}>
        <svg className="learn-trail" viewBox={`0 0 100 ${H}`} preserveAspectRatio="none" aria-hidden="true">
          <path d={todo} className="learn-tr-todo" vectorEffect="non-scaling-stroke" />
          {done ? <path d={done} className="learn-tr-under" vectorEffect="non-scaling-stroke" /> : null}
          {done ? <path d={done} className="learn-tr-done" vectorEffect="non-scaling-stroke" /> : null}
        </svg>
        <ol className="learn-nodes">
          {ks.map((k, i) => {
            const st = states[i] ?? 'lock';
            const right = i % 2 === 1;
            const pos = { left: `${xOf(i)}%`, top: ys[i] } as CSSProperties;
            const prev = ks[i - 1];
            return (
              <li key={k} className={`learn-node learn-node-${st}`}>
                <span className="learn-node-at" style={pos}>
                  <PathNode
                    state={st}
                    icon={<SkillIcon t={k} />}
                    name={T[k]?.name ?? ''}
                    onClick={() => {
                      window.location.hash = lessonHref(k);
                    }}
                    onLocked={() => {
                      locked(k);
                    }}
                  />
                </span>
                {st === 'now' ? (
                  <UpNext t={k} index={i} right={right} y={ys[i] ?? 0} fresh={fresh} />
                ) : (
                  <div
                    className={'learn-node-l' + (right ? ' is-r' : '') + (st === 'lock' ? ' is-lock' : '')}
                    style={{
                      top: (ys[i] ?? 0) - 22,
                      ...(right ? { right: `calc(${100 - xOf(i)}% + 50px)` } : { left: `calc(${xOf(i)}% + 50px)` }),
                    }}
                    aria-hidden="true"
                  >
                    <small>Skill {i + 1}</small>
                    {T[k]?.name}
                    {st === 'lock' ? (
                      <span>
                        {prev !== undefined && i - 1 === ni ? `Opens after ${T[prev]?.name ?? ''}` : 'Locked'}
                      </span>
                    ) : st === 'started' ? (
                      <span>Started</span>
                    ) : null}
                  </div>
                )}
              </li>
            );
          })}
        </ol>
        <div className="learn-star" style={{ top: endY }} aria-hidden="true">
          <IconStar />
        </div>
        <p className="learn-star-l" style={{ top: endY + 46 }}>
          {name} done{after ? <span>Then {after} opens</span> : null}
        </p>
      </div>
    </section>
  );
}

const learnedNothing = (s: Parameters<typeof masteredCount>[0]) =>
  masteredCount(s) === 0 && T.every((_, t) => !lessonStarted(lessonOf(s, t as Technique)));

function UpNext({
  t,
  index,
  right,
  y,
  fresh,
}: {
  t: Technique;
  index: number;
  right: boolean;
  y: number;
  fresh: boolean;
}) {
  const save = useSave((s) => s);
  const L = lessonOf(save, t);
  const started = lessonStarted(L);
  const style = { top: y - 78, ...(right ? { right: 'calc(26% + 56px)' } : { left: 'calc(26% + 56px)' }) };
  return (
    <div className={'ui-card learn-upnext' + (right ? ' is-r' : '')} style={style}>
      <p className="learn-micro">{fresh ? 'Start here' : `Up next, skill ${index + 1}`}</p>
      <p className="learn-up-name">{T[t]?.name}</p>
      {/* no Pip of its own: Pip already peeks over the tab pill on Learn (owner), one Pip at a time (re-check N7) */}
      <div className="learn-up-row">
        <Button
          onClick={() => {
            window.location.hash = lessonHref(t);
          }}
          aria-label={`${fresh ? 'Let’s go' : started ? 'Keep going' : 'Start'}: ${T[t]?.name ?? ''}`}
        >
          {fresh ? 'Let’s go' : started ? 'Keep going' : 'Start'}
        </Button>
      </div>
    </div>
  );
}
