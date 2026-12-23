// Learn (the Alive direction, section 14 and the owner's mock fixes, December 13): every level in one ruled list,
// in the engine's order (GROUPS). Each level is a header with a round badge in its color (option A: a circle, bigger
// than the lessons' rounded squares, so it never reads as a sixth lesson), its name and "n of m"; under it the
// lessons hang on a line in the level color (dashed while the level is shut). Levels open and close (the current one
// opens by default; what you open or close is remembered for the session). A lesson row is its name only: the icon
// carries the state (mint mastered, sun current and a little larger, outline not yet), and the row's accessible name
// says it. The current lesson has a compact Start, or the step that's left (C10), under its name. "Corner and center
// marks" (optional) hangs under Full notes. Each level's check sits right under its level (D9).
import { useLayoutEffect, useRef, useState } from 'react';
import { CHECKPOINTS, GROUPS, MAIN, S, SIDE_BRANCH, T, isSide, openAfter, type Technique } from '../../engine';
import { hrefFor } from '../../shell/router';
import { useSave } from '../../save';
import { LinkButton } from '../../ui/Button';
import { IconButton } from '../../ui/IconButton';
import { IconBook, IconCheck, IconChevron, IconFlag, IconGear, IconLock } from '../../ui/icons';
import { Pip } from '../../ui/pip/Pip';
import { ScreenHeader } from '../../ui/ScreenHeader';
import { useToast } from '../../ui/useToast';
import {
  checkLeadsOpen,
  checkpointRecord,
  idOf,
  checkOpen,
  lessonOf,
  lessonStarted,
  LEVEL_TONES,
  levelDone,
  masteredCount,
  nodeState,
  pathLevel,
  pathNow,
  type NodeState,
  upNext,
} from './model';
import { SkillIcon } from './SkillIcon';
import { STEP_LEFT, skillSteps } from '../today/todayModel';
import { lessonStepHref } from '../links';
import './LearnPath.css';

const lessonHref = (t: Technique) => hrefFor('learn', idOf(t));
/** What a row's state says to a screen reader (the icon shows it). */
const SAY: Record<NodeState, string> = {
  done: 'mastered',
  now: 'up next',
  started: 'started',
  open: 'open',
  lock: 'locked',
};

// which levels are open, for this session only (tap to open or close; the current one starts open)
const OPEN_KEY = 'gs.learn.open';
const readOpen = (): Record<string, boolean> => {
  try {
    return JSON.parse(sessionStorage.getItem(OPEN_KEY) ?? '{}') as Record<string, boolean>;
  } catch {
    return {};
  }
};
const writeOpen = (v: Record<string, boolean>) => {
  try {
    sessionStorage.setItem(OPEN_KEY, JSON.stringify(v));
  } catch {
    /* private mode: open state just isn't kept */
  }
};

function useLockedToast() {
  const toast = useToast();
  return (k: Technique) => {
    const before = openAfter(k);
    if (before !== undefined)
      toast(
        `Opens after ${T[before]?.name ?? ''}.`,
        <Pip pose="idle" size={30} standing={false} className="learn-lock-pip" />,
      );
  };
}

/** One lesson: its icon in the column, its name; the current one with its Start or Continue. */
function LessonRow({ t, state, onLocked }: { t: Technique; state: NodeState; onLocked: () => void }) {
  const save = useSave((s) => s);
  const name = T[t]?.name ?? '';
  const icon = (
    <span className={'learn-ic learn-ic-' + state} aria-hidden="true">
      {/* a locked lesson shows a lock (C14), as the level checks do */}
      {state === 'lock' ? <IconLock /> : <SkillIcon t={t} />}
    </span>
  );
  // the row's name says its state (the icon shows it); the text copy keeps it in the row's text too
  const label = `${name}, ${SAY[state]}`;
  const say = (
    <span className="sr-only" aria-hidden="true">
      , {SAY[state]}
    </span>
  );
  if (state === 'now') {
    const started = lessonStarted(lessonOf(save, t));
    // a started lesson's button says what's left and opens that step (C10), as Today's does
    const { left } = skillSteps(save, t);
    const go = !started ? 'Start' : left ? STEP_LEFT[left] : 'Continue';
    const goHref = started && left ? lessonStepHref(idOf(t), left) : lessonHref(t);
    return (
      <li className="learn-lesson is-now">
        {icon}
        <div className="learn-lesson-text">
          {/* the name goes where the button does (R4-C4: it opened the saved step, which can be one already done) */}
          <a className="learn-lesson-name" href={goHref} aria-label={label}>
            {name}
            {say}
          </a>
          <LinkButton className="learn-start" href={goHref} aria-label={`${go}: ${name}`}>
            {go}
          </LinkButton>
        </div>
      </li>
    );
  }
  return (
    <li className={'learn-lesson is-' + state}>
      {state === 'lock' ? (
        <button type="button" className="learn-lesson-row" onClick={onLocked} aria-label={label}>
          {icon}
          <span className="learn-lesson-name">
            {name}
            {say}
          </span>
        </button>
      ) : (
        <a className="learn-lesson-row" href={lessonHref(t)} aria-label={label}>
          {icon}
          <span className="learn-lesson-name">
            {name}
            {say}
          </span>
        </a>
      )}
    </li>
  );
}

