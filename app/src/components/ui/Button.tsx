import React from 'react';
import { Loader2 } from 'lucide-react';
import { cx } from './cx';

/**
 * One button hierarchy (visual rework): primary (the one brand fill on a page), secondary (outlined), ghost (quiet),
 * danger (destructive, outlined), danger-solid (the confirm button of a destructive dialog) and inline (row actions:
 * ghost weight, ink-2 text, never brand). `subtle` is the pre-migration name for `secondary`; kept so call sites compile.
 * Disabled is a muted fill and text, not opacity, so it still reads at 3:1.
 */
export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'danger-solid' | 'subtle' | 'inline';
export type ButtonSize = 'sm' | 'md' | 'lg';

const VARIANT: Record<ButtonVariant, string> = {
  primary: 'bg-jz-brand text-jz-on-brand border border-transparent hover:bg-jz-brand/90 active:bg-jz-brand/80 disabled:bg-jz-surface-2 disabled:text-jz-muted disabled:border-jz-border',
  secondary: 'bg-jz-raised text-jz-ink border border-jz-border-strong/60 hover:border-jz-border-strong hover:bg-jz-hover active:bg-jz-pressed disabled:bg-jz-surface-2 disabled:text-jz-muted disabled:border-jz-border',
  subtle: 'bg-jz-raised text-jz-ink border border-jz-border-strong/60 hover:border-jz-border-strong hover:bg-jz-hover active:bg-jz-pressed disabled:bg-jz-surface-2 disabled:text-jz-muted disabled:border-jz-border',
  ghost: 'bg-transparent text-jz-ink-2 border border-transparent hover:bg-jz-hover hover:text-jz-ink active:bg-jz-pressed disabled:text-jz-muted',
  inline: 'bg-transparent text-jz-ink-2 border border-transparent underline-offset-2 hover:bg-jz-hover hover:text-jz-ink active:bg-jz-pressed disabled:text-jz-muted',
  danger: 'bg-transparent text-jz-red border border-jz-red/50 hover:bg-jz-red/10 hover:border-jz-red active:bg-jz-red/15 disabled:text-jz-muted disabled:border-jz-border',
  'danger-solid': 'bg-jz-red text-jz-on-red border border-transparent hover:bg-jz-red/90 disabled:bg-jz-surface-2 disabled:text-jz-muted disabled:border-jz-border',
};
/** sm 28 (row actions, dense toolbars), md 32, lg 40. Text 13 (lg 14) medium; icons 16 (lg 18). */
const SIZE: Record<ButtonSize, string> = {
  sm: 'h-jz-control-sm px-2.5 text-label gap-1.5',
  md: 'h-jz-control px-3 text-label gap-1.5',
  lg: 'h-jz-control-lg px-4 text-body gap-2',
};
const BASE = 'inline-flex items-center justify-center rounded-control font-medium whitespace-nowrap select-none ' +
  'transition-colors duration-fast disabled:cursor-not-allowed disabled:pointer-events-none [&_svg]:flex-none';

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  /** Shows a spinner and blocks clicks while an action is in flight. */
  loading?: boolean;
  icon?: React.ReactNode;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ variant = 'primary', size = 'md', loading = false, icon, className, children, disabled, type = 'button', ...rest }, ref) => (
    <button ref={ref} type={type} disabled={disabled || loading} aria-busy={loading || undefined}
      className={cx(BASE, SIZE[size], VARIANT[variant], className)} {...rest}>
      {loading ? <Loader2 size={size === 'lg' ? 18 : 16} className="animate-spin flex-none" aria-hidden /> : icon}
      {children}
    </button>
  ),
);
Button.displayName = 'Button';

export interface IconButtonProps extends Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, 'aria-label' | 'title'> {
  /** Required: an icon-only control always carries a name, shown as tooltip and read by assistive tech. */
  label: string;
  variant?: Exclude<ButtonVariant, 'subtle'>;
  size?: ButtonSize;
}
const ICON_SIZE: Record<ButtonSize, string> = { sm: 'h-jz-control-sm w-jz-control-sm', md: 'h-jz-control w-jz-control', lg: 'h-jz-control-lg w-jz-control-lg' };

export const IconButton = React.forwardRef<HTMLButtonElement, IconButtonProps>(
  ({ label, variant = 'ghost', size = 'md', className, children, type = 'button', ...rest }, ref) => (
    <button ref={ref} type={type} aria-label={label} title={label}
      className={cx(BASE, ICON_SIZE[size], VARIANT[variant], 'max-[760px]:min-h-jz-touch max-[760px]:min-w-jz-touch', className)} {...rest}>
      {children}
    </button>
  ),
);
IconButton.displayName = 'IconButton';
