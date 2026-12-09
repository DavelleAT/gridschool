// Cards (D-screens sheet, "Cards").
// - StickerCard: color, radius 28, lip 6. Big moments, and pressable (a button when given onClick).
// - HeroCard: Today's Up next sticker card (glyph, chip, name, progress segments, a white button).
// - Card: plain, flat, radius 20: a 1px line and one soft tinted shadow in light, a surface step in dark.
// - CoachCard: Pip + a short line + one small button (Play's coach, lesson hints).
// - FinishedCard: a finished puzzle or practice: mint sticker when it counts, outlined when it doesn't.
// - Banner: a sun note on top of a screen (offline).
import type { ReactNode } from 'react';
import { Pip } from './pip/Pip';
import type { PipPose } from './pip/pipRig';
import { Button } from './Button';
import { Chip } from './Chip';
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
  /** Optional line under the segments. Unused on Up next cards (owner, 12/8: the name alone). */
  meta?: ReactNode;
}

export function HeroCard({ glyph, kicker, name, done, total, action, onClick, meta }: HeroCardProps) {
  return (
    <StickerCard tone="mint" className="ui-hero" {...(onClick ? { onClick } : {})}>
      <span className="ui-hero-top">
        <span className="ui-hero-glyph">{glyph}</span>
        <span>
          <Chip tone="white">{kicker}</Chip>
          <span className="ui-hero-name">{name}</span>
        </span>
      </span>
      {total > 0 ? (
        <span
          className={'ui-hero-segs' + (meta ? ' has-meta' : '')}
          aria-label={`${String(done)} of ${String(total)} done`}
          role="img"
        >
          {Array.from({ length: total }, (_, k) => (
            <i key={k} className={k < done ? 'is-on' : undefined} />
          ))}
        </span>
      ) : null}
      {meta ? <span className="ui-hero-meta">{meta}</span> : null}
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
  action?: { label: string; onClick: () => void };
  pipSize?: number;
}

export function CoachCard({ pose = 'thinking', kicker = 'Coach', line, action, pipSize = 52 }: CoachCardProps) {
  return (
    <section className="ui-coach" aria-label={kicker}>
      <Pip pose={pose} size={pipSize} />
      <div className="ui-coach-text">
        <p className="ui-coach-kicker">{kicker}</p>
        <p className="ui-coach-line" role="status">
          {line}
        </p>
      </div>
      {action ? (
        <Button size="sm" onClick={action.onClick}>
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
