// Learn is boxes: a level is a box of tiles, each skill drawn as the shape it makes on the board. Mastered is green, the
// next skill is pink and its pattern draws itself, and the rest wear their level's tone, deeper as you go. A finished
// level folds into a thin strip. Corner and center notes, which nothing waits for, are a strip of their own under Basics.
// Tapping any skill opens its sheet: its pattern, large, and what can be done with it now.
// A finished skill that's slipping hangs crooked from one corner: a tap opens Spot for it, and one right answer straightens
// it. Pressing and holding it (a right click, or the menu key) opens its sheet.
import { useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { CHECKPOINTS, GROUPS, SIDE_BRANCH, hasSpot, isSide, openAfter, type Technique } from '../../engine';
import { useSave, useSaveActions, useSaveStatus, type Recipe, type SaveV1 } from '../../save';
import { sheetCloses, sheetOpens } from '../../motion';
import { hrefFor } from '../../shell/router';
import { Dialog, type DialogAction } from '../../ui/Dialog';
import { LevelRow } from '../../ui/Progress';
import { ScreenHeader } from '../../ui/ScreenHeader';
import { SkillPic } from '../../ui/SkillPic';
import {
  checkLeadsOpen,
  checkOpen,
  checkPassed,
  checkpointRecord,
  idOf,
  isOpen,
  lessonHref,
  lessonNext,
  lessonOf,
  lessonStarted,
  levelOf,
  nameOf,
  nodeState,
  pathLevel,
  pathNow,
  spotEnded,
  spotName,
  type NodeState,
} from './model';
import { slippingSkills } from './spotSettings';
import { leftUseIt, openLeftUseIt } from './useItSave';
import { useHold } from './useHold';
import './LearnPath.css';

type Check = (typeof CHECKPOINTS)[number];
/** What a tile's sheet is about. */
type Pick = Technique | Check;
/** What the motion that opens a page from its tile knows the tile by (src/motion/place.ts). */
const tileKey = (p: Pick): string => (typeof p === 'object' ? `check-${p.id}` : idOf(p));
type Tone = 'done' | 'now' | 'later';

const levelName = (g: number): string => GROUPS[g]?.[0] ?? '';
const checkName = (c: Check): string => `${levelName(c.level)} check`;

/** A tile's colors: green once it's done, pink when it's next, else its level's tone. */
const toneStyle = (tone: Tone, level: number): CSSProperties | undefined =>
  tone === 'later'
    ? ({ '--bg': `var(--d${String(level + 1)})`, '--fg': `var(--d${String(level + 1)}i)` } as CSSProperties)
    : undefined;
const inkOf = (tone: Tone, level: number): string =>
  `var(--${tone === 'done' ? 'seen-ink' : tone === 'now' ? 'open-ink' : `d${String(level + 1)}i`})`;
const toneOf = (state: NodeState): Tone => (state === 'done' ? 'done' : state === 'now' ? 'now' : 'later');

/** What a tile's state says to a screen reader; its color shows it. */
function stateSay(state: NodeState, t: Technique): string {
  if (state === 'done') return 'mastered';
  if (state === 'now') return 'next';
  if (state === 'started') return 'started';
  const before = openAfter(t);
  return state === 'open' || before === undefined ? 'open' : `opens after ${nameOf(before)}`;
}

/** The corner a crooked tile hangs from: it swings in, off the edge of the phone. */
type Hung = 'left' | 'right';
const hangFrom = (i: number, n: number): Hung => (i === 0 ? 'right' : i === n - 1 ? 'left' : i % 2 ? 'left' : 'right');
function Slot({ hung, k, children }: { hung: Hung; k: number; children: ReactNode }) {
  return (
    <span className={`learn-slot is-${hung}`} style={{ '--k': Math.min(k, 12) } as CSSProperties}>
      {children}
    </span>
  );
}
/** What a crooked tile does: a tap opens Spot, and holding it down, the sheet. */
function useCrooked(t: Technique, onPick: (t: Technique) => void) {
  const hold = useHold(() => {
    onPick(t);
  });
  return {
    ...hold,
    onClick: () => {
      window.location.hash = lessonHref(t, 'spot');
    },
  };
}
const NEEDS = 'needs practice';

interface TileProps {
  of: Pick;
  name: string;
  say: string;
  tone: Tone;
  level: number;
  pic: ReactNode;
  className?: string;
  /** Its place in line as the page opens. */
  k: number;
  onClick: () => void;
}
function Tile({ of, name, say, tone, level, pic, className, k, onClick }: TileProps) {
  return (
    <button
      type="button"
      className={`learn-tile is-${tone} enter-box` + (className ? ' ' + className : '')}
      style={{ ...toneStyle(tone, level), '--k': Math.min(k, 12) } as CSSProperties}
      aria-haspopup="dialog"
      data-tile={tileKey(of)}
      data-level={level}
      onClick={onClick}
    >
      {pic}
      {tone === 'now' ? (
        <span className="learn-next" aria-hidden="true">
          Next
        </span>
      ) : null}
      <span className="learn-tile-name">{name}</span>
      <span className="sr-only">, {say}</span>
    </button>
  );
}

/** Corner and center notes (owner, 12/24): optional, so a thin strip, and never the next skill. */
function NotesStrip({ save, onPick }: { save: SaveV1; onPick: (t: Technique) => void }) {
  return (
    <div className="learn-notes" role="group" aria-label={SIDE_BRANCH.name}>
      {SIDE_BRANCH.skills.map((t) => {
        const state = nodeState(save, t, undefined);
        const tone = toneOf(state);
        return (
          <button
            key={t}
            type="button"
            className={`learn-note is-${tone}`}
            style={toneStyle(tone, SIDE_BRANCH.level)}
            aria-haspopup="dialog"
            data-tile={idOf(t)}
            onClick={() => {
              onPick(t);
            }}
          >
            <SkillPic t={t} />
            {nameOf(t)}
            <span className="sr-only">, optional, {stateSay(state, t)}</span>
          </button>
        );
      })}
    </div>
  );
}

/** A slipping skill in its level's box. */
function CrookedTile({ t, hung, k, onPick }: { t: Technique; hung: Hung; k: number; onPick: (t: Technique) => void }) {
  const press = useCrooked(t, onPick);
  return (
    <Slot hung={hung} k={k}>
      <button
        type="button"
        className="learn-tile is-done is-crooked"
        data-tile={idOf(t)}
        aria-label={`${nameOf(t)}, ${NEEDS}`}
        {...press}
      >
        <SkillPic t={t} />
        <span className="learn-tile-name">{nameOf(t)}</span>
      </button>
    </Slot>
  );
}
/** And in a finished level's strip. */
function CrookedPic({ t, hung, k, onPick }: { t: Technique; hung: Hung; k: number; onPick: (t: Technique) => void }) {
  const press = useCrooked(t, onPick);
  return (
    <Slot hung={hung} k={k}>
      <button type="button" className="is-crooked" data-tile={idOf(t)} aria-label={`${nameOf(t)}, ${NEEDS}`} {...press}>
        <SkillPic t={t} />
      </button>
    </Slot>
  );
}

function Level({
  g,
  save,
  from,
  slipping,
  onPick,
}: {
  g: number;
  save: SaveV1;
  from: number;
  slipping: readonly Technique[];
  onPick: (p: Pick) => void;
}) {
  const [name, , skills] = GROUPS[g] ?? ['', '', []];
  const got = skills.filter((t) => lessonOf(save, t).mastered).length;
  const full = got === skills.length;
  const now = g === pathLevel(save) ? pathNow(save, g) : undefined;
  const check = CHECKPOINTS.find((c) => c.level === g);
  const id = `learn-level-${String(g + 1)}`;
  return (
    <section className="learn-level" aria-labelledby={id}>
      <div className="learn-level-head">
        <h2 id={id}>{name}</h2>
        {full ? (
          <span className="sr-only">All mastered</span>
        ) : got ? (
          <LevelRow total={skills.length} done={got} label={name} />
        ) : null}
      </div>
      {full ? (
        <div className="learn-shelf" style={{ '--n': skills.length } as CSSProperties}>
          {skills.map((t, i) =>
            slipping.includes(t) ? (
              <CrookedPic key={t} t={t} hung={hangFrom(i, skills.length)} k={from + i} onPick={onPick} />
            ) : (
              <button
                key={t}
                type="button"
                aria-haspopup="dialog"
                data-tile={idOf(t)}
                aria-label={`${nameOf(t)}, mastered`}
                onClick={() => {
                  onPick(t);
                }}
              >
                <SkillPic t={t} />
              </button>
            ),
          )}
        </div>
      ) : (
        <div className="learn-box">
          {skills.map((t, i) => {
            if (slipping.includes(t))
              return <CrookedTile key={t} t={t} hung={hangFrom(i % 3, 3)} k={from + i} onPick={onPick} />;
            const state = nodeState(save, t, now);
            return (
              <Tile
                key={t}
                of={t}
                name={nameOf(t)}
                say={stateSay(state, t)}
                tone={toneOf(state)}
                level={g}
                k={from + i}
                className={skills.length === 1 ? 'is-full' : ''}
                pic={<SkillPic t={t} {...(state === 'now' ? { draws: 'loops' as const } : {})} />}
                onClick={() => {
                  onPick(t);
                }}
              />
            );
          })}
          {check ? (
            <Tile
              of={check}
              name={checkName(check)}
              say={
                passed(save, check)
                  ? 'passed'
                  : checkOpen(save, check)
                    ? 'open'
                    : `opens with ${levelName(check.level)}`
              }
              tone={passed(save, check) ? 'done' : 'later'}
              level={g}
              k={from + skills.length}
              // it closes the last row
              className={skills.length % 3 === 1 ? 'is-wide' : ''}
              pic={<SkillPic t="check" />}
              onClick={() => {
                onPick(check);
              }}
            />
          ) : null}
        </div>
      )}
      {g === SIDE_BRANCH.level ? <NotesStrip save={save} onPick={onPick} /> : null}
    </section>
  );
}

const passed = (save: SaveV1, c: Check): boolean => {
  const r = checkpointRecord(save.learn.sessions, c.id);
  return !!r && checkPassed(r);
};

// ---------------------------------------------------------------- the sheet

interface SheetView {
  title: string;
  art: ReactNode;
  /** what its picture is drawn in */
  ink: string;
  line: string;
  /** The first one is the main button, the rest are a row under it. `first`: what it changes in the save before it opens. */
  ways: { label: string; href: string; first?: Recipe }[];
}

function skillSheet(save: SaveV1, t: Technique): SheetView {
  const now = pathNow(save, pathLevel(save));
  const state = nodeState(save, t, t === now ? t : undefined);
  const level = isSide(t) ? SIDE_BRANCH.level : levelOf(t);
  const before = openAfter(t);
  const locked = state === 'lock' && !isOpen(save, t);
  const watch = { label: 'Watch', href: lessonHref(t, 'learn') };
  const practice = { label: 'Practice', href: lessonHref(t, 'drill') };
  const next = lessonNext(save, t);
  const ways = locked
    ? []
    : state === 'done'
      ? [
          // what you'd come back to a mastered skill for first: spotting it, else a puzzle it's in, else its questions
          ...(hasSpot(t) && !spotEnded(save, t) ? [{ label: spotName(t), href: lessonHref(t, 'spot') }] : []),
          watch,
          practice,
          // puzzles not solved before it was mastered are still here
          ...(leftUseIt(save, t) === undefined
            ? []
            : [{ label: 'Use it', href: lessonHref(t, 'apply'), first: openLeftUseIt(t) }]),
        ]
      : [
          { label: next.label, href: next.href },
          // for someone who knows the skill already (owner, 12/24); past Watch, a way back to it
          ...(next.stage === 'learn' ? [practice] : lessonStarted(lessonOf(save, t)) ? [watch] : []),
        ];
  // nothing to spot: the last of them is the main one
  const last = state === 'done' && ways[0] === watch ? ways.pop() : undefined;
  if (last) ways.unshift(last);
  return {
    title: nameOf(t),
    art: <Art tone={toneOf(state)} level={level} t={t} />,
    ink: inkOf(toneOf(state), level),
    line: locked && before !== undefined ? `Opens after ${nameOf(before)}.` : '',
    ways,
  };
}

function checkSheet(save: SaveV1, c: Check): SheetView {
  const n = c.plan.length;
  const record = checkpointRecord(save.learn.sessions, c.id);
  const open = checkOpen(save, c);
  const line = !open
    ? // it opens with its level (R4-C7)
      `Opens with ${levelName(c.level)}.`
    : checkLeadsOpen(save, c)
      ? // nothing left for it to open, so nothing says it will
        `${String(n)} questions.`
      : `Get ${String(n - 1)} of ${String(n)} right to open ${levelName(c.level + 1)}.`;
  return {
    title: checkName(c),
    art: <Art tone={passed(save, c) ? 'done' : 'later'} level={c.level} t="check" />,
    ink: inkOf(passed(save, c) ? 'done' : 'later', c.level),
    line: line + (record ? ` Your best is ${String(record.best)}${line.startsWith('Get') ? '' : ' right'}.` : ''),
    ways: open
      ? [{ label: record ? 'Take the check again' : 'Take the check', href: hrefFor('learn', 'checkpoint', c.id) }]
      : [],
  };
}

const Art = ({ tone, level, t }: { tone: Tone; level: number; t: Technique | 'check' }) => (
  <div className={`learn-art is-${tone}`} style={toneStyle(tone, level)}>
    <SkillPic t={t} draws="loops" />
  </div>
);

// ---------------------------------------------------------------- the page

/** How far down the page something is, from the layout, not the drawn boxes: tiles grow and swing as the page opens. */
function downPage(el: HTMLElement, page: HTMLElement): number {
  let y = 0;
  for (let e: Element | null = el; e instanceof HTMLElement && e !== page; e = e.offsetParent) y += e.offsetTop;
  return y;
}
/**
 * With a skill slipping, Learn opens where one can be seen: the top of the page, a level, or a row, whichever also shows
 * the next skill, then shows the most of the crooked ones, then is nearest the top.
 */
function placeForCrooked(page: HTMLElement, tile: HTMLElement | null, end: number): number {
  const box = (e: HTMLElement) => ({ top: downPage(e, page), end: downPage(e, page) + e.offsetHeight });
  const crooked = [...page.querySelectorAll<HTMLElement>('.learn-slot')].map((e) => {
    const b = box(e);
    // it hangs a little under its place
    return { ...b, end: b.end + 14 };
  });
  const next = tile ? box(tile) : null;
  const stops = [
    0,
    ...[...page.querySelectorAll<HTMLElement>('.learn-level')].map((e) => downPage(e, page)),
    ...[...crooked, ...(next ? [next] : [])].map((b) => b.top - 8),
  ];
  const score = (y: number) => {
    const seen = (b: { top: number; end: number }) => b.top >= y && b.end <= y + end;
    const n = crooked.filter(seen).length;
    return (n ? 100 : 0) + (next && seen(next) ? 10 : 0) + n;
  };
  return stops.sort((a, b) => score(b) - score(a) || a - b)[0] ?? 0;
}

/** Learn opens with the next skill in view, over the tab bar: at the top of the page when it's there, else with its
 *  level's name at the top (D14: never on half a row). */
function usePlace() {
  const page = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const place = (): number => {
      const tile = page.current?.querySelector<HTMLElement>('.learn-tile.is-now');
      const level = tile?.closest<HTMLElement>('.learn-level');
      let to = 0;
      if (page.current?.querySelector('.learn-slot')) {
        const top = page.current.getBoundingClientRect().top + window.scrollY;
        const bar = document.querySelector('.tabbar')?.getBoundingClientRect().top ?? window.innerHeight;
        const y = placeForCrooked(page.current, tile ?? null, bar - 8);
        to = y ? top + y : 0;
      } else if (page.current && tile && level) {
        // from the layout, not the drawn boxes: tiles grow as the page opens
        const top = page.current.getBoundingClientRect().top + window.scrollY;
        const end = top + tile.offsetTop + tile.offsetHeight;
        const bar = document.querySelector('.tabbar')?.getBoundingClientRect().top ?? window.innerHeight;
        const at = top + level.offsetTop;
        // too far down its level for both to show: its own row at the top, never half a row
        if (end > bar - 20) to = end - at > bar - 20 ? top + tile.offsetTop : at;
      }
      if (Math.abs(to - window.scrollY) > 0.5) window.scrollTo({ top: to, behavior: 'instant' });
      return window.scrollY;
    };
    // the page can still move after the first layout (WebKit: its styles arriving): for its first moments, place it
    // again whenever its size changes, unless the player has scrolled since
    let at = place();
    const until = Date.now() + 1500;
    const watch =
      typeof ResizeObserver === 'undefined'
        ? null
        : new ResizeObserver(() => {
            if (Date.now() <= until && Math.abs(window.scrollY - at) <= 1) at = place();
          });
    if (page.current) watch?.observe(page.current);
    return () => {
      watch?.disconnect();
    };
  }, []);
  return page;
}

