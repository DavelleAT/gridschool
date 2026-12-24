// Blocks on screens whose own round is still to come. All flat: a color or the page's own quiet green, no shadow.
// - Card: a quiet block.
// - Banner: a note on top of a screen (offline).
import type { ReactNode } from 'react';
import './Card.css';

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
