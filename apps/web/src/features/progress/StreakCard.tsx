import { nextLock } from '@lockin/shared';
import { LockBuddy } from '../../components/lock/LockBuddy';
import { LockShelf } from '../../components/lock/LockShelf';
import { useLocks } from '../../components/lock/useLocks';

const daysText = (n: number) => `${n} ${n === 1 ? 'day' : 'days'}`;

/** The streak, how far the next lock is, and all your locks. */
export function StreakCard() {
  const { current, best, loaded } = useLocks();
  const next = nextLock(best);
  if (!loaded) return <div className="h-80 animate-pulse rounded-3xl bg-line-2" aria-busy="true" />;
  return (
    <section aria-label="Streak" className="card p-5 sm:p-6">
      <div className="flex items-center gap-5 sm:gap-7">
        <LockBuddy
          mood={current > 0 ? 'happy' : 'sleepy'}
          open={current === 0}
          className="w-24 shrink-0 sm:w-32"
        />
        <div className="min-w-0 flex-1">
          <p className="display text-3xl leading-tight sm:text-4xl">
            {current > 0 ? `${daysText(current)} in a row` : 'No streak yet'}
          </p>
          <p className="text-muted">
            {best > current
              ? `Your best is ${daysText(best)}.`
              : current > 0
                ? 'Your best so far.'
                : 'Lock one day to start.'}
          </p>
          {next && (
            <>
              <div className="mt-3 h-3.5 max-w-md rounded-full bg-line-2" aria-hidden="true">
                <div
                  className="h-full rounded-full bg-accent shadow-[inset_0_-4px_0_var(--accent-edge)]"
                  style={{ width: `${current && Math.max(6, (current / next.days) * 100)}%` }}
                />
              </div>
              <p className="mt-2 font-semibold">
                {next.days - current} more {next.days - current === 1 ? 'day' : 'days'} and the {next.name}{' '}
                lock is yours.
              </p>
            </>
          )}
        </div>
      </div>
      <h2 className="display mt-6 mb-2 text-xl">Your locks</h2>
      <LockShelf />
    </section>
  );
}
