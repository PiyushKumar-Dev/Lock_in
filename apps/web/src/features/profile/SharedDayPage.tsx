import { useQuery } from '@tanstack/react-query';
import { Link, useParams } from 'react-router-dom';
import { addDays, fmtDur } from '@lockin/shared';
import { socialApi, sk } from '../../api/social';
import { longDate } from '../../lib/dates';
import { cn } from '../../lib/cn';

const STATUS: Record<string, string> = {
  done: 'Done',
  partial: 'Partly done',
  missed: 'Missed',
  pending: 'Not yet',
};

/** A friend's plan for one day, read-only. Titles, times and status only; notes are never shared. */
export function SharedDayPage() {
  const { username = '', date = '' } = useParams();
  const q = useQuery({
    queryKey: sk.sharedDay(username, date),
    queryFn: () => socialApi.sharedDay(username, date),
  });
  const nav = (d: string) => `/u/${username}/day/${d}`;
  return (
    <div className="max-w-3xl space-y-4">
      <Link to={`/u/${username}`} className="text-sm text-muted hover:underline">
        ← @{username}
      </Link>
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">{longDate(date)}</h1>
          {q.data && (
            <p className="text-sm text-muted">Day score {q.data.score == null ? '–' : `${q.data.score}%`}</p>
          )}
        </div>
        <div className="flex gap-2 text-sm">
          <Link
            to={nav(addDays(date, -1))}
            className="rounded-lg border border-line px-3 py-1.5 hover:bg-line-2"
          >
            ← Previous
          </Link>
          <Link
            to={nav(addDays(date, 1))}
            className="rounded-lg border border-line px-3 py-1.5 hover:bg-line-2"
          >
            Next →
          </Link>
        </div>
      </header>
      {q.isLoading ? (
        <div className="h-40 animate-pulse rounded-xl bg-line-2" />
      ) : q.error ? (
        <p className="rounded-xl border border-dashed border-line p-6 text-center text-sm text-muted">
          This day plan isn't shared with you.
        </p>
      ) : !q.data?.blocks.length ? (
        <p className="rounded-xl border border-dashed border-line p-6 text-center text-sm text-muted">
          Nothing planned this day.
        </p>
      ) : (
        <ul className="divide-y divide-line-2 rounded-xl border border-line bg-surface">
          {q.data.blocks.map((b, i) => (
            <li key={i} className="flex items-center gap-3 px-4 py-2.5 text-sm">
              <span
                className="h-8 w-1 shrink-0 rounded-full"
                style={{ background: b.category?.color ?? 'var(--line)' }}
                aria-hidden="true"
              />
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium">{b.title || 'Untitled'}</p>
                <p className="text-xs text-muted">
                  {b.fixedStart ? `${b.fixedStart} · ` : ''}
                  {fmtDur(b.plannedMin)}
                  {b.category && ` · ${b.category.name}`}
                </p>
              </div>
              <span
                className={cn(
                  'rounded-md px-2 py-0.5 text-xs font-medium',
                  b.status === 'done' && 'bg-good/10 text-good',
                  b.status === 'missed' && 'bg-bad/10 text-bad',
                  b.status === 'partial' && 'bg-gold/15 text-warn',
                  b.status === 'pending' && 'bg-line-2 text-muted',
                )}
              >
                {STATUS[b.status] ?? b.status}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
