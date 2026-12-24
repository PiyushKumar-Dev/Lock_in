import type { LockId } from '@lockin/shared';
import { cn } from '../../lib/cn';
import { LockBuddy } from '../lock/LockBuddy';

const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join('');

const SIZE = {
  sm: 'size-8 text-xs',
  md: 'size-10.5 text-sm',
  step: 'size-15 text-xl sm:size-18',
  lg: 'size-20 text-2xl sm:size-24',
};

/**
 * How a person looks in a list: their lock, or their picture with the lock in its corner. Where no lock is
 * given it is the picture or their initials.
 */
export function Avatar({
  name,
  url,
  lock,
  size = 'md',
}: {
  name: string;
  url: string | null;
  lock?: LockId;
  size?: keyof typeof SIZE;
}) {
  const box = SIZE[size];
  if (url)
    return (
      <span className={cn('relative shrink-0', box)}>
        <img src={url} alt="" className="size-full rounded-full object-cover" />
        {lock && (
          <LockBuddy
            lock={lock}
            open={false}
            className="absolute -right-1 -bottom-0.5 w-1/2 **:animate-none!"
          />
        )}
      </span>
    );
  if (lock)
    return (
      <span className={cn('grid shrink-0 place-items-center', box)}>
        <LockBuddy lock={lock} open={false} className="w-full **:animate-none!" />
      </span>
    );
  return (
    <span
      aria-hidden="true"
      className={cn('grid shrink-0 place-items-center rounded-full bg-ink font-extrabold text-paper', box)}
    >
      {initials(name)}
    </span>
  );
}