export function LearnPath() {
  const save = useSave((s) => s);
  const { update } = useSaveActions();
  const { canSave } = useSaveStatus();
  const [now] = useState(Date.now);
  const slipping = useMemo(() => slippingSkills(save, now), [save, now]);
  const page = usePlace();
  const [pick, setPick] = useState<Pick | null>(null);
  const close = () => {
    if (pick !== null) sheetCloses(tileKey(pick));
    setPick(null);
  };
  // the tile grows into the sheet's picture
  useLayoutEffect(() => {
    if (pick !== null) sheetOpens(tileKey(pick));
  }, [pick]);
  const sheet = pick === null ? null : typeof pick === 'object' ? checkSheet(save, pick) : skillSheet(save, pick);
  const [main, ...row] = (sheet?.ways ?? []).map(({ label, href, first }): DialogAction => ({
    label,
    onClick: () => {
      if (first && canSave) update(first);
      window.location.hash = href;
    },
  }));
  return (
    <div className="learn" ref={page}>
      <ScreenHeader title="Learn" />
      {GROUPS.map(([name], g) => (
        <Level
          key={name}
          g={g}
          save={save}
          from={GROUPS.slice(0, g).reduce((n, x) => n + x[2].length + 1, 0)}
          slipping={slipping}
          onPick={setPick}
        />
      ))}
      <Dialog
        open={!!sheet}
        title={sheet?.title ?? ''}
        art={sheet?.art}
        actions={main ? [main] : []}
        row={row}
        x={sheet?.ink ?? 'inherit'}
        onClose={close}
      >
        {sheet?.line ? <p>{sheet.line}</p> : null}
      </Dialog>
    </div>
  );
}
