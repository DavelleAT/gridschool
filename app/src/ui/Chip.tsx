// Small labels and text links.
// Chip: quiet, pink or green, always with words. TextLink: underlined, a 44px tall tap area.
import type { AnchorHTMLAttributes, ButtonHTMLAttributes, ReactNode } from 'react';
import './Chip.css';

export type ChipTone = 'quiet' | 'open' | 'seen';

export function Chip({
  tone = 'quiet',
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
