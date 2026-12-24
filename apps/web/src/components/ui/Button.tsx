import { forwardRef, type ButtonHTMLAttributes } from 'react';
import { cn } from '../../lib/cn';
import { Spinner } from './Spinner';

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger';

const styles: Record<Variant, string> = {
  primary: 'push bg-accent text-on-accent [--push-edge:var(--accent-edge)] hover:brightness-105',
  secondary: 'push border-2 border-line bg-surface text-ink hover:bg-line-2',
  ghost: 'text-ink transition-colors hover:bg-line-2',
  danger:
    'push bg-bad text-surface [--push-edge:color-mix(in_oklab,var(--bad)_70%,#000)] hover:brightness-105',
};

interface Props extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  loading?: boolean;
  full?: boolean;
}

export const Button = forwardRef<HTMLButtonElement, Props>(function Button(
  { variant = 'primary', loading, full, className, children, disabled, ...rest },
  ref,
) {
  return (
    <button
      ref={ref}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={cn(
        'inline-flex h-10 items-center justify-center gap-2 rounded-xl px-4 text-[15px] font-bold disabled:cursor-not-allowed disabled:opacity-50',
        styles[variant],
        full && 'w-full',
        className,
      )}
      {...rest}
    >
      {loading && <Spinner className="size-4" />}
      {children}
    </button>
  );
});
