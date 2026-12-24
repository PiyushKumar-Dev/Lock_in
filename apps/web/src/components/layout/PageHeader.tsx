import type { ReactNode } from 'react';
import { cn } from '../../lib/cn';
import { useWide } from '../../lib/useWide';
import { AccountMenu } from './AccountMenu';
import { NotificationBell } from './NotificationBell';

/**
 * The top of every page: its name, one line about it, and what belongs on the right. On phones the bell and
 * your picture sit there too; on bigger screens they live in the side menu.
 */
export function PageHeader({
  title,
  sub,
  children,
  className,
}: {
  title: ReactNode;
  sub?: ReactNode;
  children?: ReactNode;
  className?: string;
}) {
  const wide = useWide();
  return (
    <header className={cn('mb-5 flex items-center gap-2 lg:mb-7 lg:gap-6', className)}>
      <div className="min-w-0 flex-1">
        <h1 className="truncate text-[1.75rem] leading-[1.15] lg:text-4xl">{title}</h1>
        {sub && (
          <div className="mt-0.5 truncate text-[15px] font-semibold text-muted lg:text-[17px]">{sub}</div>
        )}
      </div>
      {children}
      {!wide && (
        <div className="flex shrink-0 items-center gap-1.5">
          <NotificationBell />
          <AccountMenu />
        </div>
      )}
    </header>
  );
}
