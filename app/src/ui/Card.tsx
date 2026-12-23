// Cards (D-screens sheet, "Cards").
// - StickerCard: color, radius 28, lip 6. Big moments, and pressable (a button when given onClick).
// - HeroCard: Today's Up next sticker card (glyph, chip, name, progress segments, a white button).
// - Card: plain, flat, radius 20: a 1px line and one soft tinted shadow in light, a surface step in dark.
// - CoachCard: Pip + a short line + one small button (Play's coach, lesson hints).
// - FinishedCard: a finished puzzle or practice: mint sticker when it counts, outlined when it doesn't.
// - Banner: a sun note on top of a screen (offline).
import { useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { LivePip } from './pip/LivePip';
import { Pip } from './pip/Pip';
import type { PipPose } from './pip/pipRig';
import { Button } from './Button';
import './Card.css';

export type StickerTone = 'mint' | 'sun' | 'grape' | 'tang';

interface StickerProps {
  tone?: StickerTone;
  children: ReactNode;
  onClick?: () => void;
  /** The spoken name when the card is a button and its words aren't enough. */
  label?: string;
  className?: string;
}

export function StickerCard({ tone = 'mint', children, onClick, label, className }: StickerProps) {
  const cls = `ui-sticker ui-sticker-${tone}` + (className ? ' ' + className : '');
  if (onClick)
    return (
      <button type="button" className={cls + ' ui-sticker-press'} onClick={onClick} aria-label={label}>
        {children}
      </button>
    );
  return <section className={cls}>{children}</section>;
}

export interface HeroCardProps {
  glyph: ReactNode;
  kicker: string;
  name: string;
  /** Progress segments: how many done of how many. */
  done: number;
  total: number;
  action: string;
  onClick?: () => void;
}

// Owner, 12/9: an Up next card is the name alone, a small label right above it, both centered on the icon tile.
export function HeroCard({ glyph, kicker, name, done, total, action, onClick }: HeroCardProps) {
  return (
    <StickerCard tone="mint" className="ui-hero" {...(onClick ? { onClick } : {})}>
      <span className="ui-hero-top">
        <span className="ui-hero-glyph">{glyph}</span>
        <span className="ui-hero-text">
          <span className="ui-hero-kicker">{kicker}</span>
          <span className="ui-hero-name">{name}</span>
        </span>
      </span>
      {total > 0 ? (
        <span className="ui-hero-segs" aria-label={`${String(done)} of ${String(total)} done`} role="img">
          {Array.from({ length: total }, (_, k) => (
            <i key={k} className={k < done ? 'is-on' : undefined} />
          ))}
        </span>
      ) : null}
      <span className="ui-btn ui-btn-block ui-hero-btn">{action}</span>
    </StickerCard>
  );
}

export function Card({
  children,
  className,
  as = 'div',
}: {
  children: ReactNode;
  className?: string;
  as?: 'div' | 'section';
}) {
  const Tag = as;
  return <Tag className={'ui-card' + (className ? ' ' + className : '')}>{children}</Tag>;
}

export interface CoachCardProps {
  pose?: PipPose;
  kicker?: string;
  line: ReactNode;
  action?: { label: string; onClick: () => void; icon?: ReactNode };
  /** A short line under the action that's never clamped (C5: Show me's cost stays beside it, not behind More). */
  actionNote?: string;
  pipSize?: number;
  /** Show at most this many lines, with More to see the rest (Use it on phones, design review M2). */
  clamp?: number;
  /** What Pip watches or points at, and when to look again (LivePip). */
  target?: string;
  cue?: unknown;
}

export function CoachCard({
  pose = 'thinking',
  kicker = 'Coach',
  line,
  action,
  actionNote,
  pipSize = 52,
  clamp,
  target,
  cue,
}: CoachCardProps) {
  const ref = useRef<HTMLParagraphElement>(null);
  const text = typeof line === 'string' ? line : '';
  // opened for one line only: a new line starts clamped again
  const [openFor, setOpenFor] = useState<string | null>(null);
  const open = openFor === text;
  const [cut, setCut] = useState(false);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!clamp || !el || open) return;
    const check = () => {
      setCut(el.scrollHeight > el.clientHeight + 1);
    };
    check();
    // the line's own box, not only the window: a text-size change (Bigger text) or a narrower column clamps it too
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(check);
    ro?.observe(el);
    window.addEventListener('resize', check);
    return () => {
      ro?.disconnect();
      window.removeEventListener('resize', check);
    };
  }, [clamp, text, open]);
  const clamped = !!clamp && !open;
  return (
    <section className="ui-coach" aria-label={kicker}>
      <LivePip pose={pose} size={pipSize} {...(target ? { target } : {})} cue={cue} />
      <div className="ui-coach-text">
        <p className="ui-coach-kicker">{kicker}</p>
        <p
          ref={ref}
          className={'ui-coach-line' + (clamped ? ' is-clamped' : '')}
          style={clamped ? ({ '--clamp': clamp } as CSSProperties) : undefined}
          role="status"
        >
          {line}
        </p>
        {clamp && (cut || open) ? (
          <button
            type="button"
            className="ui-coach-more"
            aria-expanded={open}
            onClick={() => {
              setOpenFor(open ? null : text);
            }}
          >
            {open ? 'Less' : 'More'}
          </button>
        ) : null}
      </div>
      {action && actionNote ? (
        // the note inside the button, as its second line, so the card keeps its height (the keys and board stay put)
        <Button size="sm" variant="white" className="ui-coach-act" onClick={action.onClick}>
          <span>{action.label}</span>
          <small className="ui-coach-note">{actionNote}</small>
        </Button>
      ) : action ? (
        <Button size="sm" variant="white" {...(action.icon ? { icon: action.icon } : {})} onClick={action.onClick}>
          {action.label}
        </Button>
      ) : null}
    </section>
  );
}

export interface FinishedCardProps {
  counts: boolean;
  title: string;
  line: string;
  children?: ReactNode;
}

export function FinishedCard({ counts, title, line, children }: FinishedCardProps) {
  return (
    <section className={'ui-finished' + (counts ? ' ui-finished-ok' : ' ui-finished-again')}>
      {counts ? (
        <>
          {/* the sun 7 and pink 2 on the card's corners, as D's finished card (design review M8) */}
          <span className="ui-finished-st ui-finished-st-7" aria-hidden="true">
            7
          </span>
          <span className="ui-finished-st ui-finished-st-2" aria-hidden="true">
            2
          </span>
        </>
      ) : null}
      <div className="ui-finished-top">
        <Pip pose={counts ? 'cheering' : 'thinking'} size={56} />
        <div>
          <h2 className="ui-finished-title">{title}</h2>
          <p className="ui-finished-line">{line}</p>
        </div>
      </div>
      {children}
    </section>
  );
}

export function Banner({ icon, children }: { icon?: ReactNode; children: ReactNode }) {
  return (
    <div className="ui-banner" role="status">
      {icon}
      <span>{children}</span>
    </div>
  );
}
