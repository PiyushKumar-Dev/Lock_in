import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { REPORT_PERIODS, type ReportPeriod } from '@lockin/shared';
import { socialApi, sk } from '../../api/social';
import { useAuth } from '../../auth/AuthProvider';
import { Bars } from '../../components/ui/Charts';
import { Segments } from '../../components/ui/Choice';
import { shortDate, weekdayShort } from '../../lib/dates';

const LABEL: Record<ReportPeriod, string> = { week: 'This week', month: 'This month' };
const pct = (n: number | null | undefined) => (n == null ? '–' : `${n}%`);

/** A person's week or month so far, next to your own when it's someone else's. */
export function ReportCard({
  username,
  name,
  self,
  line,
}: {
  username: string;
  name: string;
  self: boolean;
  /** The score that locks a day for them. */
  line: number;
}) {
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
    <section aria-label="Report" className="card space-y-4 p-5 sm:p-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="display text-xl">Report</h2>
        <Segments
          label="Report period"
          options={REPORT_PERIODS.map((p) => ({ value: p, label: LABEL[p] }))}
          value={period}
          onChange={setPeriod}
          className="bg-line-2!"
        />
      </header>
      {theirs.isLoading ? (
        <div className="h-40 animate-pulse rounded-xl bg-line-2" aria-busy="true" />
      ) : theirs.isError || !theirs.data ? (
        <p className="text-bad">Could not load the report. Try again in a moment.</p>
      ) : (
        <>
          <Bars
            label="Score each day"
            max={100}
            line={line}
            unit="%"
            height="h-36"
            items={theirs.data.days.map((d) => ({
              id: d.date,
              label: period === 'week' ? weekdayShort(d.date) : shortDate(d.date),
              value: d.score,
              title: `${weekdayShort(d.date)} ${shortDate(d.date)}`,
              text: d.score == null ? 'No score' : `${d.score}%`,
              strong: d.score != null && d.score >= line,
            }))}
          />
          <table className="w-full text-[15px]">
            <thead className="text-sm text-muted">
              <tr>
                <th className="py-1 text-left font-semibold">
                  <span className="sr-only">Person</span>
                </th>
                <th className="px-1 py-1 text-right font-semibold">Average</th>
                <th className="px-1 py-1 text-right font-semibold">Days</th>
                <th className="px-1 py-1 text-right font-semibold">Best</th>
                <th className="py-1 pl-1 text-right font-semibold">Last {period}</th>
              </tr>
            </thead>
            <tbody>
              {people.map(({ who, r }) => (
                <tr key={who} className="border-t-2 border-line-2">
                  <th scope="row" className="py-2.5 text-left font-bold">
                    {who}
                  </th>
                  <td className="px-1 text-right font-extrabold">{pct(r?.summary.average)}</td>
                  <td className="px-1 text-right">
                    {r ? `${r.summary.activeDays} of ${r.days.length}` : '–'}
                  </td>
                  <td className="px-1 text-right">{pct(r?.summary.best?.score)}</td>
                  <td className="pl-1 text-right">{pct(r?.previous?.average)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
    </section>
  );
}
