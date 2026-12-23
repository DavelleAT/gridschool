// Mastered's board replay (Alive pass 3): the skill plays its own pattern on its real puzzle, 2 to 4 seconds, then
// the answer lands like a stamp and a mint wave goes out from it. The plan comes from replayModel.ts. Only transform
// and opacity move (the fills, hatching and lines are layers that fade). With reduced motion or Motion off the same
// plan plays as three still frames that fade in about 180ms: what it uses, what goes, the stamp.
import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { download } from '../../shell/download';
import { DownloadError } from '../states/DownloadError';
import { S, walkthrough, type Technique } from '../../engine';
import { cornerSlots } from '../../ui/board/boardLogic';
import { useMotionOn } from '../../ui/motion';
import { playSound } from '../../ui/sound';
import { seesSegments } from './viewProps';
import { STEP_MS, replayOf, type ReplayPlan, type ReplayStep, type Tone } from './replayModel';
import '../../ui/board/Board.css';
import './replay.css';

const DIGITS = [1, 2, 3, 4, 5, 6, 7, 8, 9];
const rowOf = (i: number) => Math.floor(i / 9);
const colOf = (i: number) => i % 9;
/** The whole replay, in ms: steps scaled to fit, then the stamp and the wave. */
const BUDGET = 3200;
const TAIL = 1200;
/** Still frames (reduced motion): which steps show in which frame */
const FRAME_OF: Record<ReplayStep['k'], 0 | 1> = {
  outline: 0,
  light: 0,
  hatch: 0,
  line: 0,
  strike: 1,
  cut: 1,
  mark: 0,
  place: 1,
};
const FRAME_MS = 750;
/** Corner and Center marks: how long the written marks stay before anything lands (never scaled down). */
const HOLD_MS = 1000;

interface Shown {
  /** steps applied so far */
  n: number;
  /** cut notes have flown off */
  flown: boolean;
  stamped: boolean;
  waved: boolean;
}
const START: Shown = { n: 0, flown: false, stamped: false, waved: false };

export function MasteredReplay({
  t,
  name,
  onDone,
}: {
  t: Technique;
  /** the skill's name: the board's accessible name is it and what the replay proved */
  name: string;
  onDone?: () => void;
}) {
  const [plan, setPlan] = useState<ReplayPlan | null>(null);
  const motion = useMotionOn();
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let live = true;
    void download(walkthrough(t)).then(
      (frames) => {
        if (live) setPlan(replayOf(t, frames));
      },
      () => {
        if (live) setFailed(true);
      },
    );
    return () => {
      live = false;
    };
  }, [t, attempt]);

  const [shown, setShown] = useState<Shown>(START);
  const done = useRef(onDone);
  useEffect(() => {
    done.current = onDone;
  }, [onDone]);
  useEffect(() => {
    if (!plan) return;
    const timers: number[] = [];
    const at = (ms: number, f: () => void) => {
      timers.push(window.setTimeout(f, ms));
    };
    at(0, () => {
      setShown(START);
    });
    const steps = plan.steps;
    const finish = (ms: number) => {
      at(ms, () => {
        done.current?.();
      });
    };
    if (motion) {
      const sum = steps.reduce((s, x) => s + STEP_MS[x.k], 0) || 1;
      const scale = Math.min(1, Math.max(0.35, (BUDGET - TAIL) / sum));
      let clock = 350;
      steps.forEach((s, i) => {
        at(clock, () => {
          setShown((p) => ({ ...p, n: i + 1 }));
        });
        if (s.k === 'cut')
          at(clock + 380, () => {
            setShown((p) => ({ ...p, flown: true }));
          });
        clock += s.k === 'mark' ? HOLD_MS : STEP_MS[s.k] * scale;
      });
      at(clock + 120, () => {
        setShown((p) => ({ ...p, n: steps.length, flown: true, stamped: true }));
        playSound('mastered');
      });
      at(clock + 120 + 380, () => {
        setShown((p) => ({ ...p, waved: true }));
      });
      finish(clock + TAIL);
    } else {
      const frame0 = steps.filter((s) => FRAME_OF[s.k] === 0).length;
      const hasCut = steps.some((s) => FRAME_OF[s.k] === 1);
      at(200, () => {
        // (Corner and Center marks look again after the number lands: their first frame stops before it)
        const landing = steps.findIndex((s) => s.k === 'place');
        const first = landing >= 0 ? landing : steps.findLastIndex((s) => FRAME_OF[s.k] === 0) + 1 || frame0;
        setShown((p) => ({ ...p, n: first }));
      });
      let clock = 200 + (plan.marks ? HOLD_MS + FRAME_MS / 2 : FRAME_MS);
      if (hasCut) {
        at(clock, () => {
          setShown((p) => ({ ...p, n: steps.length, flown: true }));
        });
        clock += FRAME_MS;
      }
      at(clock, () => {
        setShown((p) => ({ ...p, n: steps.length, flown: true, stamped: true, waved: true }));
        playSound('mastered');
      });
      finish(clock + 300);
    }
    return () => {
      timers.forEach((x) => {
        window.clearTimeout(x);
      });
    };
  }, [plan, motion]);

  const applied = useMemo(() => (plan ? plan.steps.slice(0, shown.n) : []), [plan, shown.n]);
  if (failed)
    return (
      <DownloadError
        what="the lesson"
        retry={() => {
          setFailed(false);
          setAttempt((n) => n + 1);
        }}
      />
    );
  if (!plan) return <div className="rp rp-wait board" aria-hidden="true" />;
  return (
    <Board
      plan={plan}
      applied={applied}
      shown={shown}
      label={`${name}, replayed on a board. ${plan.said}`}
      still={!motion}
    />
  );
}

