import type { ButtonHTMLAttributes } from 'react';
import { cn } from '../../lib/cn';
import { Icon, type IconName } from './Icon';

/** A small button that is only a picture. `label` is what it is called. */
export function IconButton({
  icon,
  label,
  danger,
  className,
  ...rest
}: { icon: IconName; label: string; danger?: boolean } & ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className={cn(
        'grid size-9 shrink-0 place-items-center rounded-lg text-muted hover:bg-line-2 disabled:opacity-35 disabled:hover:bg-transparent',
        danger ? 'hover:text-bad' : 'hover:text-ink',
        className,
      )}
      {...rest}
    >
      <Icon name={icon} className="size-4.5" />
    </button>
  );
}
