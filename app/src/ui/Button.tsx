// Buttons (D-screens components sheet, "Buttons"): the only things with lips, because a lip means you can press it.
//   sun    the main action, one per screen (default)
//   white  the second choice
//   grape  on lilac only, rare
//   ink    inside mint and tang panels
//   mint   a confirmed state (Copy turns mint and says "Copied")
//   ghost  an outline, for dark violet screens (Mastered)
// Height 54, radius 20, lip 4 in the button's own darker shade; small is 44 high, radius 14. Pressed: down 3px,
// lip 1px, 120ms. Disabled: 45% and not pressable. Full width by default (small: as wide as its words).
import type { AnchorHTMLAttributes, ButtonHTMLAttributes, ReactNode, Ref } from 'react';
import { HapticTick } from './HapticTick';
import './Button.css';

export type ButtonVariant = 'sun' | 'white' | 'grape' | 'ink' | 'mint' | 'ghost';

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
    variant = 'sun',
    size = 'md',
    block,
  }: { variant?: ButtonVariant | undefined; size?: 'md' | 'sm' | undefined; block?: boolean | undefined },
  extra?: string,
) {
  const full = block ?? size === 'md';
  return (
    'ui-btn' +
    (variant === 'sun' ? '' : ` ui-btn-${variant}`) +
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
