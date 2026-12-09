// Chips and text links (D-screens sheet, "Icon buttons, chips, links").
// Chip: 28 high, radius full, 13px bold. Grape-soft by default; sun for a Tip; mint for done.
// TextLink: grape-ink, underlined, a 44px tall tap area.
import type { AnchorHTMLAttributes, ButtonHTMLAttributes, ReactNode } from 'react';
import './Chip.css';

export type ChipTone = 'grape' | 'sun' | 'mint' | 'white';

export function Chip({
  tone = 'grape',
  children,
  className,
}: {
  tone?: ChipTone;
  children: ReactNode;
  className?: string;
}) {
  return <span className={`ui-chip ui-chip-${tone}` + (className ? ' ' + className : '')}>{children}</span>;
}

type LinkProps =
  | ({ href: string } & Omit<AnchorHTMLAttributes<HTMLAnchorElement>, 'href'>)
  | ({ href?: undefined } & ButtonHTMLAttributes<HTMLButtonElement>);

export function TextLink(props: LinkProps) {
  if (props.href !== undefined) {
    const { className, ...rest } = props;
    return <a className={'ui-link' + (className ? ' ' + className : '')} {...rest} />;
  }
  const { className, type = 'button', ...rest } = props;
  return <button type={type} className={'ui-link' + (className ? ' ' + className : '')} {...rest} />;
}
