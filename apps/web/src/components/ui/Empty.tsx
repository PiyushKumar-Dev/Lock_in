import type { ReactNode } from 'react';
import { LockBuddy, type Mood } from '../lock/LockBuddy';
import { cn } from '../../lib/cn';

/** What a list shows when there is nothing in it: the lock, what that means, and what to do next. */
export function Empty({
  title,
  children,
  mood = 'ready',
  className,
}: {
  title: string;
  children?: ReactNode;
  mood?: Mood;
  className?: string;
}) {
  return (
    <div className={cn('card px-5 py-8 text-center', className)}>
      <LockBuddy mood={mood} open={false} className="mx-auto w-24" />
      <h2 className="mt-4 text-lg font-extrabold">{title}</h2>
      {children && <div className="mx-auto mt-1 max-w-md space-y-3 text-muted">{children}</div>}
    </div>
  );
}
