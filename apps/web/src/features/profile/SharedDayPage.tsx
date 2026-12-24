import { useQuery } from '@tanstack/react-query';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { addDays, fmtDur, type BlockStatus } from '@lockin/shared';
import { socialApi, sk } from '../../api/social';
import { PageHeader } from '../../components/layout/PageHeader';
import { Empty } from '../../components/ui/Empty';
import { Icon, type IconName } from '../../components/ui/Icon';
import { StepNav } from '../../components/ui/StepNav';
import { cn } from '../../lib/cn';
import { dayMonth, weekdayLong } from '../../lib/dates';

const STATUS: Record<BlockStatus, { text: string; look: string; icon?: IconName }> = {
  done: { text: 'Done', look: 'text-good', icon: 'check' },
  partial: { text: 'Partly', look: 'text-warn', icon: 'dash' },
  missed: { text: 'Missed', look: 'text-bad', icon: 'cross' },
  pending: { text: 'To do', look: 'text-muted' },
};

/** A friend's plan for one day, read-only. Titles, times and status only; notes are never shared. */
export function SharedDayPage() {
  const { username = '', date = '' } = useParams();
  const navigate = useNavigate();
  const q = useQuery({
    queryKey: sk.sharedDay(username, date),
    queryFn: () => socialApi.sharedDay(username, date),
  });
  return (
    <>
      <PageHeader
        title={`${weekdayLong(date)}, ${dayMonth(date)}`}
        sub={
          <>
            <Link to={`/u/${username}`} className="textlink">
              @{username}
            </Link>
            {q.data?.score != null && `, ${q.data.score}% done`}
          </>
        }
      >
        <StepNav
          unit="day"
          onStep={(by) => navigate(`/u/${username}/day/${addDays(date, by)}`, { replace: true })}
        />
      </PageHeader>
      <div className="max-w-2xl">
        {q.isLoading ? (
          <div className="h-40 animate-pulse rounded-3xl bg-line-2" />
        ) : q.error ? (
          <Empty title="This day isn't shared with you" mood="shy" />
        ) : !q.data?.blocks.length ? (
          <Empty title="Nothing planned this day" mood="sleepy" />
        ) : (
          <ul aria-label="Plan" className="card overflow-hidden py-1">
            {q.data.blocks.map((b, i) => {
              const st = STATUS[b.status];
              return (
                <li key={i} className="flex min-h-15 items-center gap-3 px-4 py-2.5 sm:px-5">
                  <span
                    className="h-9 w-1.75 shrink-0 rounded-full"
                    style={{ background: b.category?.color ?? 'var(--line)' }}
                    aria-hidden="true"
                  />
                  <span className="min-w-0 flex-1">
                    <span
                      className={cn(
                        'block truncate text-[17px] leading-snug font-bold',
                        b.status !== 'pending' && 'text-muted',
                      )}
                    >
                      {b.title || 'Untitled'}
                    </span>
                    <span className="block truncate text-sm text-muted">
                      {[b.fixedStart && `at ${b.fixedStart}`, fmtDur(b.plannedMin), b.category?.name]
                        .filter(Boolean)
                        .join(', ')}
                    </span>
                  </span>
                  <span className={cn('flex items-center gap-1.5 text-[15px] font-bold', st.look)}>
                    {st.icon && <Icon name={st.icon} className="size-4.5" strokeWidth={3.6} />}
                    {st.text}
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </>
  );
}
