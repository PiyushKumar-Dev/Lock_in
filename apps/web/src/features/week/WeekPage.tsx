import { useQuery } from '@tanstack/react-query';
import { Link, useSearchParams } from 'react-router-dom';
import { addDays, mondayOf, ymd, type CheckItemDto, type DayStatDto, type WeekDto } from '@lockin/shared';
import { useAuth } from '../../auth/AuthProvider';
import { healthApi, hk } from '../../api/health';
import { planningApi, qk } from '../../api/planning';
import { trackingApi, tk } from '../../api/tracking';
import { PageHeader } from '../../components/layout/PageHeader';
import { DayTabs } from '../../components/layout/PageTabs';
import { DayMark } from '../../components/lock/DayMark';
import { Checklist } from '../../components/ui/Checklist';
import { Facts } from '../../components/ui/Facts';
import { StepNav } from '../../components/ui/StepNav';
import { cn } from '../../lib/cn';
import { dayMonth, shortDate, todayFor, weekdayLong } from '../../lib/dates';
import { isHidden } from '../../lib/pages';
import { useSyncedDoc } from '../../lib/useSyncedDoc';
import { useWide } from '../../lib/useWide';
import { WeekNumbers } from './WeekNumbers';

const emptyWeek = (monday: string): WeekDto => ({
  monday,
  goals: [],
  days: Array.from({ length: 7 }, () => []),
});

function useWeek(monday: string) {
  const w = useSyncedDoc<WeekDto>({
    key: tk.week(monday),
    load: () => trackingApi.week(monday),
    save: (doc) => trackingApi.putWeek(monday, { goals: doc.goals, days: doc.days }),
    empty: emptyWeek(monday),
    label: 'the week',
  });
  return { week: w.doc, isLoading: w.isLoading, update: w.update };
}

const countDone = (items: CheckItemDto[]) => items.filter((i) => i.done).length;

/** "This week", "Last week", or "Week of 7 December". */
function weekTitle(monday: string, thisMonday: string) {
  if (monday === thisMonday) return 'This week';
  if (monday === addDays(thisMonday, -7)) return 'Last week';
  if (monday === addDays(thisMonday, 7)) return 'Next week';
  return `Week of ${dayMonth(monday)}`;
}

/** What happened on a day, in a few words. */
function dayLine(d: string, today: string, s: DayStatDto | undefined) {
  const tasks = s?.tasksDue ? `${s.tasksDue} ${s.tasksDue === 1 ? 'task' : 'tasks'} due` : '';
  const plan =
    s && s.total > 0 && d <= today
      ? `${s.done} of ${s.total} done`
      : s?.plannedMin
        ? 'Planned'
        : 'No plan yet';
  if (d < today && !s?.total) return tasks || 'No plan';
  return [plan, tasks].filter(Boolean).join(', ');
}