/** Corner and Center marks: optional, hanging off Basics under Full notes; blocks nothing (owner, 12/9, 12/13). */
function SideBranch({ open, onToggle }: { open: boolean; onToggle: () => void }) {
  const save = useSave((s) => s);
  const locked = useLockedToast();
  return (
    <li className="learn-side">
      <h3 className="learn-side-h">
        <button
          type="button"
          className="learn-side-head"
          id="learn-side-title"
          aria-expanded={open}
          aria-controls="learn-side-list"
          onClick={onToggle}
        >
          {/* in the lessons' icon column, its name where theirs start (C14) */}
          <span className="learn-ic learn-ic-side" aria-hidden="true">
            <SkillIcon t={S.CORNER} />
          </span>
          <span className="learn-row-text">
            <b>{SIDE_BRANCH.name}</b>
            <span>Optional</span>
          </span>
          <span className={'learn-lvl-chev' + (open ? ' is-open' : '')} aria-hidden="true">
            <IconChevron />
          </span>
        </button>
      </h3>
      {open ? (
        <ul className="learn-lessons" id="learn-side-list" aria-labelledby="learn-side-title">
          {SIDE_BRANCH.skills.map((k) => {
            const L = lessonOf(save, k);
            const state: NodeState = L.mastered
              ? 'done'
              : lessonStarted(L)
                ? 'started'
                : nodeState(save, k, undefined) === 'lock'
                  ? 'lock'
                  : 'open';
            if (state !== 'lock') return <LessonRow key={k} t={k} state={state} onLocked={() => undefined} />;
            const before = T[openAfter(k) ?? k]?.name ?? '';
            return (
              <li key={k} className="learn-lesson is-lock">
                <button
                  type="button"
                  className="learn-lesson-row"
                  aria-label={`${T[k]?.name ?? ''}, opens after ${before}`}
                  onClick={() => {
                    locked(k);
                  }}
                >
                  <span className="learn-ic learn-ic-lock" aria-hidden="true">
                    <IconLock />
                  </span>
                  <span className="learn-lesson-name">
                    {T[k]?.name}
                    <span className="sr-only" aria-hidden="true">
                      , opens after {before}
                    </span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      ) : null}
    </li>
  );
}

function Level({
  g,
  current,
  open,
  onToggle,
  side,
}: {
  g: number;
  current: number;
  open: boolean;
  onToggle: () => void;
  side: { open: boolean; onToggle: () => void };
}) {
  const save = useSave((s) => s);
  const [name, , ks] = GROUPS[g] ?? ['', '', []];
  const now = g === current ? pathNow(save, g) : undefined;
  const states = ks.map((k) => nodeState(save, k, now));
  const n = ks.filter((k) => lessonOf(save, k).mastered).length;
  const shut = states.every((s) => s === 'lock');
  const locked = useLockedToast();
  const id = `learn-lvl-${String(g)}`;
  const tone = LEVEL_TONES[g] ?? 'mint';
  return (
    <section className={`learn-lvl learn-tone-${tone}` + (shut ? ' is-shut' : '')} aria-labelledby={id + '-h'}>
      <h2 className="learn-lvl-h" id={id + '-h'}>
        <button type="button" className="learn-lvl-btn" aria-expanded={open} aria-controls={id} onClick={onToggle}>
          <span className="learn-badge" aria-hidden="true">
            {levelDone(save, g) ? <IconCheck /> : g + 1}
          </span>
          <span className="learn-lvl-text">
            <span className="learn-lvl-k" aria-hidden="true">
              Level {g + 1}
            </span>
            <span className="learn-lvl-name">{name}</span>{' '}
            <span className="learn-lvl-count">
              {n} of {ks.length}
            </span>
          </span>
          <span className={'learn-lvl-chev' + (open ? ' is-open' : '')} aria-hidden="true">
            <IconChevron />
          </span>
        </button>
      </h2>
      {open ? (
        <ul className="learn-lessons learn-lvl-body" id={id}>
          {ks.map((k, i) => {
            const row = (
              <LessonRow
                key={k}
                t={k}
                state={states[i] ?? 'lock'}
                onLocked={() => {
                  locked(k);
                }}
              />
            );
            return k === S.NOTES && g === SIDE_BRANCH.level ? [row, <SideBranch key="side" {...side} />] : row;
          })}
        </ul>
      ) : null}
    </section>
  );
}

/**
 * A level's check (audit E8, D9): a short mixed round at the end of the level, named for it ("Basics check"). It
 * opens with its level (C3); while the next level isn't open, passing it opens that level. Its best score shows once
 * it's been taken. Optional.
 */
function CheckpointRow({ level }: { level: number }) {
  const save = useSave((s) => s);
  const c = CHECKPOINTS.find((x) => x.level === level);
  if (!c) return null;
  const name = GROUPS[level]?.[0] ?? '';
  const open = checkOpen(save, c);
  const rec = checkpointRecord(save.learn.sessions, c.id);
  // a check opens with its level (R4-C7: it said "when Advanced is done")
  const sub = !open
    ? `Opens with ${name}`
    : rec
      ? `Best: ${String(rec.best)} of ${String(rec.of)} right first time`
      : checkLeadsOpen(save, c)
        ? `${String(c.plan.length)} questions from ${name}`
        : // the next level isn't open yet: a way to skip ahead (C3)
          `${String(c.plan.length)} questions. Pass to open ${GROUPS[level + 1]?.[0] ?? ''}`;
  const inner = (
    <>
      <span className={'learn-ic learn-ic-cp' + (open ? '' : ' is-locked')} aria-hidden="true">
        <IconFlag />
      </span>
      <span className="learn-row-text">
        <b>{name} check</b>
        <span>{sub}</span>
      </span>
      <span className="learn-row-end" aria-hidden="true">
        {open ? <IconChevron /> : <IconLock />}
      </span>
      {open ? null : <span className="sr-only">, locked</span>}
    </>
  );
  return (
    <div className={'learn-cp' + (open ? '' : ' is-locked')}>
      {open ? (
        <a className="learn-row" href={hrefFor('learn', 'checkpoint', c.id)}>
          {inner}
        </a>
      ) : (
        <div className="learn-row">{inner}</div>
      )}
    </div>
  );
}

function AllLearned() {
  return (
    <section className="learn-all">
      <Pip pose="cheering" size={76} />
      <div>
        <h2 className="learn-all-title">All {MAIN.length} mastered</h2>
        <p className="learn-all-line">Mixed boards from mastered skills.</p>
        <LinkButton href={hrefFor('keep')}>Keep sharp</LinkButton>
      </div>
    </section>
  );
}

export function LearnPath() {
  const save = useSave((s) => s);
  const g = pathLevel(save);
  const learned = masteredCount(save);
  // toward "all": the main path's skills, not the optional side branch
  const total = MAIN.length;
  const [opened, setOpened] = useState(readOpen);
  // the optional branch starts shut, unless one of its lessons is the current one (owner, 12/13): a side lesson
  // once opened and since left behind doesn't hold it open
  const sideNow = isSide(upNext(save));
  const isOpenLevel = (k: number | 'side') => opened[String(k)] ?? (k === 'side' ? sideNow : k === g);
  const toggle = (k: number | 'side') => {
    const next = { ...opened, [String(k)]: !isOpenLevel(k) };
    setOpened(next);
    writeOpen(next);
  };

  // Learn opens with the current lesson in view, above the tab pill
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    // where the page should sit, worked out from the top of the page each time (so placing it again after the rows
    // move starts fresh)
    const place = (): number | null => {
      const row = ref.current?.querySelector('.learn-lesson.is-now');
      // nothing current (all mastered): the top of the page, as other screens open (the shell leaves Learn to it)
      if (!row) {
        if (window.scrollY > 0.5) window.scrollTo({ top: 0, behavior: 'instant' });
        return null;
      }
      const pill = document.querySelector('.tabbar');
      const room =
        (pill && getComputedStyle(pill).display !== 'none' ? pill.getBoundingClientRect().top : window.innerHeight) -
        20;
      const y0 = window.scrollY;
      const r = row.getBoundingClientRect();
      const rTop = r.top + y0;
      const rBottom = r.bottom + y0;
      // D14: at the top of the page when the current lesson fits; else the top edge 16px above a row or header, or
      // just under one, never through one (the level before was cut): the first such place that leaves the current
      // lesson above the pill
      let to = 0;
      if (rBottom > room) {
        const lo = rBottom - room;
        const hi = rTop - 16;
        const boxes = [
          ...(ref.current?.querySelectorAll('.learn-intro, .learn-lvl-h, .learn-lesson, .learn-side, .learn-cp') ?? []),
        ].map((e) => {
          const b = e.getBoundingClientRect();
          return { top: b.top + y0, bottom: b.bottom + y0 };
        });
        const whole = (y: number) => !boxes.some((b) => b.top < y - 0.5 && b.bottom > y + 0.5);
        const edges = boxes.flatMap((b) => [b.top - 16, b.bottom]).filter((y) => y >= lo && y <= hi && whole(y));
        to = edges.length ? Math.min(...edges) : lo;
      }
      if (Math.abs(to - y0) > 0.5) window.scrollTo({ top: to, behavior: 'instant' });
      return window.scrollY;
    };
    // the page can still move after the first layout (WebKit: the fonts, the screen's own styles arriving): for its
    // first moments, place it again whenever its size changes, unless the player has scrolled since
    let at = place() ?? 0;
    const until = Date.now() + 1500;
    const again = () => {
      if (Date.now() > until || Math.abs(window.scrollY - at) > 1) return;
      at = place() ?? window.scrollY;
    };
    const watch = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(again);
    if (ref.current) watch?.observe(ref.current);
    // (no font loading API in some browsers)
    void (document.fonts as FontFaceSet | undefined)?.ready.then(again);
    return () => {
      watch?.disconnect();
    };
  }, []);

  return (
    <div className="learn-page" ref={ref}>
      <ScreenHeader
        title="Learn"
        below={
          <p className="learn-count">
            {learned} of {total} mastered
          </p>
        }
        action={
          <IconButton label="Settings" href={hrefFor('settings')} className="header-gear">
            <IconGear />
          </IconButton>
        }
      />
      <a className="learn-row learn-intro" href="#/intro/1">
        <span className="learn-ic learn-ic-book" aria-hidden="true">
          <IconBook />
        </span>
        <span className="learn-row-text">
          <b>How sudoku works</b>
          <span>The rules, hands-on</span>
        </span>
        <span className="learn-row-end" aria-hidden="true">
          <IconChevron />
        </span>
      </a>
      <div className="learn-levels">
        {/* side by side on a wide screen: two levels in each column, so opening one never moves the other column */}
        {[GROUPS.slice(0, 2), GROUPS.slice(2)].map((half, col) => (
          <div key={col}>
            {half.map((_, j) => {
              const k = col * 2 + j;
              return (
                <div key={k} className="learn-lvl-wrap">
                  <Level
                    g={k}
                    current={g}
                    open={isOpenLevel(k)}
                    onToggle={() => {
                      toggle(k);
                    }}
                    side={{
                      open: isOpenLevel('side'),
                      onToggle: () => {
                        toggle('side');
                      },
                    }}
                  />
                  <CheckpointRow level={k} />
                </div>
              );
            })}
          </div>
        ))}
      </div>
      {g < 0 ? <AllLearned /> : null}
    </div>
  );
}
