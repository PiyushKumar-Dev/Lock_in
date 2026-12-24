import { Link } from 'react-router-dom';
import { weekdayIndex, type DayStatDto } from '@lockin/shared';
import { MiniLock } from '../../components/ui/Icon';
import { cn } from '../../lib/cn';
import { longDate } from '../../lib/dates';

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

/** A month of days. Every day that reached the line is a shut lock, so a good month fills up with them. */
export function MonthCalendar({
  dates,
  today,
  days,
  line,
  freeDay,
}: {
  dates: readonly string[];
  today: string;
  days: ReadonlyMap<string, DayStatDto>;
  line: number;
  freeDay?: string | null;
}) {
  return (
    <section aria-label="Calendar" className="card p-3 sm:p-5">
      <div className="grid grid-cols-7 gap-1 sm:gap-2">
        {WEEKDAYS.map((w) => (
          <div key={w} aria-hidden="true" className="pb-1 text-center text-sm font-bold text-muted">
            <span className="sm:hidden">{w[0]}</span>
            <span className="max-sm:hidden">{w}</span>
          </div>
        ))}
        {Array.from({ length: weekdayIndex(dates[0]!) }, (_, i) => (
          <div key={`pad${i}`} />
        ))}
        {dates.map((d) => {
          const s = days.get(d);
          const score = d > today ? null : (s?.score ?? null);
          const locked = score != null && score >= line;
          const free = d === freeDay;
          const planned = d > today && (s?.plannedMin ?? 0) > 0;
          const state = locked
            ? `locked at ${score}%`
            : free
              ? 'free day, your streak goes on'
              : score != null
                ? `${score}%`
                : planned
                  ? 'planned'
                  : 'no plan';
          return (
            <Link
              key={d}
              to={d === today ? '/today' : `/today?date=${d}`}
              aria-label={`${longDate(d)}: ${state}`}
              title={state[0]!.toUpperCase() + state.slice(1)}
              className={cn(
                'flex h-13 flex-col items-center justify-center gap-0.5 rounded-xl border-[2.5px] font-extrabold sm:h-17 sm:rounded-2xl',
                locked ? 'bg-accent text-on-accent' : 'text-muted',
                d === today
                  ? 'border-ink'
                  : locked
                    ? 'border-accent-edge'
                    : free
                      ? 'border-dashed border-accent-edge'
                      : score != null || planned
                        ? 'border-line hover:border-steel'
                        : 'border-transparent hover:border-line',
              )}
            >
              <span className="text-[15px] leading-4 sm:text-base">{Number(d.slice(8))}</span>
              {locked ? (
                <MiniLock className="size-4 sm:size-5" />
              ) : score != null ? (
                <span className="text-xs leading-4 font-bold">{score}%</span>
              ) : planned ? (
                <span className="my-1.5 size-1.5 rounded-full bg-steel" />
              ) : null}
            </Link>
          );
        })}
      </div>
    </section>
  );
}
