import { useQuery } from '@tanstack/react-query';
import { addDays, type CategoryDto } from '@lockin/shared';
import { trackingApi, tk } from '../../api/tracking';
import { cn } from '../../lib/cn';
import { relDay, weekdayLong } from '../../lib/dates';
import { EmptyDayFormats } from '../formats/FormatPicker';
import { useReusePlan } from '../formats/useReusePlan';
import { addLines } from './PlanCard';
import { QuickAdd } from './QuickAdd';
import type { useDay } from './useDay';

const hours = (min: number) =>
  min < 60 ? `${min} min` : `${Math.floor(min / 60)} h${min % 60 ? ` ${min % 60} min` : ''}`;

/** A day without a plan: type one, or take one you already had. Two weeks back is as far as it looks. */
export function EmptyPlan({
  date,
  today,
  day,
  categories,
  className,
}: {
  date: string;
  today: string;
  day: ReturnType<typeof useDay>;
  categories: readonly CategoryDto[];
  className?: string;
}) {
  const reuse = useReusePlan(date);
  const from = addDays(date, -14);
  const to = addDays(date, -1);
  const range = useQuery({ queryKey: tk.range(from, to), queryFn: () => trackingApi.range(from, to) });
  const planned = (range.data?.days ?? []).filter((d) => d.plannedMin > 0);
  const lastWeek = addDays(date, -7);
  // The day before, the same weekday last week, or else the last day that had a plan.
  const near = planned.filter((d) => d.date === to || d.date === lastWeek).reverse();
  const offers = near.length ? near : planned.slice(-1);
  const name = relDay(date, today);

  return (
    <section aria-label="Plan" className={cn('card p-4 sm:p-6', className)}>
      <h2 className="display text-xl lg:text-2xl">
        {name === 'Today' ? 'Plan your day' : name === 'Tomorrow' ? 'Plan tomorrow' : 'Nothing planned'}
      </h2>
      <p className="mt-1 mb-4 text-muted">Type what you want to do, with minutes or a time.</p>
      <QuickAdd onAdd={(lines) => addLines(day, lines, categories)} />

      {offers.length > 0 && (
        <div className="mt-6">
          <h3 className="mb-2 font-bold">Or take a plan you had</h3>
          <div className="grid gap-2 sm:grid-cols-2">
            {offers.map((d) => {
              const label =
                relDay(d.date, today) === 'Yesterday'
                  ? 'Same as yesterday'
                  : relDay(d.date, today) === 'Today'
                    ? 'Same as today'
                    : `Same as ${d.date === lastWeek ? 'last ' : ''}${weekdayLong(d.date)}`;
              return (
                <button
                  key={d.date}
                  type="button"
                  disabled={reuse.busy}
                  onClick={() => reuse.copyDay(d.date)}
                  className="push flex min-w-0 flex-col items-start rounded-2xl border-2 border-line bg-surface px-4 py-2.5 text-left hover:bg-line-2 disabled:opacity-60"
                >
                  <span className="font-bold">{label}</span>
                  <span className="text-sm text-muted">{hours(d.plannedMin)} planned</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      <div className="mt-6">
        <EmptyDayFormats date={date} />
      </div>
    </section>
  );
}