function Board({
  plan,
  applied,
  shown,
  label,
  still,
}: {
  plan: ReplayPlan;
  applied: ReplayStep[];
  shown: Shown;
  label: string;
  still: boolean;
}) {
  // fold the applied steps into what each square wears
  const lit = new Map<number, { tone: Tone; d: number }>();
  const hatch = new Set<number>();
  const struck = new Set<number>(); // digits struck from the sweep target's notes
  const cut = new Set<string>();
  const outlined: number[] = [];
  const lines: { a: number; b: number; look: boolean }[] = [];
  const hit = new Set<number>(); // squares whose digit popped (the sweep's blockers)
  let marked = false;
  const landed = new Map<number, number>();
  for (const s of applied) {
    if (s.k === 'outline') outlined.push(s.u);
    else if (s.k === 'light') {
      s.cells.forEach((i, k) => {
        lit.set(i, { tone: s.tone, d: Math.min(k, 4) * 70 });
        if (s.tone === 'key') hit.add(i);
      });
    } else if (s.k === 'hatch') s.cells.forEach((i) => hatch.add(i));
    else if (s.k === 'line') lines.push(s);
    else if (s.k === 'strike') struck.add(s.digit);
    else if (s.k === 'mark') marked = true;
    else if (s.k === 'place') landed.set(s.cell, s.digit);
    else s.ids.forEach((x) => cut.add(x));
  }
  const { stamp } = plan;
  const from = plan.outcome[0] ?? 40;
  const [sr, sc] = [rowOf(from), colOf(from)];
  const U = (u: number) => {
    // a unit as a rectangle in board units
    if (u < 9) return { x: 0, y: u, w: 9, h: 1 };
    if (u < 18) return { x: u - 9, y: 0, w: 1, h: 9 };
    const b = u - 18;
    return { x: (b % 3) * 3, y: Math.floor(b / 3) * 3, w: 3, h: 3 };
  };
  const ctr = (i: number) => [colOf(i) + 0.5, rowOf(i) + 0.5] as const;
  const digitAt = (i: number) =>
    i === stamp?.cell
      ? shown.stamped && stamp.digits.length === 1
        ? (stamp.digits[0] ?? 0)
        : 0
      : (landed.get(i) ?? plan.values[i] ?? 0);
  const board = Array.from({ length: 81 }, (_, i) => digitAt(i));
  const notesAt = board.map((d, i) => (d ? [] : (plan.notes[i] ?? [])));
  return (
    <div
      className={['rp board', still ? 'rp-still' : '', shown.stamped ? 'is-stamped' : ''].join(' ')}
      role="img"
      aria-label={label}
    >
      {Array.from({ length: 9 }, (_, r) => (
        <div className="board-row" key={r}>
          {Array.from({ length: 9 }, (_, c) => {
            const i = r * 9 + c;
            const l = lit.get(i);
            const isStamp = i === stamp?.cell;
            const digit = board[i];
            const mk = marked && !digit ? (plan.marks?.at[i] ?? []) : [];
            const markCls = (d: number) => {
              const gone = cut.has(`${String(i)}:${String(d)}`);
              return [gone ? 'rp-cut' : '', gone && shown.flown ? 'rp-fly' : ''].join(' ');
            };
            const ns = isStamp && shown.stamped ? [] : (plan.notes[i] ?? []);
            const finalNotes = isStamp && shown.stamped && stamp.digits.length > 1 ? stamp.digits : [];
            const dist = Math.max(Math.abs(r - sr), Math.abs(c - sc));
            const cls = [
              'board-cell',
              c % 3 === 2 && c < 8 ? 'board-br' : '',
              r % 3 === 2 && r < 8 ? 'board-bb' : '',
              l ? 'rp-lit rp-' + l.tone : '',
              hatch.has(i) ? 'rp-hatch' : '',
              shown.waved && plan.wave.includes(i) ? 'rp-wave' : '',
              isStamp && shown.stamped ? 'rp-stamp' : '',
              l && hit.has(i) ? 'rp-pop' : '',
            ].filter(Boolean);
            const style = { '--rd': `${String(l?.d ?? 0)}ms`, '--wd': `${String(dist * 60)}ms` } as CSSProperties;
            return (
              <span className={cls.join(' ')} style={style} key={c}>
                {plan.t === S.COLORING && l && l.tone !== 'key' ? <span className="rp-symbol" /> : null}
                {digit ? <span className={'board-digit' + (landed.has(i) ? ' rp-landed' : '')}>{digit}</span> : null}
                {mk.length && plan.marks?.kind === 'corner' ? (
                  <span className="board-marks">
                    {cornerSlots(mk, false).map(([slot, ds]) => (
                      <span key={slot} className={`board-corner board-corner-${slot}`}>
                        {ds.map((d) => (
                          <b key={d} className={markCls(d)}>
                            {d}
                          </b>
                        ))}
                      </span>
                    ))}
                  </span>
                ) : null}
                {mk.length && plan.marks?.kind === 'center' ? (
                  <span className="board-marks">
                    <span className="board-center">
                      {mk.map((d) => (
                        <b key={d} className={markCls(d)}>
                          {d}
                        </b>
                      ))}
                    </span>
                  </span>
                ) : null}
                {!digit && (ns.length || finalNotes.length) ? (
                  <span className="board-notes">
                    {DIGITS.map((d) => {
                      const on = ns.includes(d) || finalNotes.includes(d);
                      const id = `${String(i)}:${String(d)}`;
                      const gone = on && cut.has(id);
                      const c2 = [
                        gone ? 'rp-cut' : '',
                        gone && shown.flown ? 'rp-fly' : '',
                        isStamp && struck.has(d) ? 'rp-struck' : '',
                        finalNotes.includes(d) ? 'rp-keep' : '',
                      ].filter(Boolean);
                      return (
                        <i key={d} className={c2.join(' ')}>
                          {on ? d : ''}
                        </i>
                      );
                    })}
                  </span>
                ) : null}
              </span>
            );
          })}
        </div>
      ))}
      <svg className="rp-svg" viewBox="0 0 9 9" preserveAspectRatio="none" aria-hidden="true">
        {outlined.map((u, k) => {
          const r = U(u);
          return (
            <rect
              key={`${String(u)}-${String(k)}`}
              className="rp-band"
              x={r.x + 0.04}
              y={r.y + 0.04}
              width={r.w - 0.08}
              height={r.h - 0.08}
              rx={0.12}
            />
          );
        })}
        {lines.flatMap((l, k) => {
          // a look line as the lessons draw it: from its own number, broken round every number and note on the way
          // (D9: it struck through two givens)
          if (l.look)
            return seesSegments(l.a, l.b, board, notesAt).map(([x1, y1, x2, y2], j) => (
              <line key={`${String(k)}-${String(j)}`} className="rp-look" x1={x1} y1={y1} x2={x2} y2={y2} />
            ));
          const [x1, y1] = ctr(l.a);
          const [x2, y2] = ctr(l.b);
          const len = Math.hypot(x2 - x1, y2 - y1) || 1;
          const dx = ((x2 - x1) / len) * 0.18;
          const dy = ((y2 - y1) / len) * 0.18;
          return <line key={k} className="rp-chain" x1={x1 + dx} y1={y1 + dy} x2={x2 - dx} y2={y2 - dy} />;
        })}
        {shown.stamped
          ? plan.outcome.map((i) => (
              <rect
                key={i}
                className="rp-ring"
                x={colOf(i) + 0.08}
                y={rowOf(i) + 0.08}
                width={0.84}
                height={0.84}
                rx={0.1}
              />
            ))
          : null}
      </svg>
    </div>
  );
}
