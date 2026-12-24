import type { ReactNode } from 'react';
import { cn } from '../../lib/cn';

export function ReadoutCard({
  label,
  value,
  sub,
  tone,
}: {
  label: string;
  value: ReactNode;
  sub?: ReactNode;
  tone?: 'good' | 'bad' | 'now';
}) {
  return (
    <div className={cn('min-w-0 card px-4 py-3', tone === 'now' && 'border-accent-edge/60 bg-accent-soft')}>
      <p className="text-xs font-medium text-muted">{label}</p>
      <p
        className={cn(
          'display mt-1 truncate text-2xl',
          tone === 'good' && 'text-good',
          tone === 'bad' && 'text-bad',
        )}
      >
        {value}
      </p>
      {sub && <p className="text-xs text-muted">{sub}</p>}
    </div>
  );
}
