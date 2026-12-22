import type { ReactNode } from 'react';
import { cn } from '../../lib/cn';

export function Alert({
  tone = 'error',
  children,
}: {
  tone?: 'error' | 'success' | 'info';
  children: ReactNode;
}) {
  return (
    <div
      role={tone === 'error' ? 'alert' : 'status'}
      className={cn(
        'rounded-lg border px-3 py-2.5 text-sm',
        tone === 'error' && 'border-bad/40 bg-bad/10 text-bad',
        tone === 'success' && 'border-good/40 bg-good/10 text-good',
        tone === 'info' && 'border-line bg-line-2 text-ink',
      )}
    >
      {children}
    </div>
  );
}
