// Blocks on screens whose own round is still to come. All flat: a color or the page's own quiet green, no shadow.
// - StickerCard: a block of color, green or pink; pressable when given onClick.
// - HeroCard: what's up next: its picture, name, progress squares and one button.
// - Card: a quiet block.
// - Banner: a note on top of a screen (offline).
import type { ReactNode } from 'react';
import './Card.css';

export type StickerTone = 'seen' | 'open';

interface StickerProps {
  tone?: StickerTone;
  children: ReactNode;
  onClick?: () => void;
  /** The spoken name when the card is a button and its words aren't enough. */
  label?: string;
  className?: string;
}

export function StickerCard({ tone = 'seen', children, onClick, label, className }: StickerProps) {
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

export function HeroCard({ glyph, kicker, name, done, total, action, onClick }: HeroCardProps) {
  return (
    <StickerCard tone="seen" className="ui-hero" {...(onClick ? { onClick } : {})}>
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

export function Banner({ icon, children }: { icon?: ReactNode; children: ReactNode }) {
  return (
    <div className="ui-banner" role="status">
      {icon}
      <span>{children}</span>
    </div>
  );
}
