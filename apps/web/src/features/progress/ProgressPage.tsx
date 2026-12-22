import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { addDays } from '@lockin/shared';
import { useAuth } from '../../auth/AuthProvider';
import { trackingApi, tk } from '../../api/tracking';
import { Button } from '../../components/ui/Button';
import { shortDate, todayFor, weekdayShort } from '../../lib/dates';
import { ReadoutCard } from '../today/Readout';
import { DailyChart } from './DailyChart';
import { ScoreRing } from './ScoreRing';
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
  const streakAt = s?.streakAt ?? user?.settings.streakAt ?? 60;
  const days = range.data?.days ?? [];
  const planned = days.filter((d) => d.score != null);
  const streakDays = planned.filter((d) => d.score! >= streakAt).length;
  const best = planned.reduce<(typeof planned)[number] | null>(
    (a, d) => (!a || d.score! > a.score! ? d : a),
    null,
  );

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight">Progress</h1>
        <p className="mt-1 text-sm text-muted">
          A day counts toward your streak when its score is at least {streakAt}%.
        </p>
      </header>

      <section aria-label="Scores" className="grid gap-3 md:grid-cols-3">
        {summary.isLoading ? (
          Array.from({ length: 3 }, (_, i) => (
            <div key={i} className="h-28 animate-pulse rounded-xl bg-line-2" />
          ))
        ) : (
          <>
            <ScoreRing
              label="Today"
              score={s?.day.today ?? null}
              previous={s?.day.yesterday ?? null}
              vs="yesterday"
            />
            <ScoreRing
              label="This week"
              score={s && s.week.total ? s.week.score : null}
              previous={s && s.week.previous.total ? s.week.previous.score : null}
              vs="last week"
            />
            <ScoreRing
              label="This month"
              score={s && s.month.total ? s.month.score : null}
              previous={s && s.month.previous.total ? s.month.previous.score : null}
              vs="last month"
            />
          </>
        )}
      </section>

      <section aria-label="Streaks" className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <ReadoutCard label="Current streak" value={s?.streak.current ?? '–'} sub="days in a row" tone="now" />
        <ReadoutCard label="Best streak" value={s?.streak.best ?? '–'} sub="days" />
        <ReadoutCard
          label={`Streak days, last ${DAYS}`}
          value={streakDays}
          sub={`of ${planned.length} planned`}
        />
        <ReadoutCard
          label="Best day"
          value={best ? `${best.score}%` : '–'}
          sub={best ? `${weekdayShort(best.date)} ${shortDate(best.date)}` : `in the last ${DAYS} days`}
        />
      </section>

      <section className="rounded-xl border border-line bg-surface p-4">
        <div className="mb-2 flex items-baseline justify-between gap-2">
          <h2 className="font-semibold">Daily score, last {DAYS} days</h2>
          {range.data && <p className="text-sm text-muted">Period score {range.data.period.score}%</p>}
        </div>
        {range.isLoading ? (
          <div className="h-64 animate-pulse rounded-lg bg-line-2" />
        ) : planned.length === 0 ? (
          <p className="py-16 text-center text-sm text-muted">
            No scored days yet. Plan a day on Today and mark blocks done to see your chart.
          </p>
        ) : (
          <>
            <DailyChart days={days} streakAt={streakAt} />
            <details className="mt-2 text-sm">
              <summary className="cursor-pointer text-muted">Show as table</summary>
              <table className="mt-2 w-full max-w-md text-left tabular-nums">
                <thead className="text-xs text-muted">
                  <tr>
                    <th className="py-1 font-medium">Day</th>
                    <th className="py-1 font-medium">Score</th>
                    <th className="py-1 font-medium">Done</th>
                    <th className="py-1 font-medium">Missed</th>
                  </tr>
                </thead>
                <tbody>
                  {[...days].reverse().map((d) => (
                    <tr key={d.date} className="border-t border-line-2">
                      <td className="py-1">
                        {weekdayShort(d.date)} {shortDate(d.date)}
                      </td>
                      <td className="py-1">{d.score == null ? '–' : `${d.score}%`}</td>
                      <td className="py-1">{d.total ? `${d.done}/${d.total}` : '–'}</td>
                      <td className="py-1">{d.missed || '–'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </details>
          </>
        )}
      </section>

      <section className="rounded-xl border border-line bg-surface p-4">
        <div className="mb-3 flex items-center justify-between gap-2">
          <h2 className="font-semibold">{year}</h2>
          <div className="flex gap-1">
            <Button
              variant="secondary"
              onClick={() => setYear(year - 1)}
              aria-label="Previous year"
              className="h-8 px-3"
            >
              ←
            </Button>
            <Button
              variant="secondary"
              onClick={() => setYear(year + 1)}
              disabled={year >= thisYear}
              aria-label="Next year"
              className="h-8 px-3"
            >
              →
            </Button>
          </div>
        </div>
        {heat.isLoading ? (
          <div className="h-28 animate-pulse rounded-lg bg-line-2" />
        ) : (
          <YearHeatmap year={year} scores={heatScores} today={today} />
        )}
      </section>
    </div>
  );
}
