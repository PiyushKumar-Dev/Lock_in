import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { REPORT_PERIODS, type ReportDto, type ReportPeriod } from '@lockin/shared';
import { socialApi, sk } from '../../api/social';
import { useAuth } from '../../auth/AuthProvider';
import { cn } from '../../lib/cn';
import { shortDate, weekdayShort } from '../../lib/dates';

const LABEL: Record<ReportPeriod, string> = { week: 'This week', month: 'This month' };
const pct = (n: number | null | undefined) => (n == null ? '–' : `${n}%`);

/** One column per day. Each reads out its date and score; a day without a score is only a baseline. */
function Bars({ days, period }: { days: ReportDto['days']; period: ReportPeriod }) {
  return (
    <ul className="flex h-32 items-end gap-1" aria-label="Score each day">
      {days.map((d) => {
        const text = `${weekdayShort(d.date)} ${shortDate(d.date)}: ${d.score == null ? 'no score' : `${d.score}%`}`;
        return (
          <li
            key={d.date}
            title={text}
            className="flex h-full max-w-12 min-w-0 flex-1 flex-col justify-end gap-1"
          >
            <span className="sr-only">{text}</span>
            <span aria-hidden="true" className="flex min-h-0 flex-1 items-end border-b border-line">
              <span className="w-full rounded-t bg-(--chart-bar)" style={{ height: `${d.score ?? 0}%` }} />
            </span>
            {period === 'week' && (
              <span aria-hidden="true" className="text-center text-xs text-muted">
                {weekdayShort(d.date)}
              </span>
            )}
          </li>
        );
      })}
    </ul>
  );
}

/** A person's week or month so far, next to your own when it's someone else's. */
export function ReportCard({ username, name, self }: { username: string; name: string; self: boolean }) {
  const { user } = useAuth();
  const [period, setPeriod] = useState<ReportPeriod>('week');
  const me = user?.username ?? '';
  const theirs = useQuery({
    queryKey: sk.report(username, period),
    queryFn: () => socialApi.report(username, period),
  });
  const mine = useQuery({
    queryKey: sk.report(me, period),
    queryFn: () => socialApi.report(me, period),
    enabled: !self && Boolean(me),
  });
  const people = [
    { who: self ? 'You' : name, r: theirs.data },
    ...(self ? [] : [{ who: 'You', r: mine.data }]),
  ];

  return (
    <section aria-label="Report" className="space-y-4 rounded-xl border border-line bg-surface p-4">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-semibold">Report</h2>
        <div role="group" aria-label="Report period" className="flex gap-1 rounded-xl bg-line-2 p-1">
          {REPORT_PERIODS.map((p) => (
            <button
              key={p}
              aria-pressed={period === p}
              onClick={() => setPeriod(p)}
              className={cn(
                'rounded-lg px-3 py-1 text-sm font-medium',
                period === p ? 'bg-surface text-ink shadow-sm' : 'text-muted hover:text-ink',
              )}
            >
              {LABEL[p]}
            </button>
          ))}
        </div>
      </header>
      {theirs.isLoading ? (
        <div className="h-32 animate-pulse rounded-lg bg-line-2" aria-busy="true" />
      ) : theirs.isError || !theirs.data ? (
        <p className="text-sm text-bad">Could not load the report.</p>
      ) : (
        <>
          <Bars days={theirs.data.days} period={period} />
          <div className="overflow-x-auto">
            <table className="w-full text-sm tabular-nums">
              <thead className="text-xs text-muted">
                <tr>
                  <th className="py-1 text-left font-medium">
                    <span className="sr-only">Person</span>
                  </th>
                  <th className="px-2 py-1 text-right font-medium">Average day</th>
                  <th className="px-2 py-1 text-right font-medium">Days scored</th>
                  <th className="px-2 py-1 text-right font-medium">Best day</th>
                  <th className="py-1 pl-2 text-right font-medium">Last {period}</th>
                </tr>
              </thead>
              <tbody>
                {people.map(({ who, r }) => (
                  <tr key={who} className="border-t border-line-2">
                    <th scope="row" className="py-2 text-left font-medium">
                      {who}
                    </th>
                    <td className="px-2 text-right font-semibold">{pct(r?.summary.average)}</td>
                    <td className="px-2 text-right">
                      {r ? `${r.summary.activeDays} of ${r.days.length}` : '–'}
                    </td>
                    <td className="px-2 text-right">{pct(r?.summary.best?.score)}</td>
                    <td className="pl-2 text-right">{pct(r?.previous?.average)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  );
}
