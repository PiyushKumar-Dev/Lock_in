import { Link } from 'react-router-dom';
import type { LeaderboardRowDto } from '@lockin/shared';
import { Avatar } from '../../components/social/Avatar';
import { cn } from '../../lib/cn';

/* First stands in the middle and highest; the markup stays in the order of the ranks. */
const STEPS = [
  { place: 'order-2', step: 'h-32 bg-ink text-paper sm:h-36' },
  { place: 'order-1', step: 'h-24 bg-surface sm:h-27' },
  { place: 'order-3', step: 'h-20 bg-surface sm:h-22' },
] as const;

/** The first three people of a board, with their locks, on three steps. */
export function Podium({ rows }: { rows: readonly LeaderboardRowDto[] }) {
  return (
    <ol aria-label="First three" className="flex items-end gap-2 sm:gap-3">
      {rows.map((r, i) => {
        const { place, step } = STEPS[i]!;
        return (
          <li key={r.user.id} className={cn('min-w-0 flex-1', place)}>
            <Link to={`/u/${r.user.username}`} className="group flex flex-col items-center rounded-3xl">
              <Avatar
                name={r.user.displayName}
                url={r.user.avatarUrl}
                lock={r.user.lock}
                size={i === 0 ? 'lg' : 'step'}
              />
              <span className="mt-2 max-w-full truncate px-1 font-bold group-hover:underline">
                {r.me ? 'You' : r.user.displayName.split(' ')[0]}
              </span>
              <span
                className={cn(
                  'mt-2 flex w-full flex-col items-center justify-center rounded-3xl leading-none',
                  step,
                )}
              >
                <span
                  className={cn(
                    'display text-3xl sm:text-4xl',
                    i === 0 && 'text-accent dark:text-accent-edge',
                  )}
                >
                  <span className="sr-only">Rank </span>
                  {i + 1}
                </span>
                <span className="mt-1.5 text-[17px] font-extrabold">{r.cs?.toFixed(1) ?? '–'}</span>
              </span>
            </Link>
          </li>
        );
      })}
    </ol>
  );
}
