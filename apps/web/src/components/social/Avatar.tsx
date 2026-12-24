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

const SIZE = { sm: 'size-8 text-xs', md: 'size-10 text-sm', lg: 'size-20 text-2xl' };

/** A round picture. Without one it is the person's own lock, or their initials where no lock is given. */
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
  if (url) return <img src={url} alt="" className={cn('shrink-0 rounded-full object-cover', box)} />;
  if (lock)
    return (
      <span className={cn('grid shrink-0 place-items-center', box)}>
        <LockBuddy lock={lock} open={false} className="w-full" />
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
