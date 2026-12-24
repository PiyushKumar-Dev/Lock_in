import { useEffect, useState } from 'react';
import { LOCKS, nextLock } from '@lockin/shared';
import { LockBuddy } from '../../components/lock/LockBuddy';
import { confetti, prefersReducedMotion } from '../../components/celebrate/confetti';
import { cn } from '../../lib/cn';
import { MiniLock } from '../../components/ui/Icon';

const MINUTES = 25;
/** How long a sample session of 25 minutes takes here. */
const RUN_MS = 2600;
const LAST = 14;

/**
 * The app in one toy: press the lock, a sample session runs in fast forward, and a day is locked. Keep going
 * and the lock changes, like it does with a real streak.
 */
export function LiveDemo() {
  const [days, setDays] = useState(0);
  const [left, setLeft] = useState<number | null>(null);
  const running = left !== null;

  useEffect(() => {
    if (!running) return;
    const steps = prefersReducedMotion() ? 1 : MINUTES;
    let n = 0;
    const t = setInterval(() => {
      n++;
      if (n < steps) return setLeft(MINUTES - n);
      setLeft(null);
      setDays((d) => d + 1);
      confetti(70);
    }, RUN_MS / steps);
    return () => clearInterval(t);
  }, [running]);

  const lock = [...LOCKS].reverse().find((l) => l.days <= days && l.days > 0)?.id ?? 'brass';
  const next = nextLock(days);
  const over = days >= LAST;
  const wait = next ? next.days - days : 0;
  const text = running
    ? 'Heads down. No phone, one thing.'
    : days === 0
      ? 'Go on, press it. This one runs in fast forward.'
      : over
        ? `${days} days in a row. Now try it with your own days.`
        : `${days} ${days === 1 ? 'day' : 'days'} in a row. ${wait} more for ${next?.name}.`;

  return (
    <section aria-label="Try the lock" data-lock={lock} className="text-center">
      <button
        type="button"
        aria-label={running ? `${left} minutes left` : 'Lock in'}
        disabled={running || over}
        onClick={() => setLeft(MINUTES)}
        className="mx-auto block w-full max-w-88 rounded-[3rem] pt-6 transition-transform not-disabled:hover:-rotate-2 not-disabled:active:scale-[0.98]"
      >
        <LockBuddy
          lock={lock}
          open={!running && !over}
          pressed={running}
          mood={running ? 'focus' : days ? 'happy' : 'ready'}
          label={running ? `${left}:00` : over ? 'Locked' : days ? 'Day ' + (days + 1) : 'Lock in'}
          className="w-full"
        />
      </button>
      <ol aria-hidden="true" className="mx-auto mt-8 grid w-fit grid-cols-7 gap-1.5">
        {Array.from({ length: LAST }, (_, i) => (
          <li
            key={i}
            className={cn(
              'grid size-9 place-items-center rounded-xl border-[2.5px] text-sm font-extrabold sm:size-10',
              i < days ? 'border-accent-edge bg-accent text-on-accent' : 'border-line bg-surface text-muted',
            )}
          >
            {i < days ? <MiniLock className="size-5" /> : i + 1}
          </li>
        ))}
      </ol>
      <p aria-live="polite" className="mt-4 min-h-6 text-[17px] font-bold text-muted">
        {text}
      </p>
    </section>
  );
}
