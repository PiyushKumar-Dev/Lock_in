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
    <div
      className={cn(
        'min-w-0 rounded-xl border border-line bg-surface px-4 py-3',
        tone === 'now' && 'border-board-3/40 bg-board-3/5 dark:border-gold/40 dark:bg-gold/5',
      )}
    >
      <p className="text-xs font-medium text-muted">{label}</p>
      <p
        className={cn(
          'mt-1 truncate text-xl font-semibold tabular-nums',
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
