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
        'rounded-2xl px-4 py-3 text-[15px] font-semibold',
        tone === 'error' && 'bg-bad/10 text-bad',
        tone === 'success' && 'bg-good/10 text-good',
        tone === 'info' && 'bg-line-2 text-ink',
      )}
    >
      {children}
    </div>
  );
}