export function WeekPage() {
  const { user } = useAuth();
  const wide = useWide();
  const today = todayFor(user?.timezone);
  const streakAt = user?.settings.streakAt ?? 60;
  const [params, setParams] = useSearchParams();
  const raw = params.get('week');
  const monday = mondayOf(raw && ymd.safeParse(raw).success ? raw : today);
  const thisMonday = mondayOf(today);
  const go = (m: string) => setParams(m === thisMonday ? {} : { week: m }, { replace: true });
  const sunday = addDays(monday, 6);

  const { week, isLoading, update } = useWeek(monday);
  const range = useQuery({
    queryKey: tk.range(monday, sunday),
    queryFn: () => trackingApi.range(monday, sunday),
  });
  const streak = useQuery({ queryKey: qk.streak, queryFn: planningApi.streak });
  const showHealth = !isHidden(user, 'health');
  const diet = useQuery({
    enabled: showHealth,
    queryKey: hk.dietRange(monday, sunday),
    queryFn: () => healthApi.dietRange(monday, sunday),
  });
  const workouts = useQuery({
    enabled: showHealth,
    queryKey: hk.workoutRange(monday, sunday),
    queryFn: () => healthApi.workoutRange(monday, sunday),
  });

  const byDate = new Map((range.data?.days ?? []).map((d) => [d.date, d]));
  const past = (range.data?.days ?? []).filter((d) => d.date <= today && d.score != null);
  const period = range.data?.period;
  const items = [...week.goals, ...week.days.flat()];
  const protein = new Map((diet.data ?? []).map((d) => [d.date, d.protein]));
  const worked = new Set((workouts.data ?? []).filter((w) => w.done > 0).map((w) => w.date));
  const proteinTarget = user?.settings.proteinTarget ?? null;
  const dates = Array.from({ length: 7 }, (_, i) => addDays(monday, i));
  const steps = <StepNav unit="week" onStep={(by) => go(addDays(monday, by * 7))} />;

  return (
    <>
      <PageHeader
        title={weekTitle(monday, thisMonday)}
        sub={
          <>
            {shortDate(monday)} to {shortDate(sunday)}
            {monday !== thisMonday && (
              <>
                {'. '}
                <Link to="/week" replace className="textlink">
                  Back to this week
                </Link>
              </>
            )}
          </>
        }
      >
        {wide && steps}
      </PageHeader>
      <DayTabs>{!wide && steps}</DayTabs>

      <div className="space-y-5">
        <Facts
          label="Week summary"
          items={[
            {
              label: 'Days locked',
              value: range.data ? past.filter((d) => d.score! >= streakAt).length : '–',
              sub: `of ${past.length} with a plan`,
            },
            { label: 'Week score', value: period?.total ? `${period.score}%` : '–' },
            {
              label: 'Done',
              value: period?.done ?? '–',
              sub: `of ${period?.total ?? 0}${period?.missed ? `, ${period.missed} missed` : ''}`,
            },
            ...(items.length
              ? [{ label: 'Checklists', value: countDone(items), sub: `of ${items.length}` }]
              : []),
            ...(showHealth && worked.size > 0
              ? [{ label: 'Workouts', value: worked.size, sub: worked.size === 1 ? 'day' : 'days' }]
              : []),
            ...(showHealth && proteinTarget
              ? [
                  {
                    label: 'Protein on target',
                    value: [...protein.values()].filter((p) => p >= proteinTarget).length,
                    sub: 'of 7 days',
                  },
                ]
              : []),
          ]}
        />

        <section className="card p-5">
          <h2 className="display mb-2 text-xl">Goals for the week</h2>
          {isLoading ? (
            <div className="h-16 animate-pulse rounded-xl bg-line-2" />
          ) : (
            <Checklist
              label="Week goals"
              placeholder="Add a goal for this week"
              items={week.goals}
              onChange={(goals) => update((w) => ({ ...w, goals }))}
            />
          )}
        </section>

        <ul aria-label="Days" className="card divide-y-2 divide-line-2">
          {dates.map((d, i) => {
            const s = byDate.get(d);
            // Days still to come have no score yet (an open task due then would otherwise show 0%).
            const score = d > today ? null : (s?.score ?? null);
            const extra = [
              worked.has(d) && 'workout done',
              protein.get(d) && `${Math.round(protein.get(d)!)} g protein`,
            ].filter(Boolean);
            return (
              <li
                key={d}
                className="grid gap-x-8 gap-y-1 px-5 py-3.5 sm:grid-cols-[14rem_minmax(0,1fr)] sm:items-start"
              >
                <Link
                  to={d === today ? '/today' : `/today?date=${d}`}
                  title="Open this day"
                  className="group flex min-w-0 items-center gap-3 rounded-xl py-0.5"
                >
                  <DayMark
                    score={score}
                    locked={score != null && score >= streakAt}
                    free={streak.data?.freeDayOn === d}
                    planned={d > today && (s?.plannedMin ?? 0) > 0}
                    chosen={d === today}
                    strong={d === today}
                  />
                  <span className="min-w-0">
                    <span className="block truncate font-bold group-hover:underline">
                      {weekdayLong(d)} <span className="font-semibold text-muted">{Number(d.slice(8))}</span>
                    </span>
                    <span className="block truncate text-sm text-muted">
                      {[dayLine(d, today, s), ...extra].join(', ')}
                    </span>
                  </span>
                </Link>
                <div className={cn('min-w-0', d < today && !week.days[i]?.length && 'max-sm:hidden')}>
                  <Checklist
                    label={`${weekdayLong(d)} checklist`}
                    placeholder={d === today ? 'Add something for today' : 'Add something'}
                    items={week.days[i] ?? []}
                    onChange={(next) =>
                      update((w) => ({ ...w, days: w.days.map((x, j) => (j === i ? next : x)) }))
                    }
                  />
                </div>
              </li>
            );
          })}
        </ul>

        <section className="card p-5">
          <h2 className="display mb-3 text-xl">Daily numbers</h2>
          <WeekNumbers dates={dates} />
        </section>
      </div>
    </>
  );
}
