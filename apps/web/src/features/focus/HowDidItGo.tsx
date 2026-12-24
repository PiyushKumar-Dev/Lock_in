import { cn } from '../../lib/cn';
import type { FocusSession } from './session';
import { useEndSession } from './useSession';

const push = 'push h-13 rounded-2xl text-[17px] font-extrabold';

/** The timer ran out while nobody was looking, so it asks instead of assuming. */
export function HowDidItGo({
  session,
  onLock,
  className,
}: {
  session: FocusSession;
  /** On the timer page the buttons sit on the lock itself, so the main one is black. */
  onLock?: boolean;
  className?: string;
}) {
  const end = useEndSession(session);
  const quiet = 'border-2 border-line bg-surface text-ink hover:bg-line-2';
  return (
    <div className={cn('mx-auto w-full max-w-sm space-y-3', className)}>
      <button
        type="button"
        onClick={() => end.finish('done', session.minutes)}
        className={cn(
          push,
          'w-full',
          onLock
            ? 'bg-[#101418] text-white [--push-edge:#3b4450]'
            : 'bg-accent text-on-accent [--push-edge:var(--accent-edge)]',
        )}
      >
        Yes, all of it
      </button>
      <div className="grid grid-cols-2 gap-3">
        <button
          type="button"
          onClick={() => end.finish('partial', Math.max(1, Math.round(session.minutes / 2)))}
          className={cn(push, quiet)}
        >
          About half
        </button>
        <button type="button" onClick={end.skip.bind(end)} className={cn(push, quiet)}>
          No
        </button>
      </div>
    </div>
  );
}
