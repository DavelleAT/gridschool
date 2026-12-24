// Buttons, from the mock. Round things are for your thumb.
//   main   pink: what comes next. One per screen (default)
//   quiet  the second choice
//   line   an outline: on green screens, and for the risky answer in a dialog
// 60 high (52 on short phones), corners 22. Pressed: shrinks to .965 at once and springs back. Disabled: half as
// strong, and not pressable. Full width by default. `sm` is 44 high, for screens whose round is still to come.
import type { AnchorHTMLAttributes, ButtonHTMLAttributes, ReactNode, Ref } from 'react';
import { HapticTick } from './HapticTick';
import './Button.css';

export type ButtonVariant = 'main' | 'quiet' | 'line';

interface Common {
  variant?: ButtonVariant;
  size?: 'md' | 'sm';
  /** Full width (default for md, not for sm). */
  block?: boolean;
  /** An icon before the words. */
  icon?: ReactNode;
  children: ReactNode;
}

export type ButtonProps = Common &
  Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children'> & {
    ref?: Ref<HTMLButtonElement>;
    /** Ticks under the finger on iPhone (HapticTick): Check, Try again, Hint. */
    haptic?: boolean;
  };
export type LinkButtonProps = Common & Omit<AnchorHTMLAttributes<HTMLAnchorElement>, 'children'> & { href: string };

function buttonClass(
  {
    variant = 'main',
    size = 'md',
    block,
  }: { variant?: ButtonVariant | undefined; size?: 'md' | 'sm' | undefined; block?: boolean | undefined },
  extra?: string,
) {
  const full = block ?? size === 'md';
  return (
    'ui-btn' +
    (variant === 'main' ? '' : ` ui-btn-${variant}`) +
    (size === 'sm' ? ' ui-btn-sm' : '') +
    (full ? ' ui-btn-block' : '') +
    (extra ? ' ' + extra : '')
  );
}

export function Button({
  variant,
  size,
  block,
  icon,
  children,
  className,
  type = 'button',
  haptic,
  ...rest
}: ButtonProps) {
  return (
    <button type={type} className={buttonClass({ variant, size, block }, className)} {...rest}>
      {icon}
      {children}
      {haptic ? <HapticTick disabled={rest.disabled} /> : null}
    </button>
  );
}

export function LinkButton({ variant, size, block, icon, children, className, ...rest }: LinkButtonProps) {
  return (
    <a className={buttonClass({ variant, size, block }, className)} {...rest}>
      {icon}
      {children}
    </a>
  );
}
