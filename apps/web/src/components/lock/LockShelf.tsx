import { LOCKS } from '@lockin/shared';
import { useToast } from '../feedback/Toast';
import { cn } from '../../lib/cn';
import { LockBuddy } from './LockBuddy';
import { useLocks } from './useLocks';

/** Every lock there is. Press one of yours to use it; the others say how many days in a row they take. */
export function LockShelf({ className }: { className?: string }) {
  const { mine, best, choose } = useLocks();
  const toast = useToast();
  return (
    <ul
      aria-label="Locks"
      className={cn(
        'grid grid-cols-5 gap-x-1 gap-y-3 sm:grid-cols-[repeat(auto-fill,minmax(5rem,1fr))]',
        className,
      )}
    >
      {LOCKS.map((l) => {
        const earned = best >= l.days;
        return (
          <li key={l.id}>
            <button
              type="button"
              aria-pressed={l.id === mine}
              aria-label={earned ? l.name : `${l.name}, earned with ${l.days} days in a row`}
              onClick={() =>
                earned ? choose(l.id) : toast.show(`${l.name} is yours after ${l.days} days in a row.`)
              }
              className={cn(
                'flex w-full flex-col items-center gap-1.5 rounded-2xl border-[2.5px] px-1 pt-2.5 pb-1.5 text-sm font-bold',
                l.id === mine ? 'border-ink' : 'border-transparent hover:bg-line-2',
                !earned && 'text-muted',
              )}
            >
              <LockBuddy
                lock={l.id}
                open={false}
                className={cn('w-full max-w-14 **:animate-none!', !earned && 'opacity-35 grayscale')}
              />
              <span className="whitespace-nowrap">{earned ? l.name : `${l.days} days`}</span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}
