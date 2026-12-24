import { Fragment } from 'react';
import { useQuery } from '@tanstack/react-query';
import { addDays, mondayOf } from '@lockin/shared';
import { trackingApi, tk } from '../../api/tracking';
import { DayMark } from '../../components/lock/DayMark';
import { cn } from '../../lib/cn';
import { longDate, weekdayShort } from '../../lib/dates';

/**
 * The week as a chain: every day that reached the line is a shut lock, and neighbours are linked. Press a day
 * to open it.
 */
export function WeekStrip({
  date,
  today,
  score,
  line,
  freeDay,
  onSelect,
  className,
}: {
  /** The day being shown. */
  date: string;
  today: string;
  /** That day's score as worked out on screen, which is ahead of the server's. */
  score: number | null;
  line: number;
  /** The missed day the streak is carrying, if any. */
  freeDay?: string | null;
  onSelect: (d: string) => void;
  className?: string;
}) {
  const monday = mondayOf(date);
  const sunday = addDays(monday, 6);
  const range = useQuery({
    queryKey: tk.range(monday, sunday),
    queryFn: () => trackingApi.range(monday, sunday),
  });
  const saved = new Map((range.data?.days ?? []).map((d) => [d.date, d]));
  const days = Array.from({ length: 7 }, (_, i) => {
    const d = addDays(monday, i);
    const s = d === date ? score : d > today ? null : (saved.get(d)?.score ?? null);
    return { d, score: s, locked: s != null && s >= line, planned: (saved.get(d)?.plannedMin ?? 0) > 0 };
  });

  return (
    <div role="group" aria-label="This week" className={cn('flex', className)}>
      {days.map((x, i) => {
        const free = x.d === freeDay;
        const state = x.locked
          ? `locked at ${x.score}%`
          : free
            ? 'free day, your streak goes on'
            : x.score != null
              ? `${x.score}%`
              : x.d > today && x.planned
                ? 'planned'
                : 'no plan';
        return (
          <Fragment key={x.d}>
            {i > 0 && (
              <span
                aria-hidden="true"
                className={cn(
                  'mt-[2.6rem] h-1 min-w-1 flex-1',
                  x.locked && days[i - 1]!.locked ? 'bg-accent-edge' : 'bg-line',
                )}
              />
            )}
            <button
              type="button"
              aria-current={x.d === date ? 'date' : undefined}
              aria-label={`${longDate(x.d)}: ${state}`}
              title={state[0]!.toUpperCase() + state.slice(1)}
              onClick={() => onSelect(x.d)}
              className="group flex shrink-0 flex-col items-center gap-1.5"
            >
              <span
                className={cn('text-[13px] font-bold', x.d === today ? 'text-ink' : 'text-muted')}
                aria-hidden="true"
              >
                {weekdayShort(x.d).slice(0, 1)}
              </span>
              <DayMark
                score={x.score}
                locked={x.locked}
                free={free}
                planned={x.d > today && x.planned}
                chosen={x.d === date}
                strong={x.d === today}
              />
            </button>
          </Fragment>
        );
      })}
    </div>
  );
}
