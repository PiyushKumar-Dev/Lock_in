import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { addDays } from '@lockin/shared';
import { trackingApi, tk } from '../../api/tracking';
import { useAuth } from '../../auth/AuthProvider';
import { More } from '../../components/ui/More';
import { PageHeader } from '../../components/layout/PageHeader';
import { StepNav } from '../../components/ui/StepNav';
import { shortDate, todayFor, weekdayShort } from '../../lib/dates';
import { DailyChart } from './DailyChart';
import { ScoreMeter } from './ScoreMeter';
import { StreakCard } from './StreakCard';
import { YearHeatmap } from './YearHeatmap';

const DAYS = 30;

export function ProgressPage() {
  const { user } = useAuth();
  const today = todayFor(user?.timezone);
  const from = addDays(today, -(DAYS - 1));
  const thisYear = Number(today.slice(0, 4));
  const [year, setYear] = useState(thisYear);

  const summary = useQuery({ queryKey: tk.summary, queryFn: trackingApi.summary });
  const range = useQuery({ queryKey: tk.range(from, today), queryFn: () => trackingApi.range(from, today) });
  const heat = useQuery({ queryKey: tk.heatmap(year), queryFn: () => trackingApi.heatmap(year) });
  const heatScores = useMemo(
    () => new Map((heat.data?.days ?? []).map((d) => [d.date, d.score])),
    [heat.data],
  );

  const s = summary.data;
  const line = s?.streakAt ?? user?.settings.streakAt ?? 60;
  const days = range.data?.days ?? [];
  const scored = days.filter((d) => d.score != null);
  const locked = scored.filter((d) => d.score! >= line).length;

  return (
    <>
      <PageHeader title="Progress" sub={`A day is locked at ${line}%`} />
      <div className="space-y-5">
        <StreakCard />

        <section
          aria-label="Scores"
          className="card grid gap-x-12 gap-y-7 p-5 sm:p-6 md:grid-cols-3"
          aria-busy={summary.isLoading || undefined}
        >
          <ScoreMeter
            label="Today"
            score={s?.day.today ?? null}
            previous={s?.day.yesterday ?? null}
            before="yesterday"
            line={line}
            running
          />
          <ScoreMeter
            label="This week"
            score={s?.week.total ? s.week.score : null}
            previous={s?.week.previous.total ? s.week.previous.score : null}
            before="last week"
            line={line}
          />
          <ScoreMeter
            label="This month"
            score={s?.month.total ? s.month.score : null}
            previous={s?.month.previous.total ? s.month.previous.score : null}
            before="last month"
            line={line}
          />
        </section>

        <section className="card p-5 sm:p-6">
          <h2 className="display text-xl">Last {DAYS} days</h2>
          {range.isLoading ? (
            <div className="mt-3 h-56 animate-pulse rounded-xl bg-line-2" />
          ) : scored.length === 0 ? (
            <p className="py-10 text-center text-muted">
              Do something on Today and your first day shows up here.
            </p>
          ) : (
            <>
              <p className="mb-2 text-muted">
                {locked} of {scored.length} days reached the {line}% line.
              </p>
              <DailyChart days={days} line={line} today={today} />
              <More label="Show as a table" className="mt-2 px-0!">
                <table className="w-full max-w-md text-left">
                  <thead className="text-sm text-muted">
                    <tr>
                      {['Day', 'Score', 'Done', 'Missed'].map((h) => (
                        <th key={h} className="py-1 font-semibold">
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {[...days].reverse().map((d) => (
                      <tr key={d.date} className="border-t border-line-2">
                        <td className="py-1">
                          {weekdayShort(d.date)} {shortDate(d.date)}
                        </td>
                        <td className="py-1">{d.score == null ? '–' : `${d.score}%`}</td>
                        <td className="py-1">{d.total ? `${d.done} of ${d.total}` : '–'}</td>
                        <td className="py-1">{d.missed || '–'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </More>
            </>
          )}
        </section>

        <section className="card p-5 sm:p-6">
          <div className="mb-3 flex items-center justify-between gap-2">
            <h2 className="display text-xl">{year}</h2>
            <StepNav
              unit="year"
              onStep={(by) => setYear(year + by)}
              canNext={year < thisYear}
              className="-my-2 -mr-2"
            />
          </div>
          {heat.isLoading ? (
            <div className="h-32 animate-pulse rounded-xl bg-line-2" />
          ) : (
            <YearHeatmap year={year} scores={heatScores} today={today} line={line} />
          )}
        </section>
      </div>
    </>
  );
}
