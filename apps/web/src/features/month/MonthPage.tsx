import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link, useSearchParams } from 'react-router-dom';
import { addMonths, monthDates, ym } from '@lockin/shared';
import { useAuth } from '../../auth/AuthProvider';
import { planningApi, qk } from '../../api/planning';
import { trackingApi, tk } from '../../api/tracking';
import { PageHeader } from '../../components/layout/PageHeader';
import { DayTabs } from '../../components/layout/PageTabs';
import { Facts } from '../../components/ui/Facts';
import { StepNav } from '../../components/ui/StepNav';
import { monthLabel, todayFor } from '../../lib/dates';
import { useWide } from '../../lib/useWide';
import { MonthCalendar } from './MonthCalendar';
import { MonthGoals } from './MonthGoals';

export function MonthPage() {
  const { user } = useAuth();
  const wide = useWide();
  const today = todayFor(user?.timezone);
  const line = user?.settings.streakAt ?? 60;
  const thisMonth = today.slice(0, 7);
  const [params, setParams] = useSearchParams();
  const raw = params.get('month');
  const month = raw && ym.safeParse(raw).success ? raw : thisMonth;
  const go = (m: string) => setParams(m === thisMonth ? {} : { month: m }, { replace: true });

  const dates = useMemo(() => monthDates(month), [month]);
  const from = dates[0]!;
  const to = dates[dates.length - 1]!;
  const range = useQuery({ queryKey: tk.range(from, to), queryFn: () => trackingApi.range(from, to) });
  const streak = useQuery({ queryKey: qk.streak, queryFn: planningApi.streak });
  const { data: categories = [] } = useQuery({ queryKey: qk.categories, queryFn: planningApi.categories });
  const days = useMemo(() => new Map((range.data?.days ?? []).map((d) => [d.date, d])), [range.data]);
  const past = (range.data?.days ?? []).filter((d) => d.date <= today && d.score != null);
  const period = range.data?.period;
  const steps = <StepNav unit="month" onStep={(by) => go(addMonths(month, by))} />;

  return (
    <>
      <PageHeader
        title={monthLabel(month)}
        sub={
          month !== thisMonth ? (
            <Link to="/month" replace className="textlink">
              Back to this month
            </Link>
          ) : (
            'Fill it up with locks'
          )
        }
      >
        {wide && steps}
      </PageHeader>
      <DayTabs>{!wide && steps}</DayTabs>

      <div className="space-y-5">
        <Facts
          label="Month summary"
          items={[
            {
              label: 'Days locked',
              value: range.data ? past.filter((d) => d.score! >= line).length : '–',
              sub: `of ${past.length} with a plan`,
            },
            { label: 'Month score', value: period?.total ? `${period.score}%` : '–' },
            {
              label: 'Done',
              value: period?.done ?? '–',
              sub: `of ${period?.total ?? 0}${period?.missed ? `, ${period.missed} missed` : ''}`,
            },
          ]}
        />
        <MonthCalendar dates={dates} today={today} days={days} line={line} freeDay={streak.data?.freeDayOn} />
        <MonthGoals key={month} month={month} categories={categories} />
      </div>
    </>
  );
}
