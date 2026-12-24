import type { ReactNode } from 'react';
import { cn } from '../../lib/cn';
import { Icon } from './Icon';

/** Something extra that opens when you press its name. */
export function More({
  label,
  children,
  className,
}: {
  label: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <details className={cn('group/more px-1', className)}>
      <summary className="flex w-fit list-none items-center gap-1.5 rounded-lg py-1.5 font-bold text-muted hover:text-ink [&::-webkit-details-marker]:hidden">
        <Icon
          name="next"
          className="size-4.5 transition-transform group-open/more:rotate-90"
          strokeWidth={3}
        />
        {label}
      </summary>
      <div className="mt-2">{children}</div>
    </details>
  );
}
