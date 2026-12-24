import type { ReactNode } from 'react';
import { cn } from '../../lib/cn';

export interface Fact {
  label: string;
  value: ReactNode;
  sub?: ReactNode;
  tone?: 'good' | 'bad';
}

/** A few numbers next to each other in one panel. */
export function Facts({
  label,
  items,
  className,
}: {
  label: string;
  items: readonly Fact[];
  className?: string;
}) {
  const three = items.length % 3 === 0;
  return (
    <section
      aria-label={label}
      className={cn(
        'card grid gap-x-4 gap-y-5 p-5 sm:flex sm:flex-wrap sm:gap-x-12',
        three ? 'grid-cols-3' : 'grid-cols-2',
        className,
      )}
    >
      {items.map((f) => (
        <div key={f.label} className="min-w-0">
          <p className="text-sm font-semibold text-muted">{f.label}</p>
          <p
            className={cn(
              'display leading-9 whitespace-nowrap sm:text-[1.75rem]',
              three ? 'text-[1.35rem]' : 'text-[1.75rem]',
              f.tone === 'good' && 'text-good',
              f.tone === 'bad' && 'text-bad',
            )}
          >
            {f.value}
          </p>
          {f.sub && <p className="text-sm text-muted">{f.sub}</p>}
        </div>
      ))}
    </section>
  );
}
